import { SupabaseClient } from '@supabase/supabase-js';
import { hmacSha256Hex, safeEqual, sha256Hex } from './auth.ts';
import { getEnv, loadFullVenueWithUnits, normalizeLocalPhone } from './db.ts';
import { notifyVenueOwner, sendSmsOrWhatsApp } from './notifications.ts';

const EVENT_EXPIRY_WINDOW_MS = 24 * 60 * 60 * 1000;

export function convertEasternArabicNumerals(str: unknown): string {
  if (!str || typeof str !== 'string') return '';
  const eastern = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  const extended = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  let out = str
    .replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[٠-٩]/g, d => String(eastern.indexOf(d)))
    .replace(/[۰-۹]/g, d => String(extended.indexOf(d)))
    .replace(/٫/g, '.')
    .replace(/٬/g, '');
  let prev = '';
  while (out !== prev) {
    prev = out;
    out = out.replace(/(\d),(\d{3})(?!\d)/g, '$1$2');
  }
  return out;
}

export function normalizeSenderId(method: string, raw: unknown): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = convertEasternArabicNumerals(raw).trim();
  if (method === 'INSTAPAY') {
    let handle = trimmed.toLowerCase().replace(/(@instapay)+$/gi, '').trim();
    handle = handle.replace(/[^a-z0-9_.-]/g, '');
    return handle ? `${handle}@instapay` : '';
  }
  if (method === 'MOBILE_WALLET') {
    let phone = trimmed.replace(/[\s\-+()]/g, '');
    if (phone.startsWith('0020')) phone = phone.slice(4);
    else if (phone.startsWith('20')) phone = phone.slice(2);
    if (phone.length === 10 && /^[125]\d{8}$/.test(phone)) phone = `0${phone}`;
    return phone;
  }
  return trimmed;
}

export function redactRawPaymentText(rawText: unknown): string {
  if (!rawText || typeof rawText !== 'string') return '';
  return rawText
    .replace(/(رصيدك الحالي هو\s*)[0-9]+(?:\.[0-9]+)?/gi, '$1[REDACTED]')
    .replace(/(your balance is\s*)[0-9]+(?:\.[0-9]+)?/gi, '$1[REDACTED]');
}

export function generateUniquePayableAmount(
  baseAmount: number,
  receiverWallet: string,
  activeIntents: Record<string, any>[],
  senderIdentifier = '',
): number {
  const numBase = Number(Number(baseAmount).toFixed(2));
  const cleanSender = senderIdentifier ? String(senderIdentifier).trim().toLowerCase() : '';
  const activeForScope = activeIntents.filter(i => {
    if (i.status !== 'AWAITING_TRANSFER') return false;
    if (receiverWallet && i.receiver_wallet && i.receiver_wallet !== receiverWallet) return false;
    if (cleanSender) {
      const intentSender = String(i.expected_sender_identifier || '').trim().toLowerCase();
      if (intentSender && intentSender !== cleanSender) return false;
    }
    return true;
  });
  const collision = activeForScope.some(i => Math.abs(Number(i.expected_amount) - numBase) < 0.005);
  if (!collision) return numBase;

  const roundedBase = Math.floor(numBase);
  const taken = new Set(
    activeForScope
      .filter(i => Math.floor(Number(i.expected_amount)) === roundedBase)
      .map(i => Math.round((Number(i.expected_amount) - Math.floor(Number(i.expected_amount))) * 100)),
  );
  for (let s = 10; s <= 99; s++) {
    if (!taken.has(s)) return Number((roundedBase + s / 100).toFixed(2));
  }
  for (let s = 1; s <= 9; s++) {
    if (!taken.has(s)) return Number((roundedBase + s / 100).toFixed(2));
  }
  return numBase;
}

export function parseIncomingTransferText(rawText: string, metadata: Record<string, any> = {}) {
  const fullText = convertEasternArabicNumerals(
    `${rawText || ''} ${metadata.title || ''} ${metadata.text || ''} ${metadata.body || ''} ${metadata.smsBody || ''} ${metadata.appName || ''} ${metadata.package || ''}`,
  )
    .replace(/[\[\{](?:not_text|not_title|sms_body|sms_number|notification_text)[\]\}]/gi, ' ')
    .trim();

  let amount: number | null = metadata.amount && Number(metadata.amount) > 0 ? Number(metadata.amount) : null;
  let paymentMethod: 'INSTAPAY' | 'MOBILE_WALLET' | null = metadata.paymentMethod
    ? (metadata.paymentMethod === 'MOBILE_WALLET' ? 'MOBILE_WALLET' : 'INSTAPAY')
    : null;
  let senderIdentifier: string | null = metadata.senderIdentifier ? String(metadata.senderIdentifier).trim() : null;
  let providerRef: string | null = null;

  const isVodafone =
    /vodafone|vf-cash|فودافون|vfcash|vf cash/i.test(fullText) ||
    /^(VF-Cash|Vodafone|VF)$/i.test(String(metadata.sender || metadata.smsSender || ''));
  const isInstapay =
    /instapay|انستاباي|انستا باي|@instapay|لحظي|حوالة عبر انستاباي/i.test(fullText) ||
    /mysrv|instapay/i.test(String(metadata.package || metadata.appName || ''));

  if (!paymentMethod) {
    if (isInstapay) paymentMethod = 'INSTAPAY';
    else if (isVodafone || /01[0125]\d{8}/.test(fullText)) paymentMethod = 'MOBILE_WALLET';
    else paymentMethod = 'INSTAPAY';
  }

  if (amount === null) {
    const regexes = [
      /(?:فودافون كاش|vf[\s-]*cash|أرسلت|ارسلت|وصلتك|حول لك|تم تحويل|تم إيداع|تم ايداع|مبلغ|بمبلغ|بقيمة|قيمة|استلام|استلمت|تحويل|إيداع|ايداع)[:\s-]+(?:مبلغ\s+)?([0-9]+(?:\.[0-9]+)?)\s*(?:جنيه|جنيها|ج\.م|جم|ج م|egp|le)/i,
      /(?:received|recieved|you have received|you have recieved|you received|you recieved|transfer of)[:\s]+(?:egp|le)?\s*([0-9]+(?:\.[0-9]+)?)/i,
      /(?:received|recieved|you have received|you have recieved|you received|you recieved|transfer of)[:\s]+([0-9]+(?:\.[0-9]+)?)\s*(?:egp|le)?/i,
      /([0-9]+(?:\.[0-9]+)?)\s*(?:egp|le|جنيه|جنيها|ج\.م|جم)\s+(?:received|recieved|from|من|successfully)/i,
      /(?:مبلغ|بمبلغ|بقيمة|قيمة|استلام|استلمت|تحويل|إيداع|ايداع)\s+([0-9]+(?:\.[0-9]+)?)\s*(?:جنيه|جنيها|ج\.م|جم|ج م|egp|le)/i,
      /(?:received|recieved|you have received|you have recieved|you received|you recieved|transfer of)\s+(?:egp|le)?\s*([0-9]+(?:\.[0-9]+)?)/i,
      /(?:received|recieved|you have received|you have recieved|you received|you recieved|transfer of)\s+([0-9]+(?:\.[0-9]+)?)\s*(?:egp|le)?/i,
      /([0-9]+(?:\.[0-9]+)?)\s*(?:egp|le|جنيه|ج\.م|جم)\s+(?:received|recieved|from|من)/i,
      /(?:مبلغ|بمبلغ|بقيمة)\s+([0-9]+(?:\.[0-9]+)?)/i,
      /([0-9]+(?:\.[0-9]+)?)\s*(?:جنيه|جنيها|ج\.م|جم|egp|le)/i,
    ];
    for (const rx of regexes) {
      const m = fullText.match(rx);
      if (m?.[1]) {
        const val = parseFloat(m[1]);
        if (!Number.isNaN(val) && val > 0) {
          amount = val;
          break;
        }
      }
    }
  }

  const receiverWallets = new Set(
    [
      normalizeLocalPhone(getEnv('ADMIN_PHONE', '01015325250')),
      '01041570557',
      ...getEnv('RECEIVER_WALLETS').split(',').map(normalizeLocalPhone),
    ].filter(Boolean),
  );

  if (!senderIdentifier) {
    if (paymentMethod === 'MOBILE_WALLET') {
      const explicit = fullText.match(/(?:من\s+رقم|من|from\s+number|from)\s+(01[0125][0-9]{8})/i);
      if (explicit?.[1] && !receiverWallets.has(explicit[1])) {
        senderIdentifier = explicit[1];
      } else {
        const all = fullText.match(/01[0125][0-9]{8}/g) || [];
        senderIdentifier = all.find(p => !receiverWallets.has(p)) || (all.length === 1 ? all[0] : null);
      }
    } else {
      const handleMatch = fullText.match(/([a-zA-Z0-9._-]+@instapay)/i);
      if (handleMatch?.[1] && !receiverWallets.has(normalizeLocalPhone(handleMatch[1]))) {
        senderIdentifier = handleMatch[1];
      } else {
        const all = fullText.match(/01[0125][0-9]{8}/g) || [];
        senderIdentifier = all.find(p => !receiverWallets.has(p)) || null;
      }
    }
  }

  const refMatch = fullText.match(/(?:رقم العملية|مرجع|المرجع|ref(?:erence)?[:\s_-]+)([0-9a-zA-Z_-]+)/i);
  if (refMatch?.[1]) providerRef = refMatch[1];

  return {
    amount,
    paymentMethod,
    senderIdentifier: senderIdentifier ? normalizeSenderId(paymentMethod, senderIdentifier) : null,
    providerRef: providerRef || '',
    rawText,
  };
}

export async function verifyWebhookHmac(
  secret: string,
  signature: string,
  timestamp: string | undefined,
  rawBody: string,
): Promise<{ ok: boolean; error?: string }> {
  if (timestamp) {
    const diff = Math.abs(Date.now() - Number(timestamp));
    if (Number.isNaN(diff) || diff > 5 * 60 * 1000) {
      return { ok: false, error: 'Timestamp expired or invalid (max 5m drift)' };
    }
    const expected = await hmacSha256Hex(secret, `${rawBody}.${timestamp}`);
    return safeEqual(signature, expected) ? { ok: true } : { ok: false, error: 'Invalid HMAC signature' };
  }
  const expected = await hmacSha256Hex(secret, rawBody);
  return safeEqual(signature, expected) ? { ok: true } : { ok: false, error: 'Invalid HMAC signature' };
}

export async function finalizePaymentVerification(
  supabase: SupabaseClient,
  {
    paymentMethod,
    senderIdentifier,
    amount,
    providerRef,
    rawText = '',
    timestamp = null,
    receiverWallet = null,
  }: {
    paymentMethod: string;
    senderIdentifier: string;
    amount: number;
    providerRef?: string | null;
    rawText?: string;
    timestamp?: string | number | null;
    receiverWallet?: string | null;
  },
) {
  const maxAutoCap = Number(getEnv('PAYMENT_AUTO_CONFIRM_MAX', '5000'));
  const method = paymentMethod === 'MOBILE_WALLET' ? 'MOBILE_WALLET' : 'INSTAPAY';
  const normalizedSender = normalizeSenderId(method, senderIdentifier);
  const numAmount = Number(amount);
  const now = new Date();
  const redactedRaw = redactRawPaymentText(rawText);
  const eventId = `evt_${Date.now()}_${crypto.randomUUID().slice(0, 5)}`;

  // 1. Atomic idempotency claim via primary key insert (eliminates SELECT+UPSERT race)
  const eventHash = providerRef && String(providerRef).trim()
    ? await sha256Hex(`REF:${String(providerRef).trim()}`)
    : await sha256Hex([
      normalizedSender,
      numAmount.toFixed(2),
      String(timestamp || ''),
      rawText.trim().replace(/\s+/g, ' '),
    ].join('|'));

  const { error: hashInsertErr } = await supabase
    .from('payment_event_hashes')
    .insert({ event_hash: eventHash });

  if (hashInsertErr) {
    if (hashInsertErr.code === '23505') {
      return {
        success: true,
        duplicate: true,
        matched: false,
        eventHash,
        message: 'Payment notification has already been processed (idempotent)',
      };
    }
    throw new Error(`Idempotency check failed: ${hashInsertErr.message}`);
  }

  // Record raw incoming payment event and link hash
  await supabase.from('payment_events').insert({
    id: eventId,
    payment_method: method,
    sender_identifier: normalizedSender,
    amount: numAmount,
    provider_ref: providerRef || '',
    is_claimed: false,
    raw_text: redactedRaw,
    received_at: now.toISOString(),
  });
  await supabase
    .from('payment_event_hashes')
    .update({ payment_event_id: eventId })
    .eq('event_hash', eventHash);

  // 2. Stale event check (>24h)
  if (timestamp) {
    const evtTime = new Date(timestamp).getTime();
    if (!Number.isNaN(evtTime) && now.getTime() - evtTime > EVENT_EXPIRY_WINDOW_MS) {
      const revId = `rev_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
      await supabase.from('payment_review_queue').insert({
        id: revId,
        payment_method: method,
        sender_identifier: normalizedSender,
        amount: numAmount,
        provider_ref: providerRef || '',
        raw_text: redactedRaw,
        status: 'REJECTED_STALE',
        reason: 'Payment event is older than the allowed 24-hour verification window',
        received_at: now.toISOString(),
      });
      return { success: true, matched: false, status: 'REJECTED_STALE', eventId: revId, requiresReview: true };
    }
  }

  // 3. Auto-confirm cap check
  if (numAmount > maxAutoCap) {
    const revId = `rev_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
    await supabase.from('payment_review_queue').insert({
      id: revId,
      payment_method: method,
      sender_identifier: normalizedSender,
      amount: numAmount,
      provider_ref: providerRef || '',
      raw_text: redactedRaw,
      status: 'REQUIRES_MANUAL_REVIEW',
      reason: `Amount (${numAmount} EGP) exceeds maximum auto-confirm cap of ${maxAutoCap} EGP`,
      received_at: now.toISOString(),
    });
    return { success: true, matched: false, status: 'REQUIRES_MANUAL_REVIEW', eventId: revId, requiresReview: true };
  }

  // 4. Fetch non-expired open AWAITING_TRANSFER intents
  const nowIso = now.toISOString();
  let { data: openIntents } = await supabase
    .from('payment_intents')
    .select('*')
    .eq('status', 'AWAITING_TRANSFER')
    .eq('payment_method', method)
    .eq('expected_sender_identifier', normalizedSender)
    .gt('expires_at', nowIso);

  // Cross-method fallback: customer picked InstaPay on screen but transferred to Vodafone Cash wallet (or vice-versa)
  if (!openIntents || openIntents.length === 0) {
    const { data: crossIntents } = await supabase
      .from('payment_intents')
      .select('*')
      .eq('status', 'AWAITING_TRANSFER')
      .eq('expected_sender_identifier', normalizedSender)
      .gt('expires_at', nowIso);
    openIntents = crossIntents;
  }

  const candidates = (openIntents || []).filter(i =>
    !receiverWallet || !i.receiver_wallet || i.receiver_wallet === receiverWallet,
  );
  const exactMatches = candidates.filter(i => {
    const expected = Number(i.expected_amount || 0);
    return Math.abs(numAmount - expected) <= 0.005;
  });
  const overMatches = candidates.filter(i => {
    const expected = Number(i.expected_amount || 0);
    return numAmount > expected + 0.005;
  });
  const matching = exactMatches.length > 0 ? exactMatches : overMatches;

  if (matching.length > 1) {
    const revId = `rev_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
    await supabase.from('payment_review_queue').insert({
      id: revId,
      payment_method: method,
      sender_identifier: normalizedSender,
      amount: numAmount,
      provider_ref: providerRef || '',
      raw_text: redactedRaw,
      status: 'AMBIGUOUS_MATCH',
      reason: 'Multiple open intents found for this sender and amount. Sent to review queue.',
      extra: { matchingIntentIds: matching.map(i => i.id) },
      received_at: now.toISOString(),
    });
    return { success: true, matched: false, status: 'AMBIGUOUS_MATCH', eventId: revId, requiresReview: true };
  }

  if (matching.length === 1) {
    const intent = matching[0];
    const { data: rpcRes, error: rpcErr } = await supabase.rpc('rpc_finalize_payment_atomic', {
      p_intent_id: intent.id,
      p_event_id: eventId,
      p_actual_amount: numAmount,
      p_provider_ref: providerRef || '',
      p_raw_text: redactedRaw,
      p_actor: 'payment_oracle',
    });

    if (rpcErr || !rpcRes) {
      throw new Error(rpcErr?.message || 'Atomic payment finalization failed');
    }

    if (rpcRes.requiresReview) {
      return {
        success: true,
        matched: false,
        requiresReview: true,
        status: rpcRes.status,
        eventId: rpcRes.reviewId,
        message: 'Payment routed to manual review queue.',
      };
    }

    const excessAmount = Number(rpcRes.excessAmount || 0);
    if (rpcRes.walletTopUp) {
      return {
        success: true,
        matched: true,
        walletTopUp: true,
        amount: numAmount,
        excessAmount,
        walletBalance: rpcRes.walletBalance,
      };
    }

    if (rpcRes.matched && rpcRes.bookingId) {
      const { data: b } = await supabase
        .from('bookings')
        .select('*')
        .eq('id', rpcRes.bookingId)
        .maybeSingle();

      if (b && !rpcRes.alreadyConfirmed) {
        if (b.customer_phone) {
          await sendSmsOrWhatsApp({
            phone: b.customer_phone,
            message: `✅ تم استلام التحويل وتأكيد حجزك في حجزي بنجاح! رقم الحجز: ${b.id}.`,
          });
        }
        const venueObj = b.venue_id ? await loadFullVenueWithUnits(supabase, b.venue_id) : null;
        await notifyVenueOwner(supabase, {
          venue: venueObj,
          booking: b,
          eventType: 'booking_confirmed',
        });
      }

      return { success: true, matched: true, bookingId: rpcRes.bookingId, amount: numAmount, excessAmount };
    }
  }

  // No open intent matched -> route to payment_review_queue cleanly
  const revId = `rev_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
  await supabase.from('payment_review_queue').insert({
    id: revId,
    payment_method: method,
    sender_identifier: normalizedSender,
    amount: numAmount,
    provider_ref: providerRef || '',
    raw_text: redactedRaw,
    status: 'UNMATCHED',
    reason: 'No open payment intent found for this amount and sender',
    received_at: now.toISOString(),
  });

  return {
    success: true,
    matched: false,
    status: 'UNMATCHED',
    eventId: revId,
    amount: numAmount,
    paymentMethod: method,
    senderIdentifier: normalizedSender,
    requiresReview: true,
    message: 'Payment notification recorded.',
  };
}

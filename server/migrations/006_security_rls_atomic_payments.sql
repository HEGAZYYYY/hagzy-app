-- =============================================================================
-- Migration 006: Security Hardening, Fixed Client RLS, Storage RLS,
--                Rate Limiting & Atomic Payment / Cancel / Reschedule RPCs
-- =============================================================================
-- Idempotent migration (do NOT wrap in BEGIN/COMMIT; server/migrate.js manages
-- the enclosing transaction).

-- 1. Drop blocking RESTRICTIVE deny_client_api_access policies on client-readable
--    tables while maintaining read-only column grants and zero write policies.
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'venues',
    'bookable_units',
    'users',
    'bookings',
    'wallet_ledger',
    'payment_intents'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS deny_client_api_access ON public.%I;', tbl);
  END LOOP;
END;
$$;

-- Tighten SELECT column grants to exclude sensitive/internal columns (e.g. extra, owner contacts)
REVOKE ALL ON TABLE public.venues FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, name, name_en, category, city, area, address, description, phone,
  price_per_hour, deposit_percent, pricing_mode, rating, reviews_count,
  is_active, is_deleted, images, amenities, rules, services, created_at, updated_at
) ON public.venues TO anon, authenticated;

REVOKE ALL ON TABLE public.bookings FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, customer_id, venue_id, unit_id, unit_name, venue_name,
  customer_name, customer_phone, customer_email, booking_date,
  starts_at, ends_at, duration_minutes, status,
  total_price, deposit_amount, due_now, actual_paid_amount, excess_amount,
  payment_method, payment_reference, confirmed, cancelled, checked_in,
  checked_in_at, confirmed_at, cancelled_at, expires_at,
  reminder_offset_minutes, reminder_sent_at, created_at, updated_at
) ON public.bookings TO authenticated;

REVOKE ALL ON TABLE public.wallet_ledger FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, user_id, booking_id, amount, entry_type, reference_id, description, actor, created_at
) ON public.wallet_ledger TO authenticated;

REVOKE ALL ON TABLE public.payment_intents FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, booking_id, raw_booking_id, user_id, payment_method, receiver_wallet,
  expected_sender_identifier, expected_amount, actual_amount, excess_amount,
  status, verified_at, expires_at, created_at, updated_at
) ON public.payment_intents TO authenticated;

-- 2. Storage RLS policy for public venue images bucket (reads public, writes service_role only)
DO $$
BEGIN
  IF to_regclass('storage.objects') IS NOT NULL THEN
    DROP POLICY IF EXISTS public_read_venue_images ON storage.objects;
    CREATE POLICY public_read_venue_images ON storage.objects
      FOR SELECT TO anon, authenticated
      USING (bucket_id = 'venue-images');
  END IF;
END;
$$;

-- 3. Persistent sliding/fixed-window rate limiting table & atomic RPC
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 1,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_expires_at
  ON public.rate_limits (expires_at);

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.rpc_check_rate_limit(
  p_key TEXT,
  p_max_attempts INTEGER DEFAULT 10,
  p_window_seconds INTEGER DEFAULT 900
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_max INTEGER := GREATEST(1, COALESCE(p_max_attempts, 10));
  v_win INTEGER := GREATEST(1, COALESCE(p_window_seconds, 900));
  v_expires TIMESTAMPTZ := v_now + make_interval(secs => v_win);
  v_count INTEGER;
  v_reset_at TIMESTAMPTZ;
BEGIN
  IF p_key IS NULL OR LENGTH(TRIM(p_key)) = 0 THEN
    RETURN jsonb_build_object('allowed', false, 'remaining', 0, 'retryAfterSeconds', v_win);
  END IF;

  -- Opportunistic bounded purge of expired keys
  DELETE FROM public.rate_limits
  WHERE key IN (
    SELECT key
    FROM public.rate_limits
    WHERE expires_at < v_now - INTERVAL '1 hour'
    LIMIT 50
  );

  INSERT INTO public.rate_limits (key, count, window_started_at, expires_at)
  VALUES (p_key, 1, v_now, v_expires)
  ON CONFLICT (key) DO UPDATE
  SET
    count = CASE
      WHEN public.rate_limits.expires_at <= v_now THEN 1
      ELSE public.rate_limits.count + 1
    END,
    window_started_at = CASE
      WHEN public.rate_limits.expires_at <= v_now THEN v_now
      ELSE public.rate_limits.window_started_at
    END,
    expires_at = CASE
      WHEN public.rate_limits.expires_at <= v_now THEN v_expires
      ELSE public.rate_limits.expires_at
    END
  RETURNING count, expires_at INTO v_count, v_reset_at;

  RETURN jsonb_build_object(
    'allowed', v_count <= v_max,
    'count', v_count,
    'remaining', GREATEST(0, v_max - v_count),
    'retryAfterSeconds', GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_reset_at - v_now)))::INTEGER)
  );
END;
$$;

-- 4. Deduplicate existing AWAITING_TRANSFER intents per booking before enforcing
--    one open payment intent per booking via partial unique index.
WITH ranked_open_intents AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY booking_id
      ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC
    ) AS rn
  FROM public.payment_intents
  WHERE status = 'AWAITING_TRANSFER'
    AND booking_id IS NOT NULL
)
UPDATE public.payment_intents pi
SET
  status = 'CANCELLED',
  updated_at = NOW(),
  extra = COALESCE(pi.extra, '{}'::jsonb) || jsonb_build_object('dedupedByMigration', '006')
FROM ranked_open_intents r
WHERE pi.id = r.id
  AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS uq_open_intent_per_booking
  ON public.payment_intents (booking_id)
  WHERE status = 'AWAITING_TRANSFER' AND booking_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_bookings_venue_unit_active
  ON public.bookings (venue_id, COALESCE(unit_id, ''), starts_at)
  WHERE cancelled = FALSE AND status NOT IN ('cancelled', 'expired', 'no_show');

-- 5. Harden rpc_apply_wallet_entry_atomic to compute balance directly from wallet_ledger
CREATE OR REPLACE FUNCTION public.rpc_apply_wallet_entry_atomic(
  p_entry_id TEXT,
  p_user_id TEXT,
  p_booking_id TEXT,
  p_amount NUMERIC,
  p_entry_type TEXT,
  p_reference_id TEXT,
  p_description TEXT,
  p_actor TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user RECORD;
  v_ledger_balance NUMERIC(12, 2);
  v_new_balance NUMERIC(12, 2);
  v_entry RECORD;
BEGIN
  SELECT id, wallet_balance INTO v_user
  FROM public.users
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'User not found');
  END IF;

  IF p_entry_type = 'WELCOME_BONUS' AND EXISTS (
    SELECT 1 FROM public.wallet_ledger
    WHERE user_id = p_user_id AND entry_type = 'WELCOME_BONUS'
  ) THEN
    RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Welcome gift balance has already been claimed for this account');
  END IF;

  SELECT COALESCE(SUM(amount), 0)::NUMERIC(12, 2) INTO v_ledger_balance
  FROM public.wallet_ledger
  WHERE user_id = p_user_id;

  v_new_balance := ROUND(v_ledger_balance + COALESCE(p_amount, 0), 2);
  IF COALESCE(p_amount, 0) < 0 AND v_new_balance < 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'status', 402,
      'error', 'Insufficient wallet balance.',
      'available', v_ledger_balance,
      'required', ABS(p_amount)
    );
  END IF;

  INSERT INTO public.wallet_ledger (
    id, user_id, booking_id, amount, entry_type, reference_id, description, actor
  )
  VALUES (
    p_entry_id, p_user_id, p_booking_id, ROUND(p_amount, 2), p_entry_type, p_reference_id,
    COALESCE(p_description, ''), COALESCE(p_actor, 'system')
  )
  RETURNING * INTO v_entry;

  SELECT COALESCE(SUM(amount), 0)::NUMERIC(12, 2) INTO v_new_balance
  FROM public.wallet_ledger
  WHERE user_id = p_user_id;

  UPDATE public.users
  SET wallet_balance = v_new_balance
  WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'ok', true,
    'walletBalance', v_new_balance,
    'entry', jsonb_build_object(
      'id', v_entry.id,
      'userId', v_entry.user_id,
      'bookingId', v_entry.booking_id,
      'amount', v_entry.amount,
      'type', v_entry.entry_type,
      'referenceId', v_entry.reference_id,
      'description', v_entry.description,
      'actor', v_entry.actor,
      'createdAt', v_entry.created_at
    )
  );
END;
$$;

-- 6. Harden rpc_book_slot_atomic so due_now=0 is committed atomically on wallet payments
--    and balance validation reads wallet_ledger under row lock.
CREATE OR REPLACE FUNCTION public.rpc_book_slot_atomic(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_booking_id TEXT := p_payload->>'id';
  v_customer_id TEXT := NULLIF(p_payload->>'customerId', '');
  v_venue_id TEXT := p_payload->>'venueId';
  v_unit_id TEXT := NULLIF(p_payload->>'unitId', '');
  v_unit_name TEXT := COALESCE(p_payload->>'unitName', '');
  v_venue_name TEXT := COALESCE(p_payload->>'venueName', '');
  v_customer_name TEXT := COALESCE(p_payload->>'customerName', '');
  v_customer_phone TEXT := COALESCE(p_payload->>'customerPhone', '');
  v_customer_email TEXT := LOWER(COALESCE(p_payload->>'customerEmail', ''));
  v_booking_date TEXT := COALESCE(p_payload->>'bookingDate', '');
  v_starts_at TIMESTAMPTZ := (p_payload->>'startsAt')::timestamptz;
  v_duration INTEGER := GREATEST(15, LEAST(720, COALESCE((p_payload->>'durationMinutes')::integer, 60)));
  v_ends_at TIMESTAMPTZ := v_starts_at + make_interval(mins => v_duration);
  v_status TEXT := COALESCE(p_payload->>'status', 'pending_payment');
  v_total_price NUMERIC(12, 2) := ROUND(COALESCE((p_payload->>'totalPrice')::numeric, 0), 2);
  v_deposit_amount NUMERIC(12, 2) := ROUND(COALESCE((p_payload->>'depositAmount')::numeric, 0), 2);
  v_due_now NUMERIC(12, 2) := ROUND(COALESCE((p_payload->>'dueNow')::numeric, 0), 2);
  v_actual_paid NUMERIC(12, 2) := ROUND(COALESCE((p_payload->>'actualPaidAmount')::numeric, 0), 2);
  v_payment_method TEXT := COALESCE(p_payload->>'paymentMethod', '');
  v_confirmed BOOLEAN := COALESCE((p_payload->>'confirmed')::boolean, false);
  v_expires_at TIMESTAMPTZ := NULLIF(p_payload->>'expiresAt', '')::timestamptz;
  v_reminder_offset INTEGER := GREATEST(0, LEAST(10080, COALESCE(NULLIF(p_payload->>'reminderOffsetMinutes', '')::integer, 120)));
  v_extra JSONB := COALESCE(p_payload->'extra', '{}'::jsonb);
  v_charge_wallet BOOLEAN := COALESCE((p_payload->>'chargeWallet')::boolean, false);
  v_ledger_id TEXT := NULLIF(p_payload->>'ledgerEntryId', '');
  v_audit_id TEXT := COALESCE(p_payload->>'auditId', 'aud_' || v_booking_id);
  v_actor TEXT := COALESCE(p_payload->>'actor', 'customer');
  v_conflict_exists BOOLEAN;
  v_wallet_balance NUMERIC(12, 2) := NULL;
BEGIN
  IF v_booking_id IS NULL OR v_venue_id IS NULL OR v_starts_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Missing required booking fields');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_venue_id || '::' || COALESCE(v_unit_id, '')));

  SELECT EXISTS (
    SELECT 1
    FROM public.bookings b
    WHERE b.venue_id = v_venue_id
      AND COALESCE(b.unit_id, '') = COALESCE(v_unit_id, '')
      AND b.id <> v_booking_id
      AND b.cancelled = FALSE
      AND b.status NOT IN ('cancelled', 'expired', 'no_show')
      AND (b.status = 'confirmed' OR b.confirmed = TRUE OR b.expires_at IS NULL OR b.expires_at > NOW())
      AND b.starts_at < v_ends_at
      AND COALESCE(b.ends_at, b.starts_at + make_interval(mins => b.duration_minutes)) > v_starts_at
  ) INTO v_conflict_exists;

  IF v_conflict_exists THEN
    RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'This time slot is already reserved or on hold by another customer.');
  END IF;

  IF v_charge_wallet THEN
    IF v_customer_id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'status', 401, 'error', 'Authentication is required to pay with your wallet');
    END IF;

    PERFORM 1 FROM public.users WHERE id = v_customer_id FOR UPDATE;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Account not found');
    END IF;

    SELECT COALESCE(SUM(amount), 0)::NUMERIC(12, 2) INTO v_wallet_balance
    FROM public.wallet_ledger
    WHERE user_id = v_customer_id;

    IF COALESCE(v_wallet_balance, 0) < v_due_now THEN
      RETURN jsonb_build_object(
        'ok', false,
        'status', 402,
        'error', 'Insufficient wallet balance.',
        'available', v_wallet_balance,
        'required', v_due_now
      );
    END IF;
  END IF;

  INSERT INTO public.bookings (
    id, customer_id, venue_id, unit_id, unit_name, venue_name,
    customer_name, customer_phone, customer_email, booking_date,
    starts_at, ends_at, duration_minutes, status,
    total_price, deposit_amount, due_now, actual_paid_amount,
    payment_method, confirmed, cancelled, confirmed_at, expires_at,
    reminder_offset_minutes, extra
  )
  VALUES (
    v_booking_id, v_customer_id, v_venue_id, v_unit_id, v_unit_name, v_venue_name,
    v_customer_name, v_customer_phone, v_customer_email, v_booking_date,
    v_starts_at, v_ends_at, v_duration, v_status,
    v_total_price, v_deposit_amount,
    CASE WHEN v_charge_wallet THEN 0 ELSE v_due_now END,
    CASE WHEN v_charge_wallet AND v_actual_paid <= 0 THEN v_due_now ELSE v_actual_paid END,
    v_payment_method, v_confirmed, FALSE,
    CASE WHEN v_confirmed THEN NOW() ELSE NULL END,
    v_expires_at, v_reminder_offset, v_extra
  );

  IF v_charge_wallet AND v_due_now > 0 THEN
    INSERT INTO public.wallet_ledger (
      id, user_id, booking_id, amount, entry_type, reference_id, description, actor
    )
    VALUES (
      COALESCE(v_ledger_id, 'led_' || v_booking_id),
      v_customer_id,
      v_booking_id,
      -v_due_now,
      'BOOKING_DEPOSIT',
      v_booking_id,
      'Booking deposit for ' || v_venue_name,
      'customer'
    );

    SELECT COALESCE(SUM(amount), 0)::NUMERIC(12, 2) INTO v_wallet_balance
    FROM public.wallet_ledger
    WHERE user_id = v_customer_id;

    UPDATE public.users
    SET wallet_balance = v_wallet_balance
    WHERE id = v_customer_id;
  END IF;

  INSERT INTO public.audit_log (
    id, booking_id, venue_id, user_id, action, from_status, to_status, actor, reason
  )
  VALUES (
    v_audit_id, v_booking_id, v_venue_id, v_customer_id,
    'booking_created', NULL, v_status, v_actor,
    CASE WHEN v_charge_wallet THEN 'Wallet deposit paid at booking' ELSE 'Booking hold created' END
  );

  RETURN jsonb_build_object(
    'ok', true,
    'walletBalance', v_wallet_balance
  );
END;
$$;

-- 7. Atomic payment finalization RPC (top-up + booking confirmation with anti-resurrection & unit-scoped conflict guard)
CREATE OR REPLACE FUNCTION public.rpc_finalize_payment_atomic(
  p_intent_id TEXT,
  p_event_id TEXT,
  p_actual_amount NUMERIC,
  p_provider_ref TEXT,
  p_raw_text TEXT DEFAULT '',
  p_actor TEXT DEFAULT 'payment_oracle'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_intent RECORD;
  v_booking RECORD;
  v_now TIMESTAMPTZ := NOW();
  v_amount NUMERIC(12, 2) := ROUND(COALESCE(p_actual_amount, 0), 2);
  v_excess NUMERIC(12, 2);
  v_conflict_exists BOOLEAN;
  v_rev_id TEXT;
  v_wallet_res JSONB;
  v_uid_suffix TEXT := SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', '') FROM 1 FOR 8);
BEGIN
  SELECT * INTO v_intent
  FROM public.payment_intents
  WHERE id = p_intent_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Payment intent not found');
  END IF;

  IF v_intent.status <> 'AWAITING_TRANSFER' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'matched', false,
      'alreadyFinalized', true,
      'intentStatus', v_intent.status
    );
  END IF;

  IF v_intent.expires_at IS NOT NULL AND v_intent.expires_at < v_now THEN
    UPDATE public.payment_intents
    SET status = 'EXPIRED', updated_at = v_now
    WHERE id = v_intent.id;
    RETURN jsonb_build_object('ok', false, 'status', 410, 'error', 'Payment intent has expired');
  END IF;

  v_excess := GREATEST(0, ROUND(v_amount - COALESCE(v_intent.expected_amount, 0), 2));

  -- Wallet top-up intent
  IF COALESCE(v_intent.raw_booking_id, '') LIKE 'wallet_topup_%' AND v_intent.user_id IS NOT NULL THEN
    UPDATE public.payment_intents
    SET
      status = 'VERIFIED',
      verified_at = v_now,
      actual_amount = v_amount,
      excess_amount = v_excess,
      updated_at = v_now
    WHERE id = v_intent.id;

    IF p_event_id IS NOT NULL AND LENGTH(TRIM(p_event_id)) > 0 THEN
      UPDATE public.payment_events
      SET is_claimed = TRUE, matched_intent_id = v_intent.id
      WHERE id = p_event_id;
    END IF;

    v_wallet_res := public.rpc_apply_wallet_entry_atomic(
      'led_topup_' || v_uid_suffix,
      v_intent.user_id,
      NULL,
      v_amount,
      'TOPUP',
      v_intent.id,
      'Automated wallet top-up via ' || COALESCE(v_intent.payment_method, 'INSTAPAY'),
      COALESCE(NULLIF(p_actor, ''), 'payment_oracle')
    );

    RETURN jsonb_build_object(
      'ok', COALESCE((v_wallet_res->>'ok')::boolean, false),
      'matched', true,
      'walletTopUp', true,
      'amount', v_amount,
      'excessAmount', v_excess,
      'walletBalance', v_wallet_res->'walletBalance'
    );
  END IF;

  IF v_intent.booking_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Intent has no booking or top-up target');
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = v_intent.booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Target booking not found');
  END IF;

  -- Anti-resurrection: never auto-confirm cancelled / expired / no_show bookings
  IF v_booking.cancelled = TRUE OR v_booking.status IN ('cancelled', 'expired', 'no_show') THEN
    v_rev_id := 'rev_exp_' || v_uid_suffix;
    UPDATE public.payment_intents
    SET
      status = 'CANCELLED',
      actual_amount = v_amount,
      excess_amount = v_excess,
      updated_at = v_now,
      extra = COALESCE(extra, '{}'::jsonb) || jsonb_build_object('reviewId', v_rev_id, 'reason', 'expired_booking')
    WHERE id = v_intent.id;

    IF p_event_id IS NOT NULL AND LENGTH(TRIM(p_event_id)) > 0 THEN
      UPDATE public.payment_events
      SET is_claimed = TRUE, matched_intent_id = v_intent.id, booking_id = v_booking.id
      WHERE id = p_event_id;
    END IF;

    INSERT INTO public.payment_review_queue (
      id, intent_id, booking_id, user_id, payment_method, sender_identifier,
      amount, provider_ref, raw_text, status, reason, received_at
    )
    VALUES (
      v_rev_id, v_intent.id, v_booking.id, v_booking.customer_id,
      COALESCE(v_intent.payment_method, 'INSTAPAY'),
      COALESCE(v_intent.expected_sender_identifier, ''),
      v_amount, COALESCE(p_provider_ref, ''), COALESCE(p_raw_text, ''),
      'PENDING_REVIEW',
      'Payment arrived after booking was cancelled or expired. Requires manual resolution or wallet credit.',
      v_now
    );

    RETURN jsonb_build_object(
      'ok', true,
      'matched', false,
      'requiresReview', true,
      'status', 'EXPIRED_BOOKING_PAYMENT',
      'reviewId', v_rev_id
    );
  END IF;

  IF v_booking.confirmed = TRUE OR v_booking.status IN ('confirmed', 'checked_in', 'completed') THEN
    UPDATE public.payment_intents
    SET status = 'VERIFIED', verified_at = v_now, actual_amount = v_amount, excess_amount = v_excess, updated_at = v_now
    WHERE id = v_intent.id;

    IF p_event_id IS NOT NULL AND LENGTH(TRIM(p_event_id)) > 0 THEN
      UPDATE public.payment_events
      SET is_claimed = TRUE, matched_intent_id = v_intent.id, booking_id = v_booking.id
      WHERE id = p_event_id;
    END IF;

    RETURN jsonb_build_object('ok', true, 'matched', true, 'alreadyConfirmed', true, 'bookingId', v_booking.id);
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_booking.venue_id || '::' || COALESCE(v_booking.unit_id, '')));

  SELECT EXISTS (
    SELECT 1
    FROM public.bookings b
    WHERE b.venue_id = v_booking.venue_id
      AND COALESCE(b.unit_id, '') = COALESCE(v_booking.unit_id, '')
      AND b.id <> v_booking.id
      AND b.cancelled = FALSE
      AND b.status NOT IN ('cancelled', 'expired', 'no_show')
      AND (b.status = 'confirmed' OR b.confirmed = TRUE OR b.expires_at IS NULL OR b.expires_at > v_now)
      AND b.starts_at < COALESCE(v_booking.ends_at, v_booking.starts_at + make_interval(mins => v_booking.duration_minutes))
      AND COALESCE(b.ends_at, b.starts_at + make_interval(mins => b.duration_minutes)) > v_booking.starts_at
  ) INTO v_conflict_exists;

  IF v_conflict_exists THEN
    v_rev_id := 'rev_conflict_' || v_uid_suffix;

    IF p_event_id IS NOT NULL AND LENGTH(TRIM(p_event_id)) > 0 THEN
      UPDATE public.payment_events
      SET is_claimed = TRUE, matched_intent_id = v_intent.id, booking_id = v_booking.id
      WHERE id = p_event_id;
    END IF;

    INSERT INTO public.payment_review_queue (
      id, intent_id, booking_id, user_id, payment_method, sender_identifier,
      amount, provider_ref, raw_text, status, reason, received_at
    )
    VALUES (
      v_rev_id, v_intent.id, v_booking.id, v_booking.customer_id,
      COALESCE(v_intent.payment_method, 'INSTAPAY'),
      COALESCE(v_intent.expected_sender_identifier, ''),
      v_amount, COALESCE(p_provider_ref, ''), COALESCE(p_raw_text, ''),
      'SLOT_CONFLICT',
      'Booking slot is already booked by another confirmed reservation.',
      v_now
    );

    RETURN jsonb_build_object(
      'ok', true,
      'matched', false,
      'requiresReview', true,
      'status', 'SLOT_CONFLICT',
      'reviewId', v_rev_id
    );
  END IF;

  UPDATE public.payment_intents
  SET
    status = 'VERIFIED',
    verified_at = v_now,
    actual_amount = v_amount,
    excess_amount = v_excess,
    updated_at = v_now
  WHERE id = v_intent.id;

  IF p_event_id IS NOT NULL AND LENGTH(TRIM(p_event_id)) > 0 THEN
    UPDATE public.payment_events
    SET is_claimed = TRUE, matched_intent_id = v_intent.id, booking_id = v_booking.id
    WHERE id = p_event_id;
  END IF;

  UPDATE public.bookings
  SET
    status = 'confirmed',
    confirmed = TRUE,
    due_now = 0,
    actual_paid_amount = v_amount,
    excess_amount = v_excess,
    payment_method = COALESCE(NULLIF(v_intent.payment_method, ''), payment_method),
    payment_reference = COALESCE(NULLIF(p_provider_ref, ''), payment_reference),
    confirmed_at = v_now,
    expires_at = NULL,
    updated_at = v_now
  WHERE id = v_booking.id;

  IF v_excess > 0 AND v_booking.customer_id IS NOT NULL THEN
    PERFORM public.rpc_apply_wallet_entry_atomic(
      'led_exc_' || v_uid_suffix,
      v_booking.customer_id,
      v_booking.id,
      v_excess,
      'EXCESS_PAYMENT',
      v_intent.id,
      'Excess transfer credited to wallet for booking ' || v_booking.id,
      COALESCE(NULLIF(p_actor, ''), 'payment_oracle')
    );
  END IF;

  INSERT INTO public.audit_log (
    id, booking_id, venue_id, user_id, action, from_status, to_status, actor, reason
  )
  VALUES (
    'aud_pay_' || v_uid_suffix,
    v_booking.id,
    v_booking.venue_id,
    v_booking.customer_id,
    'booking_confirmed',
    v_booking.status,
    'confirmed',
    COALESCE(NULLIF(p_actor, ''), 'payment_oracle'),
    'Automated exact payment match'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'matched', true,
    'bookingId', v_booking.id,
    'amount', v_amount,
    'excessAmount', v_excess
  );
END;
$$;

-- 8. Atomic booking cancellation + idempotent refund RPC
CREATE OR REPLACE FUNCTION public.rpc_cancel_booking_atomic(
  p_booking_id TEXT,
  p_actor TEXT,
  p_reason TEXT DEFAULT 'Booking cancelled',
  p_refund_user_id TEXT DEFAULT NULL,
  p_refund_amount NUMERIC DEFAULT 0,
  p_allow_past BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_booking RECORD;
  v_now TIMESTAMPTZ := NOW();
  v_refund NUMERIC(12, 2) := GREATEST(0, ROUND(COALESCE(p_refund_amount, 0), 2));
  v_refunded BOOLEAN := FALSE;
  v_wallet_res JSONB := NULL;
  v_wallet_balance NUMERIC(12, 2) := NULL;
  v_uid_suffix TEXT := SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', '') FROM 1 FOR 8);
BEGIN
  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Booking not found');
  END IF;

  IF v_booking.cancelled = TRUE OR v_booking.status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'This booking has already been cancelled.');
  END IF;

  IF v_booking.status IN ('expired', 'completed', 'checked_in', 'no_show') THEN
    RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Cannot cancel booking in status: ' || v_booking.status);
  END IF;

  IF NOT COALESCE(p_allow_past, false) AND v_booking.starts_at <= v_now THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Cannot cancel a booking that has already started or elapsed.');
  END IF;

  UPDATE public.bookings
  SET
    status = 'cancelled',
    cancelled = TRUE,
    cancelled_at = v_now,
    expires_at = NULL,
    updated_at = v_now
  WHERE id = v_booking.id;

  UPDATE public.payment_intents
  SET status = 'CANCELLED', updated_at = v_now
  WHERE booking_id = v_booking.id
    AND status = 'AWAITING_TRANSFER';

  IF v_refund > 0 AND p_refund_user_id IS NOT NULL AND LENGTH(TRIM(p_refund_user_id)) > 0 THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.wallet_ledger
      WHERE booking_id = v_booking.id
        AND entry_type = 'REFUND'
    ) THEN
      v_wallet_res := public.rpc_apply_wallet_entry_atomic(
        'led_ref_' || v_uid_suffix,
        p_refund_user_id,
        v_booking.id,
        v_refund,
        'REFUND',
        v_booking.id,
        COALESCE(NULLIF(p_reason, ''), 'Refund for cancelled booking ' || v_booking.id),
        COALESCE(NULLIF(p_actor, ''), 'system')
      );
      IF COALESCE((v_wallet_res->>'ok')::boolean, false) THEN
        v_refunded := TRUE;
        v_wallet_balance := (v_wallet_res->>'walletBalance')::numeric;
      END IF;
    END IF;
  END IF;

  INSERT INTO public.audit_log (
    id, booking_id, venue_id, user_id, action, from_status, to_status, actor, reason
  )
  VALUES (
    'aud_can_' || v_uid_suffix,
    v_booking.id,
    v_booking.venue_id,
    COALESCE(NULLIF(p_refund_user_id, ''), v_booking.customer_id),
    'booking_transition',
    v_booking.status,
    'cancelled',
    COALESCE(NULLIF(p_actor, ''), 'system'),
    COALESCE(NULLIF(p_reason, ''), 'Booking cancelled')
  );

  RETURN jsonb_build_object(
    'ok', true,
    'bookingId', v_booking.id,
    'refunded', v_refunded,
    'walletBalance', v_wallet_balance
  );
END;
$$;

-- 9. Atomic booking reschedule RPC with unit-scoped overlap prevention
CREATE OR REPLACE FUNCTION public.rpc_reschedule_booking_atomic(
  p_booking_id TEXT,
  p_new_starts_at TIMESTAMPTZ,
  p_new_duration INTEGER DEFAULT NULL,
  p_actor TEXT DEFAULT 'customer'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_booking RECORD;
  v_now TIMESTAMPTZ := NOW();
  v_dur INTEGER;
  v_ends_at TIMESTAMPTZ;
  v_conflict_exists BOOLEAN;
  v_uid_suffix TEXT := SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', '') FROM 1 FOR 8);
BEGIN
  IF p_new_starts_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'New start time is required');
  END IF;

  IF p_new_starts_at <= v_now THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Cannot reschedule into the past');
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Booking not found');
  END IF;

  IF v_booking.cancelled = TRUE OR v_booking.status IN ('cancelled', 'expired', 'checked_in', 'completed', 'no_show') THEN
    RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Cannot reschedule booking in current status');
  END IF;

  IF v_booking.starts_at <= v_now THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Cannot reschedule a booking that has already started');
  END IF;

  v_dur := GREATEST(15, LEAST(720, COALESCE(p_new_duration, v_booking.duration_minutes, 60)));
  v_ends_at := p_new_starts_at + make_interval(mins => v_dur);

  PERFORM pg_advisory_xact_lock(hashtext(v_booking.venue_id || '::' || COALESCE(v_booking.unit_id, '')));

  SELECT EXISTS (
    SELECT 1
    FROM public.bookings b
    WHERE b.venue_id = v_booking.venue_id
      AND COALESCE(b.unit_id, '') = COALESCE(v_booking.unit_id, '')
      AND b.id <> v_booking.id
      AND b.cancelled = FALSE
      AND b.status NOT IN ('cancelled', 'expired', 'no_show')
      AND (b.status = 'confirmed' OR b.confirmed = TRUE OR b.expires_at IS NULL OR b.expires_at > v_now)
      AND b.starts_at < v_ends_at
      AND COALESCE(b.ends_at, b.starts_at + make_interval(mins => b.duration_minutes)) > p_new_starts_at
  ) INTO v_conflict_exists;

  IF v_conflict_exists THEN
    RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Requested time slot is not available');
  END IF;

  UPDATE public.bookings
  SET
    starts_at = p_new_starts_at,
    ends_at = v_ends_at,
    duration_minutes = v_dur,
    reminder_sent_at = NULL,
    updated_at = v_now
  WHERE id = v_booking.id;

  INSERT INTO public.audit_log (
    id, booking_id, venue_id, user_id, action, from_status, to_status, actor, reason, details
  )
  VALUES (
    'aud_res_' || v_uid_suffix,
    v_booking.id,
    v_booking.venue_id,
    v_booking.customer_id,
    'booking_rescheduled',
    v_booking.status,
    v_booking.status,
    COALESCE(NULLIF(p_actor, ''), 'customer'),
    'Booking rescheduled',
    jsonb_build_object('previousStartsAt', v_booking.starts_at, 'newStartsAt', p_new_starts_at)
  );

  RETURN jsonb_build_object('ok', true, 'bookingId', v_booking.id, 'startsAt', p_new_starts_at, 'endsAt', v_ends_at);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_check_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_check_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_apply_wallet_entry_atomic(TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_apply_wallet_entry_atomic(TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_book_slot_atomic(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_book_slot_atomic(JSONB) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_finalize_payment_atomic(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_finalize_payment_atomic(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_cancel_booking_atomic(TEXT, TEXT, TEXT, TEXT, NUMERIC, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cancel_booking_atomic(TEXT, TEXT, TEXT, TEXT, NUMERIC, BOOLEAN) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_reschedule_booking_atomic(TEXT, TIMESTAMPTZ, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_reschedule_booking_atomic(TEXT, TIMESTAMPTZ, INTEGER, TEXT) TO service_role;

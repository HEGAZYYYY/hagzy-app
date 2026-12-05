// Run with: npm test   (Node >= 20; spawns the server on a free port)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const jwt = require('jsonwebtoken');

const PORT = 4600 + Math.floor(Math.random() * 300);
const B = `http://localhost:${PORT}`;
let proc, dataDir, admin, cust, venueId, seq = 0;

const call = (method, url, { token, body, headers } = {}) =>
  fetch(B + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  }).then(async r => ({ status: r.status, json: await r.json().catch(() => ({})) }));

const slot = days => new Date(Date.now() + days * 864e5 + (seq++) * 36e5).toISOString();
const booking = (extra = {}) => ({
  venueId, itemId: 'court-1', customer: 'Ali', startsAt: slot(2), durationMinutes: 60,
  price: 100, phone: '01011112222', ...extra,
});

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hagzy-'));
  proc = spawn('node', ['index.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, NODE_ENV: 'test', PORT, JWT_SECRET: 'test-secret',
           ADMIN_EMAIL: 'admin@test.dev', ADMIN_PHONE: '01000000001', ADMIN_PASSWORD: 'correct-horse', PAYMENT_LISTENER_KEY: 'test-listener-secret', PAYMENT_WEBHOOK_SECRET: 'test-webhook-secret', WHATSAPP_WEBHOOK_SECRET: 'test-wa-secret', HAGZY_DATA_DIR: dataDir },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(B + '/api/health')).ok) break; } catch (_) {}
    await new Promise(r => setTimeout(r, 100));
  }
  admin = (await call('POST', '/api/auth/login', { body: { email: 'admin@test.dev', password: 'correct-horse' } })).json.token;
  const otp = (await call('POST', '/api/auth/customer-otp/request', { body: { phone: '01011112222' } })).json.testOtp;
  cust = (await call('POST', '/api/auth/customer-otp/verify', { body: { phone: '01011112222', code: otp } })).json.token;
  let venues = (await call('GET', '/api/venues')).json.venues || [];
  let testVenue = venues.find(v => v.id === 'test-venue');
  if (!testVenue) {
    await call('PUT', '/api/admin/venues/test-venue', {
      token: admin,
      body: {
        id: 'test-venue',
        name: 'Test Venue',
        nameAr: 'ملعب تجريبي',
        type: 'sports',
        depositPercent: 30,
        spaces: [{ id: 'court-1', name: 'Court 1', price: 100 }],
        services: []
      }
    });
    venues = (await call('GET', '/api/venues')).json.venues;
    testVenue = venues.find(v => v.id === 'test-venue');
  }
  venueId = testVenue ? testVenue.id : venues[0].id;
});
after(() => { proc.kill(); fs.rmSync(dataDir, { recursive: true, force: true }); });

test('admin endpoints require an admin token', async () => {
  for (const [m, u] of [['GET', '/api/admin/bookings'], ['GET', '/api/admin/venues'],
                        ['PUT', '/api/admin/venues/x'], ['DELETE', '/api/admin/venues/x']]) {
    assert.equal((await call(m, u)).status, 401, `${m} ${u}`);
    assert.equal((await call(m, u, { token: cust })).status, 403, `${m} ${u} as customer`);
  }
  assert.equal((await call('GET', '/api/admin/bookings', { token: admin })).status, 200);
});

test('legacy admin backdoor and wrong passwords are rejected', async () => {
  const r = await call('POST', '/api/auth/login', { body: { email: 'admin@hagzy.app', password: 'admin123' } });
  assert.equal(r.status, 401);
});

test('OTP: no bypass header, lockout after repeated wrong codes', async () => {
  await call('POST', '/api/auth/customer-otp/request', { body: { email: 'victim@test.dev' } });
  const bypass = await call('POST', '/api/auth/customer-otp/verify',
    { body: { email: 'victim@test.dev', code: '000000' }, headers: { 'x-test-suite': 'true' } });
  assert.equal(bypass.status, 400);
  const statuses = [];
  for (let i = 0; i < 7; i++) {
    statuses.push((await call('POST', '/api/auth/customer-otp/verify', { body: { email: 'victim@test.dev', code: '111111' } })).status);
  }
  assert.ok(statuses.includes(429), `expected a lockout, got ${statuses}`);
  // after lockout the code is burned, so even the right code can no longer work
  assert.equal(statuses.at(-1), 400);
});

test('OTP login only resolves the identifier that was verified', async () => {
  // Attacker verifies their own phone but names the victim's email too.
  const otp = (await call('POST', '/api/auth/customer-otp/request', { body: { phone: '01099998888' } })).json.testOtp;
  const r = await call('POST', '/api/auth/customer-otp/verify', { body: { phone: '01099998888', email: 'victim@test.dev', code: otp } });
  assert.equal(r.json.customer.email, '');
});

test('profile and wallet require auth; customers cannot credit themselves', async () => {
  assert.equal((await call('GET', '/api/customer/profile?phone=01011112222')).status, 401);
  assert.equal((await call('POST', '/api/customer/wallet/add', { body: { amount: 999, phone: '01011112222' } })).status, 401);
  assert.equal((await call('POST', '/api/customer/wallet/add', { token: cust, body: { amount: 999 } })).status, 403);
  assert.equal((await call('POST', '/api/customer/wallet/deduct', { token: cust, body: { amount: -50 } })).status, 400);
  assert.equal((await call('GET', '/api/customer/profile', { token: cust })).status, 200);
});

test('customers cannot self-confirm; overlapping slots are rejected', async () => {
  const body = booking({ status: 'confirmed', paymentStatus: 'paid', dueNow: 0 });
  const first = await call('POST', '/api/bookings', { body });
  assert.equal(first.status, 200);
  assert.equal(first.json.booking.status, 'pending_payment');
  assert.equal(first.json.booking.paymentStatus, 'unpaid');
  const second = await call('POST', '/api/bookings', { body });
  assert.equal(second.status, 409);
});

test('payment proof records a reference but does not confirm the booking', async () => {
  const b = (await call('POST', '/api/bookings', { token: cust, body: booking() })).json.booking;
  const unauthProof = await call('POST', `/api/bookings/${b.id}/payment-proof`, { body: { method: 'instapay', reference: 'REF123456' } });
  assert.equal(unauthProof.status, 401);
  const r = await call('POST', `/api/bookings/${b.id}/payment-proof`, { token: cust, body: { method: 'instapay', reference: 'REF123456' } });
  assert.equal(r.status, 200);
  assert.equal(r.json.booking.status, 'pending_payment');
  assert.equal((await call('POST', `/api/bookings/${b.id}/payment-proof`, { token: cust, body: { method: 'instapay', reference: 'x' } })).status, 400);
  const pub = await call('GET', `/api/bookings/${b.id}`);
  assert.equal(pub.json.booking.phone, undefined, 'public status must not leak contact details');
});

test('wallet payment is charged server-side, needs sign-in, and cannot overdraw', async () => {
  const body = booking({ paymentMethod: 'wallet', price: 40 }); // venue deposit % of 40
  assert.equal((await call('POST', '/api/bookings', { body })).status, 401);
  const before = (await call('GET', '/api/customer/profile', { token: cust })).json.customer.walletBalance;
  const ok = await call('POST', '/api/bookings', { token: cust, body });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.booking.status, 'confirmed');
  assert.ok(ok.json.walletBalance < before);
  const huge = await call('POST', '/api/bookings', { token: cust, body: booking({ paymentMethod: 'wallet', price: 1e6 }) });
  assert.equal(huge.status, 402);
  const mine = await call('GET', '/api/bookings', { token: cust });
  assert.ok(mine.json.bookings.length >= 1);
});

test('Google sign-in without a verifiable id token is refused', async () => {
  const r = await call('POST', '/api/auth/social/google', { body: { email: 'victim@test.dev', googleId: '1' } });
  assert.equal(r.status, 400);
});

test('customer registration grants 0 EGP balance and login works with bcrypt', async () => {
  const email = `user_${Date.now()}@test.dev`;
  const reg = await call('POST', '/api/auth/customer/register', {
    body: { name: 'New User', email, password: 'SecurePassword123', phone: '01011113333' }
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.json.customer.walletBalance, 0);

  // Duplicate email registration rejected
  const dupEmail = await call('POST', '/api/auth/customer/register', {
    body: { name: 'Dup', email, password: 'SecurePassword123' }
  });
  assert.equal(dupEmail.status, 409);

  // Login with correct credentials
  const login = await call('POST', '/api/auth/customer/login', {
    body: { email, password: 'SecurePassword123' }
  });
  assert.equal(login.status, 200);
  assert.equal(login.json.customer.walletBalance, 0);

  // Login with wrong password
  const wrong = await call('POST', '/api/auth/customer/login', {
    body: { email, password: 'WrongPassword' }
  });
  assert.equal(wrong.status, 401);
});

test('unverified email registration cannot hijack past bookings; OTP verification claims them', async () => {
  const victimEmail = `victim_${Date.now()}@test.dev`;
  
  // Create an unauthenticated booking with victimEmail
  const bRes = await call('POST', '/api/bookings', {
    body: booking({ email: victimEmail, phone: '01099998888' })
  });
  assert.equal(bRes.status, 200);
  const bookingId = bRes.json.booking.id;

  // Attacker attempts to register with victimEmail
  const attackerReg = await call('POST', '/api/auth/customer/register', {
    body: { name: 'Attacker', email: victimEmail, password: 'Password123' }
  });
  assert.equal(attackerReg.status, 201);
  assert.equal(attackerReg.json.customer.emailVerified, false);
  const attackerToken = attackerReg.json.token;

  // Attacker should NOT have claimed the booking because email is unverified
  const attackerBookings = await call('GET', '/api/bookings', { token: attackerToken });
  assert.equal(attackerBookings.status, 200);
  const hasBooking = attackerBookings.json.bookings.some(b => b.id === bookingId);
  assert.equal(hasBooking, false, 'Unverified account should not claim victim booking');

  // Request verification code for victimEmail
  const otpReq = await call('POST', '/api/auth/customer-otp/request', {
    body: { email: victimEmail }
  });
  assert.equal(otpReq.status, 200);
  const code = otpReq.json.testOtp;
  assert.ok(code);

  // Verify email via OTP
  const verifyRes = await call('POST', '/api/auth/customer/verify-email', {
    body: { email: victimEmail, code }
  });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.json.emailVerified, true);

  // After verification, the booking is claimed!
  const verifiedBookings = await call('GET', '/api/bookings', { token: attackerToken });
  assert.equal(verifiedBookings.status, 200);
  const hasClaimed = verifiedBookings.json.bookings.some(b => b.id === bookingId);
  assert.equal(hasClaimed, true, 'Verified email account claims matching booking');
});

test('customer profile editing, duplicate rejection, and logout invalidation', async () => {
  const email = `profile_${Date.now()}@test.dev`;
  const reg = await call('POST', '/api/auth/customer/register', {
    body: { name: 'Original', email, password: 'Password123' }
  });
  const token = reg.json.token;

  // Edit profile
  const put = await call('PUT', '/api/customer/profile', {
    token,
    body: { name: 'Updated Name', phone: '01044445555' }
  });
  assert.equal(put.status, 200);
  assert.equal(put.json.customer.name, 'Updated Name');
  assert.equal(put.json.customer.phone, '01044445555');

  // Logout invalidates session
  const logout = await call('POST', '/api/auth/customer/logout', { token });
  assert.equal(logout.status, 200);

  // Subsequent call fails
  const after = await call('GET', '/api/customer/profile', { token });
  assert.equal(after.status, 401);
});

test('customer booking cancellation authorizes owner and rejects non-owners', async () => {
  const email1 = `owner_${Date.now()}@test.dev`;
  const reg1 = await call('POST', '/api/auth/customer/register', {
    body: { name: 'Owner', email: email1, password: 'Password123' }
  });
  const token1 = reg1.json.token;

  const email2 = `stranger_${Date.now()}@test.dev`;
  const reg2 = await call('POST', '/api/auth/customer/register', {
    body: { name: 'Stranger', email: email2, password: 'Password123' }
  });
  const token2 = reg2.json.token;

  // Owner creates booking
  const b = (await call('POST', '/api/bookings', { token: token1, body: booking({ phone: '01088889999' }) })).json.booking;
  assert.ok(b && b.id);

  // Stranger attempts to cancel -> 403 Forbidden
  const forbidden = await call('POST', `/api/bookings/${b.id}/cancel`, { token: token2 });
  assert.equal(forbidden.status, 403);

  // Owner cancels -> 200 OK
  const cancelOk = await call('POST', `/api/bookings/${b.id}/cancel`, { token: token1 });
  assert.equal(cancelOk.status, 200);
  assert.equal(cancelOk.json.booking.status, 'cancelled');

  // Repeat cancel -> 400 Bad Request
  const repeat = await call('POST', `/api/bookings/${b.id}/cancel`, { token: token1 });
  assert.equal(repeat.status, 400);
});

test('WhatsApp webhook and chatbot message handler process questions and booking lookups', async () => {
  // 1. In-app chatbot message (generic FAQ works without login)
  const chat = await call('POST', '/api/chatbot/message', {
    body: { message: 'طرق الدفع والعربون' }
  });
  assert.equal(chat.status, 200);
  assert.ok(chat.json.reply.includes('فوري') || chat.json.reply.includes('InstaPay'));

  // 2. Unauthenticated WhatsApp webhook rejected
  const unauthWa = await call('POST', '/api/whatsapp/webhook', {
    body: { data: { fromMe: false, from: '201024129393@c.us', body: 'حجزي' } }
  });
  assert.equal(unauthWa.status, 401);

  // 3. UltraMsg inbound WhatsApp webhook with own message (fromMe: true -> ignored)
  const webhookOwn = await call('POST', '/api/whatsapp/webhook', {
    headers: { 'x-webhook-secret': 'test-wa-secret' },
    body: {
      data: {
        fromMe: true,
        from: '201024129393@c.us',
        body: 'Hello'
      }
    }
  });
  assert.equal(webhookOwn.status, 200);
  assert.equal(webhookOwn.json.status, 'ignored_own_message');

  // 4. UltraMsg inbound WhatsApp message from customer
  const webhookCust = await call('POST', '/api/whatsapp/webhook', {
    headers: { 'x-webhook-secret': 'test-wa-secret' },
    body: {
      data: {
        fromMe: false,
        from: '201024129393@c.us',
        body: 'عايز أعرف حالة حجزي'
      }
    }
  });
  assert.equal(webhookCust.status, 200);
  assert.equal(webhookCust.json.replied, true);
});

test('Android listener automates Vodafone Cash & InstaPay zero-touch verification', async () => {
  // 1. Health status check
  const statusRes = await call('GET', '/api/payments/listener/status');
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.json.status, 'online');

  // 2. Secret authentication rejection
  const unauth = await call('POST', '/api/payments/listener', {
    body: { text: 'Some transfer' },
    headers: { 'x-listener-key': 'wrong_secret' },
  });
  assert.equal(unauth.status, 401);

  // 3. Create a booking to pay for with Vodafone Cash
  const bRes = await call('POST', '/api/bookings', { token: cust, body: booking({ price: 150 }) });
  assert.equal(bRes.status, 200);
  const bookingId = bRes.json.booking.id;

  // Create payment intent for 150 EGP from 01012345678
  const intentRes = await call('POST', '/api/payments/intent', {
    token: cust,
    body: {
      bookingId,
      paymentMethod: 'MOBILE_WALLET',
      senderIdentifier: '01012345678',
    },
  });
  assert.equal(intentRes.status, 200);
  assert.equal(intentRes.json.status, 'AWAITING_TRANSFER');

  // Simulate MacroDroid receiving Vodafone Cash Arabic SMS on Android phone
  const smsBody = 'تم استلام مبلغ 150.00 جنيه من رقم 01012345678. مصاريف الخدمة 0.00 جنيه. رصيدك الحالي هو 1000.00 جنيه.';
  const listenerRes = await call('POST', '/api/payments/listener', {
    headers: { 'x-listener-key': 'test-listener-secret' },
    body: {
      source: 'sms',
      sender: 'VF-Cash',
      text: smsBody,
    },
  });
  assert.equal(listenerRes.status, 200);
  assert.equal(listenerRes.json.matched, true);
  assert.equal(listenerRes.json.bookingId, bookingId);

  // Verify unauthenticated intent poll is rejected (401) and owner poll returns VERIFIED (200)
  const unauthIntent = await call('GET', `/api/payments/intent/${intentRes.json.intentId}`);
  assert.equal(unauthIntent.status, 401);
  const checkIntent = await call('GET', `/api/payments/intent/${intentRes.json.intentId}`, { token: cust });
  assert.equal(checkIntent.status, 200);
  assert.equal(checkIntent.json.status, 'VERIFIED');

  // Verify booking is confirmed in system
  const checkBooking = await call('GET', `/api/bookings/${bookingId}`, { token: cust });
  assert.equal(checkBooking.status, 200);
  assert.equal(checkBooking.json.booking.status, 'confirmed');
  assert.equal(checkBooking.json.booking.depositPaid, true);

  // 4. Test InstaPay Push Notification matching with Eastern Arabic Numerals
  const bRes2 = await call('POST', '/api/bookings', { token: cust, body: booking({ price: 200 }) });
  assert.equal(bRes2.status, 200);
  const bookingId2 = bRes2.json.booking.id;

  const intentRes2 = await call('POST', '/api/payments/intent', {
    token: cust,
    body: {
      bookingId: bookingId2,
      paymentMethod: 'INSTAPAY',
      senderIdentifier: 'karim_aly@instapay',
    },
  });
  assert.equal(intentRes2.status, 200);

  // Android notification received from InstaPay app with Eastern Arabic digits
  const instaPush = 'تم استلام تحويل بمبلغ ٢٠٠٫٠٠ ج.م من karim_aly@instapay بنجاح';
  const listenerRes2 = await call('POST', '/api/payments/listener', {
    headers: { 'x-listener-key': 'test-listener-secret' },
    body: {
      source: 'notification',
      appName: 'InstaPay',
      package: 'com.emeint.android.mysrv',
      text: instaPush,
    },
  });
  assert.equal(listenerRes2.status, 200);
  assert.equal(listenerRes2.json.matched, true);
  assert.equal(listenerRes2.json.bookingId, bookingId2);

  // 5. Retroactive matching: transfer arrives BEFORE user creates payment intent
  const preTransferSms = 'تم تحويل مبلغ 300 جنيه من 01099887766';
  const preListenerRes = await call('POST', '/api/payments/listener', {
    headers: { 'x-listener-key': 'test-listener-secret' },
    body: { text: preTransferSms },
  });
  assert.equal(preListenerRes.status, 200);
  assert.equal(preListenerRes.json.matched, false); // No intent existed yet

  // 6. Test GET listener request and query parameter secrets: GET state-changes are blocked (405) and secrets in query are blocked (401)
  const getListenerRes = await call('GET', `/api/payments/listener?secret=test-listener-secret&text=${encodeURIComponent('تم استلام 50 جنيه من 01011223344')}`);
  assert.equal(getListenerRes.status, 405);
  const querySecRes = await call('POST', '/api/payments/listener?secret=test-listener-secret', { body: { text: 'test' } });
  assert.equal(querySecRes.status, 401);

  // Now customer creates intent for that booking & amount
  const bRes3 = await call('POST', '/api/bookings', { token: cust, body: booking({ price: 300 }) });
  const bookingId3 = bRes3.json.booking.id;

  const retroIntent = await call('POST', '/api/payments/intent', {
    token: cust,
    body: {
      bookingId: bookingId3,
      paymentMethod: 'MOBILE_WALLET',
      senderIdentifier: '01099887766',
    },
  });
  // Retroactively auto-verified on creation!
  assert.equal(retroIntent.status, 200);
  assert.equal(retroIntent.json.status, 'VERIFIED');

  // 7. Overpayment: customer sends 150 EGP when server-computed deposit is 100 EGP (200m of 100 EGP/hr * 30% = 100 EGP)
  // Also verifies a customer cannot downgrade depositAmount below server calculation.
  const bResOver = await call('POST', '/api/bookings', { token: cust, body: booking({ startsAt: slot(25), durationMinutes: 200, depositAmount: 1, dueNow: 1 }) });
  assert.equal(bResOver.status, 200);
  assert.equal(bResOver.json.booking.depositAmount, 100);
  const overBookingId = bResOver.json.booking.id;

  const overIntent = await call('POST', '/api/payments/intent', {
    token: cust,
    body: {
      bookingId: overBookingId,
      paymentMethod: 'MOBILE_WALLET',
      senderIdentifier: '01055443322',
    },
  });
  assert.equal(overIntent.status, 200);

  // Transfer arrives with 150 EGP (50 EGP more than requested)
  const overTransferRes = await call('POST', '/api/payments/listener', {
    headers: { 'x-listener-key': 'test-listener-secret' },
    body: { text: 'تم استلام مبلغ 150.00 جنيه من رقم 01055443322' },
  });
  assert.equal(overTransferRes.status, 200);
  assert.equal(overTransferRes.json.matched, true);
  assert.equal(overTransferRes.json.excessAmount, 50);

  // Booking is confirmed and excess is recorded
  const checkOverBooking = await call('GET', `/api/bookings/${overBookingId}`, { token: cust });
  assert.equal(checkOverBooking.status, 200);
  assert.equal(checkOverBooking.json.booking.status, 'confirmed');
  assert.equal(checkOverBooking.json.booking.depositPaid, true);
  assert.equal(checkOverBooking.json.booking.actualPaidAmount, 150);
  assert.equal(checkOverBooking.json.booking.excessDeposit, 50);

  // 8. Test InstaPay transfer to receiver number 01015325250
  const bResInsta = await call('POST', '/api/bookings', { token: cust, body: booking({ price: 120 }) });
  const instaBookingId = bResInsta.json.booking.id;

  await call('POST', '/api/payments/intent', {
    token: cust,
    body: {
      bookingId: instaBookingId,
      paymentMethod: 'INSTAPAY',
      senderIdentifier: '01091122334',
    },
  });

  // Notification from InstaPay mentioning the receiver wallet 01015325250
  const dualPhoneText = 'تم استلام مبلغ 120.00 جم بنجاح من 01091122334 إلى حسابك المرتبط برقم 01015325250 مرجع IP9921';
  const dualPhoneRes = await call('POST', '/api/payments/listener', {
    headers: { 'x-listener-key': 'test-listener-secret' },
    body: { text: dualPhoneText, appName: 'InstaPay' },
  });
  assert.equal(dualPhoneRes.status, 200);
  assert.equal(dualPhoneRes.json.matched, true);
  assert.equal(dualPhoneRes.json.bookingId, instaBookingId);

  // 9. English InstaPay notification with 'recieved' typo, fallback proof matching, and body-based secret
  const bResEnglish = await call('POST', '/api/bookings', { token: cust, body: booking({ startsAt: slot(9) }) });
  assert.equal(bResEnglish.status, 200);
  const englishBookingId = bResEnglish.json.booking.id;
  const englishAmount = bResEnglish.json.booking.dueNow ?? bResEnglish.json.booking.price ?? 100;

  const proofRes = await call('POST', `/api/bookings/${englishBookingId}/payment-proof`, {
    token: cust,
    body: { method: 'instapay', reference: 'mohamedra4adhegazy' }
  });
  assert.equal(proofRes.status, 200);

  const englishNotifRes = await call('POST', '/api/payments/listener', {
    body: {
      secret: 'test-listener-secret',
      text: `You have recieved ${Number(englishAmount).toFixed(2)} EGP from mohamedra4adhegazy@instapay`,
      appName: 'InstaPay'
    }
  });
  assert.equal(englishNotifRes.status, 200);
  assert.equal(englishNotifRes.json.matched, true);
  assert.equal(englishNotifRes.json.bookingId, englishBookingId);

  const checkEnglishBooking = await call('GET', `/api/bookings/${englishBookingId}`, { token: cust });
  assert.equal(checkEnglishBooking.status, 200);
  assert.equal(checkEnglishBooking.json.booking.status, 'confirmed');
  assert.equal(checkEnglishBooking.json.booking.depositPaid, true);

  // 10. Real multi-line VF-Cash SMS to 01041570557 with sender 01063330948, balance, and ref 025754378007
  const bResVfReal = await call('POST', '/api/bookings', { token: cust, body: booking({ startsAt: slot(10) }) });
  assert.equal(bResVfReal.status, 200);
  const vfRealBookingId = bResVfReal.json.booking.id;
  const vfRealAmount = bResVfReal.json.booking.dueNow ?? bResVfReal.json.booking.price ?? 100;

  await call('POST', '/api/payments/intent', {
    token: cust,
    body: {
      bookingId: vfRealBookingId,
      paymentMethod: 'MOBILE_WALLET',
      senderIdentifier: '01063330948',
    },
  });

  const realVfSms = `تم استلام مبلغ ${Number(vfRealAmount).toFixed(2)} جنيه من 01063330948؛\nالمسجل بإسم OMAR ISMAEL ABDELHAF\nعلى رقم محفظتك 01041570557 بتاريخ 20:16 26-11-13.\nرصيدك الحالي: 7.10 جنيه\nرقم العملية: 025754378007\n تقدر تتابع كل مصروفاتك من تاريخ المعاملات على أبلكيشن أنا فودافون http://vf.eg/vfcash`;
  const vfRealRes = await call('POST', '/api/payments/listener', {
    headers: { 'x-listener-key': 'test-listener-secret' },
    body: { text: realVfSms, sender: 'VF-Cash' },
  });
  assert.equal(vfRealRes.status, 200);
  assert.equal(vfRealRes.json.matched, true);
  assert.equal(vfRealRes.json.bookingId, vfRealBookingId);
});

test('whitelisted admin identity is granted owner privileges via OTP and login', async () => {
  // 1. Whitelisted phone 01000000001
  const reqAdminOtp = await call('POST', '/api/auth/customer-otp/request', { body: { phone: '01000000001' } });
  assert.equal(reqAdminOtp.status, 200);
  const adminCode = reqAdminOtp.json.testOtp;

  const verifyAdmin = await call('POST', '/api/auth/customer-otp/verify', { body: { phone: '01000000001', code: adminCode } });
  assert.equal(verifyAdmin.status, 200);
  assert.equal(verifyAdmin.json.isAdmin, true);
  assert.equal(verifyAdmin.json.role, 'owner');
  const ownerToken = verifyAdmin.json.token;

  // Can access admin endpoints
  const adminVenues = await call('GET', '/api/admin/venues', { token: ownerToken });
  assert.equal(adminVenues.status, 200);

  // Exchange token via /api/auth/login
  const exchange = await call('POST', '/api/auth/login', { body: { token: ownerToken } });
  assert.equal(exchange.status, 200);
  assert.equal(exchange.json.success, true);
  assert.equal(exchange.json.admin.role, 'owner');

  // 2. Non-whitelisted phone
  const reqStrangerOtp = await call('POST', '/api/auth/customer-otp/request', { body: { phone: '01099887766' } });
  const strangerCode = reqStrangerOtp.json.testOtp;
  const verifyStranger = await call('POST', '/api/auth/customer-otp/verify', { body: { phone: '01099887766', code: strangerCode } });
  assert.equal(verifyStranger.status, 200);
  assert.equal(verifyStranger.json.isAdmin, false);
  assert.equal(verifyStranger.json.role, 'customer');

  const strangerAttempt = await call('GET', '/api/admin/venues', { token: verifyStranger.json.token });
  assert.equal(strangerAttempt.status, 403);
});

test('SECURITY: forged tokens, expired tokens, unverified claims, password constraints, and HMAC signatures', async () => {
  const crypto = require('crypto');
  const forgedToken = jwt.sign(
    { email: 'admin@test.dev', phone: '01000000001', aud: 'hagzy-acea1', iss: 'https://securetoken.google.com/hagzy-acea1', isAdmin: true, role: 'owner' },
    'forged-attacker-secret-key-123'
  );

  // 1. Forged token rejected from customer auth
  const custRes = await call('GET', '/api/customer/profile', { token: forgedToken });
  assert.equal(custRes.status, 401);

  // 2. Forged token rejected from admin auth
  const adminRes = await call('GET', '/api/admin/venues', { token: forgedToken });
  assert.equal(adminRes.status, 401);

  // 3. Expired token rejected from customer and admin auth
  const expiredToken = jwt.sign(
    { id: 'usr-1', email: 'user@test.dev' },
    'test-secret',
    { expiresIn: '-5s' }
  );
  const expiredCustRes = await call('GET', '/api/customer/profile', { token: expiredToken });
  assert.equal(expiredCustRes.status, 401);
  const expiredAdminRes = await call('GET', '/api/admin/venues', { token: expiredToken });
  assert.equal(expiredAdminRes.status, 401);

  // 4. Forged token rejected from Google social login
  const googleRes = await call('POST', '/api/auth/social/google', {
    body: { idToken: forgedToken, email: 'admin@test.dev', name: 'Attacker' }
  });
  assert.equal(googleRes.status, 401);

  // 5. Forged token rejected from Apple social login
  const appleRes = await call('POST', '/api/auth/social/apple', {
    body: { identityToken: forgedToken }
  });
  assert.equal(appleRes.status, 401);

  // 6. Attempting to register admin email via customer registration is rejected (403)
  const regAdminEmail = await call('POST', '/api/auth/customer/register', {
    body: { email: 'admin@test.dev', password: 'Password123!', name: 'Imposter' }
  });
  assert.equal(regAdminEmail.status, 403);

  // 7. Attempting to register admin phone via customer registration is rejected (403)
  const regAdminPhone = await call('POST', '/api/auth/customer/register', {
    body: { email: 'imposter@test.dev', phone: '01000000001', password: 'Password123!', name: 'Imposter' }
  });
  assert.equal(regAdminPhone.status, 403);

  // 8. Password minimum 8 characters enforced on registration (400)
  const shortPwdRes = await call('POST', '/api/auth/customer/register', {
    body: { email: 'shortpwd@test.dev', password: '12345', name: 'Short' }
  });
  assert.equal(shortPwdRes.status, 400);

  // 9. HMAC payment webhook: valid signature and fresh timestamp succeeds (200)
  const webhookBody = {
    paymentMethod: 'MOBILE_WALLET',
    senderIdentifier: '01011112222',
    amount: 50,
    providerRef: 'REF_TEST_HMAC_1'
  };
  const rawBodyStr = JSON.stringify(webhookBody);
  const freshTimestamp = Date.now().toString();
  const validHmacSig = crypto.createHmac('sha256', 'test-webhook-secret')
    .update(rawBodyStr)
    .update('.')
    .update(freshTimestamp)
    .digest('hex');

  const hmacOk = await call('POST', '/api/payments/webhook', {
    body: webhookBody,
    headers: {
      'x-signature': validHmacSig,
      'x-timestamp': freshTimestamp
    }
  });
  assert.equal(hmacOk.status, 200);

  // 10. HMAC payment webhook: expired timestamp (> 5 min) is rejected (401)
  const staleTimestamp = (Date.now() - 6 * 60 * 1000).toString();
  const staleSig = crypto.createHmac('sha256', 'test-webhook-secret')
    .update(rawBodyStr)
    .update('.')
    .update(staleTimestamp)
    .digest('hex');

  const hmacStale = await call('POST', '/api/payments/webhook', {
    body: webhookBody,
    headers: {
      'x-signature': staleSig,
      'x-timestamp': staleTimestamp
    }
  });
  assert.equal(hmacStale.status, 401);

  // 11. HMAC payment webhook: forged signature is rejected (403)
  const forgedSig = crypto.createHmac('sha256', 'wrong-attacker-secret')
    .update(rawBodyStr)
    .update('.')
    .update(freshTimestamp)
    .digest('hex');

  const hmacForged = await call('POST', '/api/payments/webhook', {
    body: webhookBody,
    headers: {
      'x-signature': forgedSig,
      'x-timestamp': freshTimestamp
    }
  });
  assert.equal(hmacForged.status, 403);
});

test('whitelisted admin can book unowned venue as customer while walk-in remains restricted; salon pricing & HAGZY50 work', async () => {
  // Partner creates a salon venue they own (not owned by whitelisted admin)
  const partnerToken = jwt.sign(
    { id: 'usr_partner_salon', email: 'salon@partner.dev', phone: '01077776666', role: 'partner', isAdmin: false },
    'test-secret',
    { expiresIn: '2h' }
  );

  const partnerSalonId = 'partner-salon-test';
  const createSalon = await call('PUT', `/api/admin/venues/${partnerSalonId}`, {
    token: partnerToken,
    body: {
      id: partnerSalonId,
      name: 'Partner Grooming Studio',
      location: 'Cairo',
      type: 'salon',
      depositPercent: 30,
      items: [
        { id: 'chair-1', name: 'Barber Chair 1', hourlyRate: 150 },
        { id: 'chair-vip', name: 'Barber Chair 2 (VIP)', hourlyRate: 200 },
      ],
      services: [
        { id: 'svc-cut', name: 'Haircut', minutes: 30, price: 150 },
      ],
    },
  });
  assert.equal(createSalon.status, 200);

  // Admin can book this unowned venue as a regular customer (walkIn: false)
  const adminCustBook = await call('POST', '/api/bookings', {
    token: admin,
    body: {
      venueId: partnerSalonId,
      itemId: 'chair-vip',
      customer: 'Mohamed Customer Mode',
      startsAt: slot(15),
      durationMinutes: 30,
      walkIn: false,
      promoCode: 'HAGZY50',
      phone: '01000000001',
    },
  });
  assert.equal(adminCustBook.status, 200);
  // Chair VIP 200 EGP (30 min) - HAGZY50 (50 EGP off >= 150) = 150 EGP
  assert.equal(adminCustBook.json.booking.subtotal, 200);
  assert.equal(adminCustBook.json.booking.promoCode, 'HAGZY50');
  assert.equal(adminCustBook.json.booking.discountAmount, 50);
  assert.equal(adminCustBook.json.booking.price, 150);

  // Below minSpend (150 EGP): Haircut/Beard 100 EGP does NOT apply HAGZY50
  const partnerSalonBelowMin = await call('POST', '/api/bookings', {
    token: admin,
    body: {
      venueId: partnerSalonId,
      itemId: 'chair-1',
      customer: 'Mohamed Customer Mode 2',
      startsAt: slot(17),
      durationMinutes: 30,
      walkIn: false,
      promoCode: 'HAGZY50',
      phone: '01000000001',
    },
  });
  assert.equal(partnerSalonBelowMin.status, 200);
  assert.equal(partnerSalonBelowMin.json.booking.subtotal, 150);
  assert.equal(partnerSalonBelowMin.json.booking.discountAmount, 50);
  assert.equal(partnerSalonBelowMin.json.booking.price, 100);

  // Walk-in on an unowned venue is still rejected with 403
  const adminWalkInForbidden = await call('POST', '/api/bookings', {
    token: admin,
    body: {
      venueId: partnerSalonId,
      itemId: 'chair-1',
      customer: 'Unauthorized Walk-in',
      startsAt: slot(16),
      durationMinutes: 30,
      walkIn: true,
      phone: '01012345678',
    },
  });
  assert.equal(adminWalkInForbidden.status, 403);
});

test('PATCH /api/bookings/:id/reschedule enforces auth, 2h cutoff, and unit overlap checks', async () => {
  const startA = slot(20);
  const startB = slot(21);
  const resCreate = await call('POST', '/api/bookings', {
    token: cust,
    body: booking({ startsAt: startA, durationMinutes: 60 }),
  });
  assert.equal(resCreate.status, 200);
  const bkId = resCreate.json.booking.id;

  const blocker = await call('POST', '/api/bookings', {
    token: cust,
    body: booking({ startsAt: startB, durationMinutes: 60 }),
  });
  assert.equal(blocker.status, 200);

  // 1. Unauthenticated reschedule rejected
  const unauthRes = await call('PATCH', `/api/bookings/${bkId}/reschedule`, {
    body: { startTime: slot(22), durationMinutes: 60 },
  });
  assert.equal(unauthRes.status, 401);

  // 2. Different customer phone rejected
  const otpOther = (await call('POST', '/api/auth/customer-otp/request', { body: { phone: '01033334444' } })).json.testOtp;
  const otherCust = (await call('POST', '/api/auth/customer-otp/verify', { body: { phone: '01033334444', code: otpOther } })).json.token;
  const wrongOwner = await call('PATCH', `/api/bookings/${bkId}/reschedule`, {
    token: otherCust,
    body: { startTime: slot(22), durationMinutes: 60 },
  });
  assert.equal(wrongOwner.status, 403);

  // 3. Reschedule into occupied unit slot fails with 409 (using startsAt)
  const overlapRes = await call('PATCH', `/api/bookings/${bkId}/reschedule`, {
    token: cust,
    body: { startsAt: startB, durationMinutes: 60 },
  });
  assert.equal(overlapRes.status, 409);

  // 4. Valid free future slot > 2h succeeds (and startTime alias is accepted)
  const freeSlot = slot(25);
  const okRes = await call('PATCH', `/api/bookings/${bkId}/reschedule`, {
    token: cust,
    body: { startTime: freeSlot, durationMinutes: 90 },
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.json.booking.durationMinutes, 90);
});

test('one customer can book two separate venues (including overlapping time & 0-unit salon) and GET /api/bookings returns both', async () => {
  await call('PUT', '/api/admin/venues/test-venue-2', {
    token: admin,
    body: {
      id: 'test-venue-2',
      name: 'Second Padel Club',
      nameAr: 'نادي بادل ثاني',
      type: 'sports',
      depositPercent: 25,
      spaces: [{ id: 'court-2', name: 'Court 2', price: 200 }],
      services: [],
    },
  });
  await call('PUT', '/api/admin/venues/test-salon-zero-units', {
    token: admin,
    body: {
      id: 'test-salon-zero-units',
      name: 'Zero Unit Barber',
      nameAr: 'حلاق بدون وحدات',
      type: 'salon',
      depositPercent: 25,
      spaces: [],
      units: [],
      items: [],
      services: [{ id: 'srv-cut', name: 'Haircut', price: 120, minutes: 30 }],
    },
  });

  const sharedTime = slot(30);
  const firstRes = await call('POST', '/api/bookings', {
    token: cust,
    body: booking({ venueId, itemId: 'court-1', startsAt: sharedTime, durationMinutes: 60 }),
  });
  assert.equal(firstRes.status, 200);

  const secondRes = await call('POST', '/api/bookings', {
    token: cust,
    body: booking({ venueId: 'test-venue-2', itemId: 'court-2', startsAt: sharedTime, durationMinutes: 60 }),
  });
  assert.equal(secondRes.status, 200);

  const thirdRes = await call('POST', '/api/bookings', {
    token: cust,
    body: booking({
      venueId: 'test-salon-zero-units',
      itemId: 'test-salon-zero-units_default',
      startsAt: sharedTime,
      durationMinutes: 30,
      services: ['srv-cut'],
    }),
  });
  assert.equal(thirdRes.status, 200);
  assert.equal(thirdRes.json.booking.price, 120);

  const listRes = await call('GET', '/api/bookings', { token: cust });
  assert.equal(listRes.status, 200);
  const ids = new Set(listRes.json.bookings.map(b => b.id));
  assert.ok(ids.has(firstRes.json.booking.id));
  assert.ok(ids.has(secondRes.json.booking.id));
  assert.ok(ids.has(thirdRes.json.booking.id));
});

test('unauthenticated guest booking with existing user phone remains unowned and allows payment intent creation without 401', async () => {
  // cust (01011112222) is already registered in before(); guest submits the same phone unauthenticated
  const guestBookingRes = await call('POST', '/api/bookings', {
    body: booking({
      customer: 'Guest Checkout',
      phone: '01011112222',
      startsAt: slot(35),
      durationMinutes: 60,
    }),
  });
  assert.equal(guestBookingRes.status, 200);
  const bk = guestBookingRes.json.booking;
  assert.ok(bk?.id);
  assert.ok(!bk.customerId, 'Unauthenticated guest booking must not attach existing customerId');
  assert.ok(!bk.ownerId, 'Unauthenticated guest booking must not attach existing ownerId');

  const guestIntentRes = await call('POST', '/api/payments/intent', {
    body: {
      bookingId: bk.id,
      paymentMethod: 'INSTAPAY',
      senderIdentifier: 'guest@instapay',
    },
  });
  assert.equal(guestIntentRes.status, 200);
  assert.ok(guestIntentRes.json.intentId);

  const pollIntentRes = await call('GET', `/api/payments/intent/${guestIntentRes.json.intentId}`);
  assert.equal(pollIntentRes.status, 200);
  assert.equal(pollIntentRes.json.user_id, 'guest');
});

const fs = require('fs');
const path = require('path');

// 1. Collect all routes defined in server/index.js
const serverFile = fs.readFileSync(path.join(__dirname, '..', 'server', 'index.js'), 'utf8');
const serverRoutes = [];
const serverRegex = /app\.(get|post|put|delete|patch|all)\s*\(\s*(\[[^\]]+\]|['"`][^'"`]+['"`])/g;

let match;
while ((match = serverRegex.exec(serverFile)) !== null) {
  const method = match[1].toUpperCase();
  const rawPath = match[2];
  if (rawPath.startsWith('[')) {
    const paths = [...rawPath.matchAll(/['"`]([^'"`]+)['"`]/g)].map(m => m[1]);
    paths.forEach(p => serverRoutes.push({ method, path: p }));
  } else {
    serverRoutes.push({ method, path: rawPath.slice(1, -1) });
  }
}

function normalizeRoute(p) {
  let clean = String(p || '');
  // Replace balanced ${...} segments FIRST (they can contain Dart null-coalescing ??)
  clean = clean.replace(/\/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, '/:param');
  clean = clean.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, ':param');
  clean = clean
    .replace(/\?.*$/, '')
    .replace(/\$(?:query)\b/g, '')
    .replace(/\/:[a-zA-Z0-9_]+/g, '/:param')
    .replace(/\/\$[a-zA-Z0-9_]+/g, '/:param')
    .replace(/\/+/g, '/')
    .replace(/\/+$/, '') || '/';
  return clean;
}

// 2. Collect all routes called in Flutter client
const clientCalls = [];
const apiFile = fs.readFileSync(path.join(__dirname, '..', 'lib', 'hagzy_api.dart'), 'utf8');

// Extract _send('METHOD', '...path...') respecting ${...} interpolation depth (so venue['id'] doesn't terminate early)
const sendStartRegex = /_send\s*\(\s*['"]([A-Z]+)['"]\s*,\s*(['"])/g;
while ((match = sendStartRegex.exec(apiFile)) !== null) {
  const method = match[1];
  const quote = match[2];
  let idx = sendStartRegex.lastIndex;
  let interpDepth = 0;
  let pathVal = '';
  while (idx < apiFile.length) {
    const ch = apiFile[idx];
    if (ch === '\\') {
      pathVal += ch + (apiFile[idx + 1] || '');
      idx += 2;
      continue;
    }
    if (ch === '$' && apiFile[idx + 1] === '{') {
      interpDepth++;
      pathVal += '${';
      idx += 2;
      continue;
    }
    if (interpDepth > 0) {
      if (ch === '{') interpDepth++;
      else if (ch === '}') interpDepth--;
      pathVal += ch;
      idx++;
      continue;
    }
    if (ch === quote) break;
    pathVal += ch;
    idx++;
  }
  if (pathVal.includes('/api/auth/social/$provider')) {
    clientCalls.push({ method, path: '/api/auth/social/google' });
    clientCalls.push({ method, path: '/api/auth/social/apple' });
  } else {
    clientCalls.push({ method, path: pathVal });
  }
}

// Required client routes verified against both backends
const customCalls = [
  { method: 'GET', path: '/api/admin/bookings' },
  { method: 'PUT', path: '/api/admin/venues/:id' },
  { method: 'DELETE', path: '/api/admin/venues/:id' },
  { method: 'DELETE', path: '/api/admin/bookings/:id' },
  { method: 'POST', path: '/api/admin/bookings/:id/confirm' },
  { method: 'POST', path: '/api/bookings/:id/payment-proof' },
  { method: 'POST', path: '/api/venues/:id/reviews' },
  { method: 'POST', path: '/api/bookings/:id/paymob-intention' },
  { method: 'POST', path: '/api/bookings/:id/cancel' },
  { method: 'PATCH', path: '/api/bookings/:id/reschedule' },
  { method: 'POST', path: '/api/bookings/:id/fawry-reference' },
  { method: 'GET', path: '/api/bookings/:id' },
  { method: 'GET', path: '/api/venues' },
  { method: 'GET', path: '/api/admin/venues' },
  { method: 'POST', path: '/api/bookings' },
  { method: 'GET', path: '/api/bookings' },
  { method: 'POST', path: '/api/auth/login' },
  { method: 'POST', path: '/api/auth/customer-otp/request' },
  { method: 'POST', path: '/api/auth/customer-otp/verify' },
  { method: 'POST', path: '/api/auth/customer/register' },
  { method: 'POST', path: '/api/auth/customer/login' },
  { method: 'POST', path: '/api/auth/customer/logout' },
  { method: 'GET', path: '/api/customer/profile' },
  { method: 'PUT', path: '/api/customer/profile' },
  { method: 'DELETE', path: '/api/customer/account' },
  { method: 'POST', path: '/api/admin/venues/sync-firebase' },
  { method: 'POST', path: '/api/customer/wallet/deduct' },
  { method: 'POST', path: '/api/customer/wallet/add' },
  { method: 'POST', path: '/api/chatbot/message' },
  { method: 'PUT', path: '/api/bookings/:id/reminder' },
  { method: 'GET', path: '/api/admin/notifications' },
  { method: 'POST', path: '/api/admin/notifications/:id/read' },
  { method: 'GET', path: '/api/admin/bookings/:id/qr-details' },
  { method: 'POST', path: '/api/admin/bookings/:id/check-in' },
  { method: 'POST', path: '/api/internal/run-reminders' },
  { method: 'GET', path: '/api/admin/payments/review-queue' },
  { method: 'POST', path: '/api/admin/payments/review-queue/:id/attach' },
  { method: 'GET', path: '/api/payments/listener/status' },
  { method: 'POST', path: '/api/payments/intent' },
  { method: 'GET', path: '/api/payments/intent/:intentId' },
  { method: 'POST', path: '/api/ai/venue-generator' },
];

for (const call of clientCalls) {
  if (!customCalls.some(c => c.method === call.method && normalizeRoute(c.path) === normalizeRoute(call.path))) {
    customCalls.push(call);
  }
}

// Client call collection runs before customCalls aggregation above.

// 3. Collect all routes defined in Supabase Edge Function hagzy-api
const edgeDir = path.join(__dirname, '..', 'supabase', 'functions', 'hagzy-api');
const edgeFiles = [
  'index.ts',
  'routes_auth.ts',
  'routes_customer_bookings.ts',
  'routes_admin_partner.ts',
  'routes_payments_webhooks.ts',
  'routes_ai.ts',
];
const edgeRoutes = [];
const edgeRegex = /(?:app|router)\.(get|post|put|delete|patch|all)\s*\(\s*(\[[^\]]+\]|['"`][^'"`]+['"`])/g;
for (const file of edgeFiles) {
  const fullPath = path.join(edgeDir, file);
  if (!fs.existsSync(fullPath)) continue;
  const content = fs.readFileSync(fullPath, 'utf8');
  let edgeMatch;
  while ((edgeMatch = edgeRegex.exec(content)) !== null) {
    const method = edgeMatch[1].toUpperCase();
    const rawTarget = edgeMatch[2];
    if (rawTarget.startsWith('[')) {
      const inner = [...rawTarget.matchAll(/['"`]([^'"`]+)['"`]/g)].map(m => m[1]);
      for (const p of inner) edgeRoutes.push({ method, path: p });
    } else {
      edgeRoutes.push({ method, path: rawTarget.slice(1, -1) });
    }
  }
}

const edgeRequired = [
  ...customCalls,
  { method: 'GET', path: '/api/admin/users' },
];
const edgeMissing = [];
for (const c of edgeRequired) {
  const normClient = normalizeRoute(c.path);
  const exists = edgeRoutes.some(e => {
    if (e.method !== c.method && e.method !== 'ALL') return false;
    return normalizeRoute(e.path) === normClient;
  });
  if (!exists) edgeMissing.push(c);
}

console.log('Edge routes defined:', edgeRoutes.length);
if (edgeMissing.length > 0) {
  console.error('ERROR: Missing routes in Supabase Edge Function hagzy-api:');
  for (const m of edgeMissing) console.error(' -', m.method, m.path);
  process.exit(1);
}

const missing = [];
for (const c of customCalls) {
  const normClient = normalizeRoute(c.path);
  const exists = serverRoutes.some(s => {
    if (s.method !== c.method && s.method !== 'ALL') return false;
    return normalizeRoute(s.path) === normClient;
  });
  if (!exists) {
    missing.push(c);
  }
}

console.log('=== ROUTE PARITY CHECK ===');
console.log(`Server routes defined: ${serverRoutes.length}`);
console.log(`Client routes verified: ${customCalls.length}`);

if (missing.length > 0) {
  console.error('FAILED: The following client routes are not implemented on the server:');
  missing.forEach(m => console.error(`  ${m.method} ${m.path}`));
  process.exit(1);
} else {
  console.log('SUCCESS: All client-called routes are registered on the server.');
  process.exit(0);
}


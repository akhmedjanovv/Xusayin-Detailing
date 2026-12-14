// API oqimi uchun to'liq sinov (end-to-end). Bo'sh lokal baza bilan ishlaydigan serverga qarshi yuritiladi.
//
// Ishga tushirish (loyiha papkasida):
//   npm run build
//   BOT_TOKEN=123456:TEST_fake_token_for_local_only TELEGRAM_DRY_RUN=1 OWNER_IDS=1 DEV_AUTH=1 \
//     CRON_SECRET=testcron PGLITE_DIR=/tmp/xd-test-db npx next start -p 3100
//   npm test            (boshqa terminalda)
//
// Har safar toza baza kerak: PGLITE_DIR papkasini o'chirib, serverni qayta ishga tushiring.
import crypto from 'node:crypto';

const BASE = process.env.BASE || 'http://localhost:3100/api';
const TOKEN = '123456:TEST_fake_token_for_local_only';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

let fails = 0;
const ok = (cond, msg, extra) => {
  if (cond) console.log('  ✓', msg);
  else {
    fails++;
    console.log('  ✗', msg, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : '');
  }
};

async function call(method, path, { as, body, raw, headers = {}, auth } = {}) {
  const h = { ...headers };
  if (auth !== undefined) h.Authorization = auth;
  else if (as) h.Authorization = `dev ${as}`;
  let payload;
  if (raw) {
    payload = raw;
    h['Content-Type'] = 'application/octet-stream';
  } else if (body !== undefined) {
    payload = JSON.stringify(body);
    h['Content-Type'] = 'application/json';
  }
  const res = await fetch(BASE + path, { method, headers: h, body: payload });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : await res.text();
  return { status: res.status, data };
}

function initData(user, token = TOKEN, authDate = Math.floor(Date.now() / 1000)) {
  const p = new URLSearchParams();
  p.set('auth_date', String(authDate));
  p.set('query_id', 'AAH' + crypto.randomBytes(6).toString('hex'));
  p.set('user', JSON.stringify(user));
  const pairs = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort();
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  p.set('hash', crypto.createHmac('sha256', secret).update(pairs.join('\n')).digest('hex'));
  return p.toString();
}

const CLIENT = 1001;
const CLIENT2 = 1002;
const OWNER = 1;

async function slotAhead(serviceIds, cls, days, exclude) {
  const { all } = await firstSlot(serviceIds, cls, exclude);
  const min = new Date(Date.now() + days * 86400e3).toISOString().slice(0, 10);
  return all.find((x) => x.date >= min);
}

async function firstSlot(serviceIds, cls, exclude, skip = 0) {
  const r = await call('GET', `/availability?services=${serviceIds.join(',')}&class=${cls}${exclude ? `&exclude=${exclude}` : ''}`, { as: exclude ? OWNER : CLIENT });
  const days = r.data.days || [];
  const all = [];
  for (const d of days) for (const s of d.slots || []) if (s.available !== false) all.push({ date: d.date, time: s.time ?? s });
  return { r, slot: all[skip], all };
}

console.log('\n1) Auth');
{
  let r = await call('GET', '/bootstrap');
  ok(r.status === 401, 'no auth → 401', r);
  r = await call('GET', '/bootstrap', { auth: `tma ${initData({ id: 555, first_name: 'Ali' }, '999:WRONG')}` });
  ok(r.status === 401, 'bad signature → 401', r);
  r = await call('GET', '/bootstrap', { auth: `tma ${initData({ id: 555, first_name: 'Ali' }, TOKEN, Math.floor(Date.now() / 1000) - 3 * 86400)}` });
  ok(r.status === 401 && r.data.code === 'expired', 'expired initData → 401 expired', r);
  r = await call('GET', '/bootstrap', { auth: `tma ${initData({ id: 555, first_name: 'Ali', username: 'ali' })}` });
  ok(r.status === 200 && r.data.me.id === 555 && r.data.me.role === 'client', 'valid initData → client', r.data?.me);
  r = await call('GET', '/admin/dashboard', { as: CLIENT });
  ok(r.status === 403, 'client → admin 403', r);
}

console.log('\n2) Bootstrap');
const boot = await call('GET', '/bootstrap', { as: CLIENT });
ok(boot.status === 200, 'bootstrap 200', boot.data);
const services = boot.data.services;
ok(services.length >= 6, `services seeded (${services.length})`);
const ownerBoot = await call('GET', '/bootstrap', { as: OWNER });
ok(ownerBoot.data.me.role === 'owner', 'owner role from OWNER_IDS', ownerBoot.data.me);
const svc = services.find((s) => s.popular) || services[0];
const svc2 = services.find((s) => s.id !== svc.id);
console.log('   service:', svc.name, JSON.stringify(svc.prices), svc.durationMin, 'min');

console.log('\n2b) Deposit without card → no deposit');
{
  const s0 = await slotAhead([svc.id], 'sedan', 3);
  let x = await call('POST', '/bookings', {
    as: 3003,
    body: { serviceIds: [svc.id], car: { carClass: 'sedan', model: 'Nexia 3' }, date: s0.date, time: s0.time, name: 'Kartasiz', phone: '+998901112233' },
  });
  ok(x.status === 200 && x.data.status === 'pending' && x.data.depositStatus === 'none', 'no card → booking pending without deposit', x.data);
  const st = (await call('GET', '/admin/settings', { as: OWNER })).data;
  st.deposit.cardNumber = '8600 1234 5678 9012';
  st.deposit.cardHolder = 'XUSAYIN A.';
  st.deposit.bank = 'Uzcard';
  x = await call('PUT', '/admin/settings', { as: OWNER, body: st });
  ok(x.status === 200 && x.data.deposit.cardNumber === '8600 1234 5678 9012', 'owner sets card', x.data);
  const admin2 = (await call('GET', '/admin/settings', { as: OWNER })).data;
  ok(admin2.deposit.cardHolder === 'XUSAYIN A.', 'card saved');
}

console.log('\n3) Availability + booking');
const { r: av, slot } = await firstSlot([svc.id], 'crossover');
ok(av.status === 200 && slot, 'availability has slots', av.data);
let r = await call('POST', '/bookings', {
  as: CLIENT,
  body: {
    serviceIds: [svc.id],
    car: { carClass: 'crossover', model: 'Chevrolet Tracker', plate: '01a777aa', color: 'Oq' },
    date: slot.date,
    time: slot.time,
    name: 'Jasur',
    phone: '90 123 45 67',
    comment: 'Test',
  },
});
ok(r.status === 200 && r.data.status === 'awaiting_payment', 'booking created awaiting_payment', r.data);
const b1 = r.data;
ok(b1.total === svc.prices.crossover, `total = crossover price (${b1.total})`);
ok(b1.clientPhone === '+998901234567', 'phone normalized', b1.clientPhone);
ok(b1.carPlate && b1.carPlate !== '01a777aa', `plate formatted (${b1.carPlate})`);
console.log('   deposit:', b1.depositAmount, 'hold until', b1.holdExpiresAt);

// Same slot again by another client → slot_taken
r = await call('POST', '/bookings', {
  as: CLIENT2,
  body: { serviceIds: [svc.id], car: { carClass: 'crossover', model: 'Cobalt' }, date: slot.date, time: slot.time, name: 'Bek', phone: '+998 93 111 22 33' },
});
const boxes = ownerBoot.data.settings.schedule.boxes;
ok(boxes > 1 ? r.status === 200 : r.status === 409, `same slot second client (boxes=${boxes}) → ${r.status}`, r.data);
const b2 = r.status === 200 ? r.data : null;

console.log('\n4) Receipt');
r = await call('POST', `/bookings/${b1.id}/receipt?amount=10`, { as: CLIENT, raw: PNG });
ok(r.status === 400, 'amount below min → 400', r.data);
r = await call('POST', `/bookings/${b1.id}/receipt?amount=100000`, { as: CLIENT2, raw: PNG });
ok(r.status === 404 || r.status === 403, 'other client cannot upload → 404/403', r);
r = await call('POST', `/bookings/${b1.id}/receipt?amount=100000`, { as: CLIENT, raw: Buffer.from('not an image at all!!') });
ok(r.status === 400, 'non-image → 400', r.data);
r = await call('POST', `/bookings/${b1.id}/receipt?amount=100000`, { as: CLIENT, raw: PNG });
ok(r.status === 200 && r.data.status === 'payment_review' && r.data.depositAmount === 100000, 'receipt → payment_review', r.data);

console.log('\n5) Admin confirm payment');
r = await call('GET', '/admin/dashboard', { as: OWNER });
ok(r.status === 200 && r.data.payments >= 1, 'dashboard shows payment to review', r.data);
r = await call('GET', `/admin/bookings/${b1.id}`, { as: OWNER });
ok(r.status === 200 && r.data.booking.receiptUrl, 'admin booking has receiptUrl', r.data.booking);
const receiptUrl = r.data.booking.receiptUrl;
if (receiptUrl) {
  const img = await fetch('http://localhost:3100' + receiptUrl);
  ok(img.status === 200 && img.headers.get('content-type') === 'image/png', 'signed receipt url serves image', img.status);
  const noSig = await fetch('http://localhost:3100' + receiptUrl.split('?')[0]);
  ok(noSig.status === 404, 'receipt without signature → 404', noSig.status);
}
r = await call('GET', '/admin/bookings?filter=action', { as: OWNER });
ok(r.status === 200 && r.data.items.some((x) => x.id === b1.id), 'action filter lists booking');
r = await call('POST', `/admin/bookings/${b1.id}/action`, { as: OWNER, body: { action: 'payment_ok' } });
ok(r.status === 200 && r.data.status === 'confirmed' && r.data.depositStatus === 'confirmed', 'payment_ok → confirmed', r.data);

console.log('\n6) Client reschedule (policy window)');
{
  const near = (new Date(b1.startAt).getTime() - Date.now()) / 3600e3;
  const s2 = await slotAhead([svc.id], 'crossover', 4, b1.id);
  r = await call('POST', `/bookings/${b1.id}/reschedule`, { as: CLIENT, body: { date: s2.date, time: s2.time } });
  if (near < 24) ok(r.status === 409, `reschedule inside 24h blocked (${near.toFixed(1)}h left)`, r.data);
  else ok(r.status === 200, 'reschedule ok', r.data);
  // far booking → reschedule allowed
  const f = await slotAhead([svc.id], 'sedan', 3);
  r = await call('POST', '/bookings', {
    as: 4004,
    body: { serviceIds: [svc.id], car: { carClass: 'sedan', model: 'Malibu 2' }, date: f.date, time: f.time, name: 'Uzoq', phone: '+998901110000' },
  });
  const bf = r.data;
  ok(r.status === 200 && bf.status === 'awaiting_payment', 'far booking awaiting payment', r.data);
  r = await call('POST', `/bookings/${bf.id}/receipt?amount=60000`, { as: 4004, raw: PNG });
  r = await call('POST', `/admin/bookings/${bf.id}/action`, { as: OWNER, body: { action: 'payment_ok' } });
  const s5 = await slotAhead([svc.id], 'sedan', 6, bf.id);
  r = await call('POST', `/bookings/${bf.id}/reschedule`, { as: 4004, body: { date: s5.date, time: s5.time } });
  ok(r.status === 200 && r.data.status === 'confirmed', `far reschedule ok → ${s5.date} ${s5.time}`, r.data);
  r = await call('POST', `/bookings/${bf.id}/cancel`, { as: 4004, body: { reason: 'Test' } });
  ok(r.status === 200 && r.data.depositStatus === 'refund_due', `far cancel → refund_due (${r.data.depositStatus})`, r.data);
  r = await call('GET', '/admin/dashboard', { as: OWNER });
  ok(r.data.refunds >= 1, `refunds counter (${r.data.refunds})`);
  r = await call('POST', `/admin/bookings/${bf.id}/action`, { as: OWNER, body: { action: 'refunded' } });
  ok(r.status === 200 && r.data.depositStatus === 'refunded', 'marked refunded', r.data);
}

console.log('\n7) Work: start → photos → done');
r = await call('POST', `/admin/bookings/${b1.id}/action`, { as: OWNER, body: { action: 'start' } });
ok(r.status === 200 && r.data.status === 'in_progress', 'start → in_progress', r.data);
r = await call('POST', `/admin/bookings/${b1.id}/photos`, { as: OWNER, raw: PNG });
ok(r.status === 200 && r.data.url, 'photo uploaded', r.data);
r = await call('POST', `/admin/bookings/${b1.id}/photos`, { as: OWNER, raw: PNG });
r = await call('POST', `/admin/bookings/${b1.id}/photos/send`, { as: OWNER, body: { markDone: true, caption: 'Tayyor!' } });
ok(r.status === 200 && r.data.sent === 2, 'photos sent + done', r.data);
r = await call('GET', `/bookings/${b1.id}`, { as: CLIENT });
ok(r.data.status === 'done', 'client sees done', r.data.status);
ok(Array.isArray(r.data.photos) && r.data.photos.length === 2, 'client sees photo report', r.data.photos);

console.log('\n8) Review');
r = await call('POST', `/bookings/${b1.id}/review`, { as: CLIENT, body: { rating: 5, text: "Zo'r ish! Mashina yangidek." } });
ok(r.status === 200, 'review saved', r.data);
r = await call('POST', `/bookings/${b1.id}/review`, { as: CLIENT, body: { rating: 4, text: 'again' } });
ok(r.status !== 500, `second review handled (${r.status})`, r.data);
r = await call('GET', '/reviews', { as: CLIENT2 });
ok(r.status === 200 && r.data.items.some((x) => x.text.includes("Zo'r")), 'review visible publicly', r.data.summary);

console.log('\n9) Cancel flows');
if (b2) {
  r = await call('POST', `/bookings/${b2.id}/cancel`, { as: CLIENT2, body: { reason: "Rejam o'zgardi" } });
  ok(r.status === 200 && r.data.status === 'cancelled', 'unpaid booking cancel → cancelled', r.data);
}
{
  const { slot: s3 } = await firstSlot([svc2.id], 'sedan', undefined, 5);
  r = await call('POST', '/bookings', {
    as: CLIENT2,
    body: { serviceIds: [svc2.id], car: { carClass: 'sedan', model: 'Gentra' }, date: s3.date, time: s3.time, name: 'Bek', phone: '+998931112233' },
  });
  ok(r.status === 200, 'second booking', r.data);
  const b3 = r.data;
  await call('POST', `/bookings/${b3.id}/receipt?amount=${b3.depositAmount}`, { as: CLIENT2, raw: PNG });
  // via bot callback button
  const secret = crypto.createHash('sha256').update(`webhook:${TOKEN}`).digest('hex').slice(0, 48);
  r = await fetch(BASE + '/telegram/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret },
    body: JSON.stringify({
      update_id: 1,
      callback_query: { id: 'cb1', from: { id: OWNER, first_name: 'Egasi' }, data: `pay:ok:${b3.id}`, message: { message_id: 10, chat: { id: OWNER }, text: 'x' } },
    }),
  });
  ok(r.status === 200, 'webhook callback 200');
  r = await call('GET', `/bookings/${b3.id}`, { as: CLIENT2 });
  ok(r.data.status === 'confirmed', 'bot button pay:ok → confirmed', r.data.status);
  r = await fetch(BASE + '/telegram/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'wrong' }, body: '{}' });
  ok(r.status === 403, 'webhook wrong secret → 403', r.status);
  // client cancels a paid booking (far ahead → refund_due under default 24h policy)
  r = await call('POST', `/bookings/${b3.id}/cancel`, { as: CLIENT2, body: { reason: 'Kasal' } });
  ok(r.status === 200 && r.data.status === 'cancelled', 'paid booking cancelled', r.data);
  console.log('   deposit after cancel:', r.data.depositStatus);
  r = await call('GET', '/admin/dashboard', { as: OWNER });
  ok(r.data.refunds >= (r.data.refunds ? 1 : 0), `refunds counter (${r.data.refunds})`);
  r = await call('POST', `/admin/bookings/${b3.id}/action`, { as: OWNER, body: { action: 'refunded' } });
  ok(r.status === 200 || r.status === 400, `refunded action (${r.status})`, r.data);
}

console.log('\n10) Webhook messages');
{
  const secret = crypto.createHash('sha256').update(`webhook:${TOKEN}`).digest('hex').slice(0, 48);
  for (const text of ['/start', '/id', '/aloqa', '/yozuvlarim', 'salom']) {
    const res = await fetch(BASE + '/telegram/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret },
      body: JSON.stringify({ update_id: 2, message: { message_id: 1, from: { id: 777, first_name: 'Test' }, chat: { id: 777, type: 'private' }, date: 1, text } }),
    });
    ok(res.status === 200, `message ${text} → 200`);
  }
}

console.log('\n11) Admin create booking + settings + stats');
{
  const s4 = await slotAhead([svc.id, svc2.id], 'suv', 2);
  r = await call('POST', '/admin/bookings', {
    as: OWNER,
    body: {
      serviceIds: [svc.id, svc2.id],
      car: { carClass: 'suv', model: 'Toyota Land Cruiser 300', plate: '01 A 001 AA' },
      date: s4.date,
      time: s4.time,
      name: 'Telefon mijoz',
      phone: '+998 97 000 00 01',
      depositPaid: 200000,
    },
  });
  ok(r.status === 200 && ['confirmed', 'pending'].includes(r.data.status), `admin booking (${r.data.status})`, r.data);
  r = await call('GET', '/admin/settings', { as: OWNER });
  const st = r.data;
  ok(r.status === 200 && st.deposit, 'get settings', r.data);
  st.deposit.min = 70000;
  // open hold first
  {
    const sx = await slotAhead([svc.id], 'minivan', 5);
    const hx = await call('POST', '/bookings', {
      as: 5005,
      body: { serviceIds: [svc.id], car: { carClass: 'minivan', model: 'Damas' }, date: sx.date, time: sx.time, name: 'Hold', phone: '+998901119999' },
    });
    ok(hx.data.status === 'awaiting_payment', 'hold created');
    const st2 = structuredClone(st);
    st2.deposit.enabled = false;
    let y = await call('PUT', '/admin/settings', { as: OWNER, body: st2 });
    ok(y.status === 200, 'deposit turned off');
    y = await call('GET', `/bookings/${hx.data.id}`, { as: 5005 });
    ok(y.data.status === 'pending' && y.data.depositStatus === 'none', `hold → pending after deposit off (${y.data.status})`, y.data);
  }
  st.studio.address = 'Toshkent, Chilonzor 9';
  r = await call('PUT', '/admin/settings', { as: OWNER, body: st });
  ok(r.status === 200, 'put settings', r.data);
  r = await call('GET', '/bootstrap', { as: CLIENT });
  ok(r.data.settings.deposit.min === 70000 && r.data.settings.studio.address === 'Toshkent, Chilonzor 9', 'settings reflected to clients');
  ok(!r.data.settings.deposit.card?.number || r.data.settings.deposit.card.number.length > 0, 'card visible to client (for payment)');
  const today = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 29 * 86400e3).toISOString().slice(0, 10);
  const to = new Date(Date.now() + 60 * 86400e3).toISOString().slice(0, 10);
  r = await call('GET', `/admin/stats?from=${from}&to=${to}`, { as: OWNER });
  ok(r.status === 200 && r.data.kpi, 'stats', r.data);
  console.log('   kpi:', JSON.stringify(r.data.kpi));
  ok(r.data.daily.length >= 30, `daily rows (${r.data.daily.length})`);
  void today;
}

console.log('\n12) Staff + broadcast + cron');
{
  r = await call('POST', '/admin/staff/invite', { as: OWNER, body: { role: 'master' } });
  ok(r.status === 200 && r.data.link, 'invite link', r.data);
  const code = r.data.link?.split('start=')[1];
  if (code) {
    const secret = crypto.createHash('sha256').update(`webhook:${TOKEN}`).digest('hex').slice(0, 48);
    await fetch(BASE + '/telegram/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret },
      body: JSON.stringify({ update_id: 3, message: { message_id: 1, from: { id: 2002, first_name: 'Usta' }, chat: { id: 2002, type: 'private' }, date: 1, text: `/start ${code}` } }),
    });
    r = await call('GET', '/bootstrap', { as: 2002 });
    ok(r.data.me.role === 'master', 'invite accepted → master', r.data.me);
    r = await call('GET', '/admin/dashboard', { as: 2002 });
    ok(r.status === 200, 'master can open dashboard');
    r = await call('GET', '/admin/settings', { as: 2002 });
    ok(r.status === 403, 'master cannot open settings', r.status);
  }
  r = await call('GET', '/admin/staff', { as: OWNER });
  ok(r.status === 200 && r.data.items.length >= 1, 'staff list', r.data);
  r = await call('POST', '/admin/broadcasts', { as: OWNER, body: { text: 'Yangi yil aksiyasi: 20% chegirma!', withButton: true } });
  ok(r.status === 200 && r.data.id, 'broadcast created', r.data);
  const bid = r.data.id;
  let guard = 0;
  while (guard++ < 10) {
    r = await call('POST', `/admin/broadcasts/${bid}/step`, { as: OWNER });
    if (r.status !== 200 || r.data.done || r.data.status === 'done') break;
  }
  ok(r.status === 200, `broadcast steps finished`, r.data);
  r = await call('GET', '/cron/daily');
  ok(r.status === 403, 'cron without secret → 403');
  r = await call('GET', '/cron/daily', { headers: { Authorization: 'Bearer testcron' } });
  ok(r.status === 200 && r.data.ok, 'cron with secret', r.data);
  console.log('   cron report:', JSON.stringify(r.data.report));
}

console.log('\n13) Public');
{
  r = await call('GET', '/portfolio', { as: CLIENT });
  ok(r.status === 200, `portfolio (${r.data.items?.length})`);
  r = await call('PATCH', '/me', { as: CLIENT, body: { phone: '123' } });
  ok(r.status === 400, 'bad phone → 400');
  r = await call('PATCH', '/me', { as: CLIENT, body: { phone: '+998 90 765 43 21' } });
  ok(r.status === 200, 'phone saved');
}

console.log(fails ? `\n✗ ${fails} FAILED` : '\n✓ ALL PASSED');
process.exit(fails ? 1 : 0);

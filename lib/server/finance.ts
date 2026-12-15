// Kirim-chiqim hisoboti.
// Kirim: bajarilgan ishlar (bookings.status = 'done', ish kuni bo'yicha) va ushlab qolingan zakalatlar
// avtomatik hisoblanadi; boshqa kirim va barcha chiqimlarni egasi qo'lda kiritadi (fin_entries).
import { addDays, diffDays, isValidDateStr, todayStr, toUtcMs } from '../shared/time';
import type { FinCategory, FinKind, FinReport, FinRow, FinTotals } from '../shared/types';
import type { Auth } from './auth';
import { one, q, type Row } from './db';
import { bad, conflict, int, notFound, str } from './http';

export const FIN_ICONS = [
  'package', 'flask', 'users', 'building', 'zap', 'wrench', 'megaphone', 'landmark', 'fuel', 'car',
  'droplets', 'sparkles', 'cart', 'wallet', 'receipt', 'phone', 'coffee', 'shirt', 'hammer', 'gift', 'tag', 'ellipsis',
];

const MAX_AMOUNT = 99_999_999_999;
const MAX_CATEGORIES = 40;
const ROW_LIMIT = 500;

const localDay = (col: string) => `to_char((${col} AT TIME ZONE 'UTC') + interval '5 hours', 'YYYY-MM-DD')`;
const KEPT = `deposit_status = 'kept' AND status <> 'done' AND deposit_amount > 0`;
const KEPT_AT = 'coalesce(cancelled_at, start_at)';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (dateStr: string) => new Date(toUtcMs(dateStr)).toISOString();

function mapCategory(r: Row): FinCategory {
  return {
    id: Number(r.id),
    kind: r.kind === 'income' ? 'income' : 'expense',
    name: r.name,
    icon: r.icon,
    sort: Number(r.sort),
    archived: !!r.archived,
    count: Number(r.cnt || 0),
  };
}

// ---------------- Davrlar ----------------

function monthRange(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  const from = `${y}-${pad(m)}-01`;
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${pad(m + 1)}-01`;
  return { from, to: addDays(next, -1) };
}

function resolvePeriod(unitIn: string, atIn: string) {
  const today = todayStr();
  const unit: 'month' | 'year' = unitIn === 'year' ? 'year' : 'month';
  let at: string;
  let from: string;
  let to: string;
  let prevFrom: string;
  let prevTo: string;
  if (unit === 'year') {
    const y = /^\d{4}$/.test(atIn) && Number(atIn) >= 2000 && Number(atIn) <= 2100 ? Number(atIn) : Number(today.slice(0, 4));
    at = String(y);
    from = `${y}-01-01`;
    to = `${y}-12-31`;
    prevFrom = `${y - 1}-01-01`;
    prevTo = `${y - 1}-12-31`;
  } else {
    const ok = /^\d{4}-(0[1-9]|1[0-2])$/.test(atIn) && Number(atIn.slice(0, 4)) >= 2000 && Number(atIn.slice(0, 4)) <= 2100;
    at = ok ? atIn : today.slice(0, 7);
    ({ from, to } = monthRange(at));
    const [y, m] = at.split('-').map(Number);
    ({ from: prevFrom, to: prevTo } = monthRange(m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`));
  }
  // Joriy davr hali tugamagan: o'tgan davrning xuddi shuncha kuni bilan solishtiramiz
  const partial = today >= from && today <= to;
  if (partial) {
    const elapsed = diffDays(today, from);
    const cut = addDays(prevFrom, elapsed);
    if (cut < prevTo) prevTo = cut;
  }
  return { unit, at, from, to, prevFrom, prevTo, partial };
}

// ---------------- Kunlik yig'indilar ----------------

interface DaySums {
  services: Map<string, { s: number; c: number }>;
  deposits: Map<string, { s: number; c: number }>;
  manual: { d: string; kind: FinKind; categoryId: number | null; s: number; c: number }[];
}

async function daySums(from: string, to: string): Promise<DaySums> {
  const a = iso(from);
  const b = iso(addDays(to, 1));
  const [svc, dep, man] = await Promise.all([
    q<{ d: string; s: number; c: number }>(
      `SELECT ${localDay('start_at')} AS d, sum(total)::float8 AS s, count(*)::int AS c
       FROM bookings WHERE status = 'done' AND start_at >= $1 AND start_at < $2 GROUP BY 1`,
      [a, b],
    ),
    q<{ d: string; s: number; c: number }>(
      `SELECT ${localDay(KEPT_AT)} AS d, sum(deposit_amount)::float8 AS s, count(*)::int AS c
       FROM bookings WHERE ${KEPT} AND ${KEPT_AT} >= $1 AND ${KEPT_AT} < $2 GROUP BY 1`,
      [a, b],
    ),
    q<{ d: string; kind: string; category_id: number | null; s: number; c: number }>(
      `SELECT to_char(day, 'YYYY-MM-DD') AS d, kind, category_id, sum(amount)::float8 AS s, count(*)::int AS c
       FROM fin_entries WHERE day >= $1::date AND day <= $2::date GROUP BY 1, 2, 3`,
      [from, to],
    ),
  ]);
  return {
    services: new Map(svc.map((r) => [r.d, { s: Number(r.s), c: Number(r.c) }])),
    deposits: new Map(dep.map((r) => [r.d, { s: Number(r.s), c: Number(r.c) }])),
    manual: man.map((r) => ({
      d: r.d,
      kind: r.kind === 'income' ? 'income' : 'expense',
      categoryId: r.category_id === null ? null : Number(r.category_id),
      s: Number(r.s),
      c: Number(r.c),
    })),
  };
}

function totalsOf(ds: DaySums) {
  let services = 0;
  let servicesCount = 0;
  let deposits = 0;
  let depositsCount = 0;
  let other = 0;
  let expense = 0;
  for (const v of ds.services.values()) {
    services += v.s;
    servicesCount += v.c;
  }
  for (const v of ds.deposits.values()) {
    deposits += v.s;
    depositsCount += v.c;
  }
  for (const m of ds.manual) {
    if (m.kind === 'income') other += m.s;
    else expense += m.s;
  }
  const income = services + deposits + other;
  return { income, expense, net: income - expense, services, servicesCount, deposits, depositsCount, other };
}

async function allTimeTotals(): Promise<FinTotals> {
  const [b, e] = await Promise.all([
    one<{ svc: number; dep: number }>(
      `SELECT coalesce(sum(total) FILTER (WHERE status = 'done'), 0)::float8 AS svc,
              coalesce(sum(deposit_amount) FILTER (WHERE ${KEPT}), 0)::float8 AS dep
       FROM bookings`,
    ),
    one<{ inc: number; exp: number }>(
      `SELECT coalesce(sum(amount) FILTER (WHERE kind = 'income'), 0)::float8 AS inc,
              coalesce(sum(amount) FILTER (WHERE kind = 'expense'), 0)::float8 AS exp
       FROM fin_entries`,
    ),
  ]);
  const income = Number(b?.svc || 0) + Number(b?.dep || 0) + Number(e?.inc || 0);
  const expense = Number(e?.exp || 0);
  return { income, expense, net: income - expense };
}

// ---------------- Hisobot ----------------

export async function financeReport(unitIn: string, atIn: string): Promise<FinReport> {
  const p = resolvePeriod(unitIn, atIn);
  const a = iso(p.from);
  const b = iso(addDays(p.to, 1));

  const [cur, prev, allTime, cats, ents, svcRows, depRows] = await Promise.all([
    daySums(p.from, p.to),
    daySums(p.prevFrom, p.prevTo),
    allTimeTotals(),
    listFinCategories(true),
    q(
      `SELECT id, kind, category_id, amount::float8 AS amount, to_char(day, 'YYYY-MM-DD') AS day, note, created_at
       FROM fin_entries WHERE day >= $1::date AND day <= $2::date ORDER BY day DESC, id DESC LIMIT ${ROW_LIMIT + 1}`,
      [p.from, p.to],
    ),
    q(
      `SELECT id, car_model, car_plate, client_name, items, total, start_at
       FROM bookings WHERE status = 'done' AND start_at >= $1 AND start_at < $2 ORDER BY start_at DESC LIMIT ${ROW_LIMIT + 1}`,
      [a, b],
    ),
    q(
      `SELECT id, car_model, car_plate, client_name, status, deposit_amount, ${KEPT_AT} AS at
       FROM bookings WHERE ${KEPT} AND ${KEPT_AT} >= $1 AND ${KEPT_AT} < $2 ORDER BY ${KEPT_AT} DESC LIMIT ${ROW_LIMIT + 1}`,
      [a, b],
    ),
  ]);

  const t = totalsOf(cur);
  const pt = totalsOf(prev);
  const catById = new Map(cats.map((c) => [c.id, c]));

  // Grafik: oy ko'rinishida kunlar, yil ko'rinishida oylar
  const keys: string[] = [];
  if (p.unit === 'month') {
    for (let d = p.from; d <= p.to; d = addDays(d, 1)) keys.push(d);
  } else {
    for (let m = 1; m <= 12; m++) keys.push(`${p.at}-${pad(m)}`);
  }
  const bucketOf = (d: string) => (p.unit === 'month' ? d : d.slice(0, 7));
  const buckets = new Map(keys.map((k) => [k, { key: k, income: 0, expense: 0 }]));
  const addTo = (d: string, field: 'income' | 'expense', v: number) => {
    const bk = buckets.get(bucketOf(d));
    if (bk) bk[field] += v;
  };
  for (const [d, v] of cur.services) addTo(d, 'income', v.s);
  for (const [d, v] of cur.deposits) addTo(d, 'income', v.s);
  for (const m of cur.manual) addTo(m.d, m.kind === 'income' ? 'income' : 'expense', m.s);

  // Bo'limlar bo'yicha
  const byCat = new Map<string, { id: number | null; name: string; icon: string; amount: number; count: number; kind: FinKind }>();
  for (const m of cur.manual) {
    const k = `${m.kind}:${m.categoryId ?? 'none'}`;
    const c = m.categoryId !== null ? catById.get(m.categoryId) : undefined;
    const row = byCat.get(k) || {
      id: m.categoryId,
      name: c?.name || "Bo'limsiz",
      icon: c?.icon || 'tag',
      amount: 0,
      count: 0,
      kind: m.kind,
    };
    row.amount += m.s;
    row.count += m.c;
    byCat.set(k, row);
  }
  const strip = ({ id, name, icon, amount, count }: { id: number | null; name: string; icon: string; amount: number; count: number }) => ({
    id,
    name,
    icon,
    amount,
    count,
  });
  const expenseByCategory = [...byCat.values()].filter((r) => r.kind === 'expense').map(strip).sort((x, y) => y.amount - x.amount);
  const incomeBySource = [
    { key: 'services', name: 'Xizmatlar', icon: 'car', amount: t.services, count: t.servicesCount },
    { key: 'deposits', name: 'Ushlab qolingan zakalat', icon: 'shield', amount: t.deposits, count: t.depositsCount },
    ...[...byCat.values()].filter((r) => r.kind === 'income').map((r) => ({ key: `c${r.id ?? 'none'}`, name: r.name, icon: r.icon, amount: r.amount, count: r.count })),
  ]
    .filter((r) => r.amount > 0)
    .sort((x, y) => y.amount - x.amount);

  // Amaliyotlar ro'yxati
  const rows: FinRow[] = [];
  for (const e of ents.slice(0, ROW_LIMIT)) {
    const c = e.category_id !== null ? catById.get(Number(e.category_id)) : undefined;
    rows.push({
      key: `e${e.id}`,
      source: 'entry',
      kind: e.kind === 'income' ? 'income' : 'expense',
      amount: Number(e.amount),
      day: e.day,
      at: e.created_at,
      title: c?.name || "Bo'limsiz",
      subtitle: e.note || '',
      icon: c?.icon || 'tag',
      entryId: Number(e.id),
      categoryId: e.category_id === null ? null : Number(e.category_id),
      note: e.note || '',
    });
  }
  const carTitle = (r: Row) => [r.car_model, r.car_plate].filter(Boolean).join(' · ') || r.client_name || 'Mijoz';
  for (const r of svcRows.slice(0, ROW_LIMIT)) {
    const items = Array.isArray(r.items) ? (r.items as { name: string }[]) : [];
    rows.push({
      key: `b${r.id}`,
      source: 'service',
      kind: 'income',
      amount: Number(r.total),
      day: localDayOf(r.start_at),
      at: r.start_at,
      title: carTitle(r),
      subtitle: items.map((i) => i.name).join(', '),
      icon: 'car',
      bookingId: Number(r.id),
    });
  }
  for (const r of depRows.slice(0, ROW_LIMIT)) {
    rows.push({
      key: `k${r.id}`,
      source: 'deposit',
      kind: 'income',
      amount: Number(r.deposit_amount),
      day: localDayOf(r.at),
      at: r.at,
      title: carTitle(r),
      subtitle: r.status === 'no_show' ? 'Zakalat ushlab qolindi · mijoz kelmadi' : 'Zakalat ushlab qolindi · yozuv bekor qilingan',
      icon: 'shield',
      bookingId: Number(r.id),
    });
  }
  rows.sort((x, y) => (x.day === y.day ? (x.at < y.at ? 1 : x.at > y.at ? -1 : 0) : x.day < y.day ? 1 : -1));

  return {
    unit: p.unit,
    at: p.at,
    from: p.from,
    to: p.to,
    compare: { from: p.prevFrom, to: p.prevTo, partial: p.partial },
    totals: { income: t.income, expense: t.expense, net: t.net, services: t.services, servicesCount: t.servicesCount, deposits: t.deposits, other: t.other },
    prev: { income: pt.income, expense: pt.expense, net: pt.net },
    allTime,
    buckets: keys.map((k) => buckets.get(k)!),
    expenseByCategory,
    incomeBySource,
    rows,
    truncated: ents.length > ROW_LIMIT || svcRows.length > ROW_LIMIT || depRows.length > ROW_LIMIT,
  };
}

function localDayOf(isoStr: string): string {
  const t = new Date(new Date(isoStr).getTime() + 5 * 3_600_000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

// ---------------- Bo'limlar ----------------

export async function listFinCategories(withArchived = false): Promise<FinCategory[]> {
  const rows = await q(
    `SELECT c.id, c.kind, c.name, c.icon, c.sort, c.archived,
            (SELECT count(*)::int FROM fin_entries e WHERE e.category_id = c.id) AS cnt
     FROM fin_categories c ${withArchived ? '' : 'WHERE NOT c.archived'}
     ORDER BY c.kind, c.sort, c.id`,
  );
  return rows.map(mapCategory);
}

function catInput(body: Record<string, unknown>) {
  const name = str(body.name, 40).replace(/\s+/g, ' ');
  if (!name) throw bad("Bo'lim nomini kiriting");
  const icon = typeof body.icon === 'string' && FIN_ICONS.includes(body.icon) ? body.icon : 'tag';
  return { name, icon };
}

export async function createFinCategory(body: Record<string, unknown>): Promise<FinCategory> {
  const kind: FinKind = body.kind === 'income' ? 'income' : 'expense';
  const { name, icon } = catInput(body);
  const same = await one<{ id: number; archived: boolean }>(
    `SELECT id, archived FROM fin_categories WHERE kind = $1 AND lower(name) = lower($2) ORDER BY archived LIMIT 1`,
    [kind, name],
  );
  if (same && !same.archived) throw conflict("Bunday nomli bo'lim allaqachon bor");
  if (same) {
    // Avval o'chirilgan (arxivdagi) bo'lim — qayta tiklaymiz, eski amaliyotlari ham qaytadi
    await q(`UPDATE fin_categories SET archived = false, icon = $2, name = $3 WHERE id = $1`, [same.id, icon, name]);
    return getCategory(Number(same.id));
  }
  const n = await one<{ c: number; s: number }>(
    `SELECT count(*) FILTER (WHERE NOT archived)::int AS c, coalesce(max(sort), -1)::int + 1 AS s FROM fin_categories WHERE kind = $1`,
    [kind],
  );
  if (Number(n?.c || 0) >= MAX_CATEGORIES) throw bad(`Bo'limlar soni ${MAX_CATEGORIES} tadan oshmasin`);
  const r = await one<{ id: number }>(`INSERT INTO fin_categories (kind, name, icon, sort) VALUES ($1, $2, $3, $4) RETURNING id`, [
    kind,
    name,
    icon,
    Number(n?.s || 0),
  ]);
  return getCategory(Number(r!.id));
}

async function getCategory(id: number): Promise<FinCategory> {
  const r = await one(
    `SELECT c.id, c.kind, c.name, c.icon, c.sort, c.archived,
            (SELECT count(*)::int FROM fin_entries e WHERE e.category_id = c.id) AS cnt
     FROM fin_categories c WHERE c.id = $1`,
    [id],
  );
  if (!r) throw notFound("Bo'lim topilmadi");
  return mapCategory(r);
}

export async function updateFinCategory(id: number, body: Record<string, unknown>): Promise<FinCategory> {
  const cur = await getCategory(id);
  if (cur.archived) throw notFound("Bo'lim topilmadi");
  const { name, icon } = catInput(body);
  const dup = await one(`SELECT 1 FROM fin_categories WHERE kind = $1 AND lower(name) = lower($2) AND id <> $3 AND NOT archived`, [cur.kind, name, id]);
  if (dup) throw conflict("Bunday nomli bo'lim allaqachon bor");
  await q(`UPDATE fin_categories SET name = $2, icon = $3 WHERE id = $1`, [id, name, icon]);
  return getCategory(id);
}

/** Amaliyotlari bo'lsa — arxivga (tarix saqlanadi), bo'lmasa — butunlay o'chiriladi */
export async function deleteFinCategory(id: number): Promise<{ archived: boolean }> {
  const cur = await getCategory(id);
  if (cur.count > 0) {
    await q(`UPDATE fin_categories SET archived = true WHERE id = $1`, [id]);
    return { archived: true };
  }
  await q(`DELETE FROM fin_categories WHERE id = $1`, [id]);
  return { archived: false };
}

// ---------------- Amaliyotlar ----------------

function realDate(s: string) {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function entryInput(body: Record<string, unknown>) {
  const today = todayStr();
  const kind: FinKind = body.kind === 'income' ? 'income' : 'expense';
  const amount = int(body.amount);
  if (amount <= 0) throw bad('Summani kiriting');
  if (amount > MAX_AMOUNT) throw bad('Summa juda katta');
  // Sana berilmasa — bugun; noto'g'ri sana (masalan 31-fevral) — xato
  const raw = body.day;
  const day = raw === undefined || raw === null || raw === '' ? today : isValidDateStr(raw) && realDate(raw) ? raw : '';
  if (!day || day < '2000-01-01') throw bad("Sana noto'g'ri");
  if (day > today) throw bad("Kelajakdagi sanani tanlab bo'lmaydi");
  const categoryId = int(body.categoryId);
  if (categoryId <= 0) throw bad("Bo'limni tanlang");
  return { kind, amount, day, categoryId, note: str(body.note, 300) };
}

async function checkCategory(id: number, kind: FinKind, allowArchived: boolean) {
  const c = await one<{ kind: string; archived: boolean }>(`SELECT kind, archived FROM fin_categories WHERE id = $1`, [id]);
  if (!c || (c.archived && !allowArchived)) throw bad("Bo'lim topilmadi — boshqasini tanlang");
  if (c.kind !== kind) throw bad(kind === 'income' ? "Kirim uchun kirim bo'limini tanlang" : "Chiqim uchun chiqim bo'limini tanlang");
}

export async function createFinEntry(auth: Auth, body: Record<string, unknown>) {
  const v = entryInput(body);
  await checkCategory(v.categoryId, v.kind, false);
  const r = await one<{ id: number }>(
    `INSERT INTO fin_entries (kind, category_id, amount, day, note, created_by) VALUES ($1, $2, $3, $4::date, $5, $6) RETURNING id`,
    [v.kind, v.categoryId, v.amount, v.day, v.note, auth.user.id],
  );
  return { id: Number(r!.id) };
}

export async function updateFinEntry(id: number, body: Record<string, unknown>) {
  const cur = await one<{ category_id: number | null }>(`SELECT category_id FROM fin_entries WHERE id = $1`, [id]);
  if (!cur) throw notFound('Amaliyot topilmadi');
  const v = entryInput(body);
  // Arxivdagi bo'lim faqat o'zgartirilmagan bo'lsa qoladi
  await checkCategory(v.categoryId, v.kind, cur.category_id !== null && Number(cur.category_id) === v.categoryId);
  await q(
    `UPDATE fin_entries SET kind = $2, category_id = $3, amount = $4, day = $5::date, note = $6, updated_at = now() WHERE id = $1`,
    [id, v.kind, v.categoryId, v.amount, v.day, v.note],
  );
  return { id };
}

export async function deleteFinEntry(id: number) {
  const r = await q(`DELETE FROM fin_entries WHERE id = $1 RETURNING id`, [id]);
  if (!r.length) throw notFound('Amaliyot topilmadi');
  return { ok: true };
}

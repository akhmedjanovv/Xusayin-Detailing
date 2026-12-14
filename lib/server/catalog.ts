// Xizmatlar, portfolio, sharhlar va mijozlar
import type { CarClassKey, PortfolioItem, Review, Service } from '../shared/types';
import { one, q, type Row } from './db';
import { bad, bool, int, notFound, str } from './http';
import { deleteImage } from './images';

const CLASSES: CarClassKey[] = ['sedan', 'crossover', 'suv', 'minivan'];

export function mapService(r: Row): Service {
  const p = r.prices || {};
  return {
    id: Number(r.id),
    category: r.category,
    name: r.name,
    short: r.short || '',
    description: r.description || '',
    durationMin: Number(r.duration_min),
    prices: {
      sedan: Number(p.sedan || 0),
      crossover: Number(p.crossover || 0),
      suv: Number(p.suv || 0),
      minivan: Number(p.minivan || 0),
    },
    imageId: r.image_id || null,
    popular: !!r.popular,
    active: !!r.active,
    sort: Number(r.sort || 0),
  };
}

export async function listServices(all = false): Promise<Service[]> {
  const rows = await q(`SELECT * FROM services ${all ? '' : 'WHERE active'} ORDER BY sort, id`);
  return rows.map(mapService);
}

function serviceFields(body: Record<string, unknown>) {
  const name = str(body.name, 100);
  if (!name) throw bad('Xizmat nomini kiriting');
  const pricesIn = (body.prices || {}) as Record<string, unknown>;
  const prices: Record<string, number> = {};
  for (const c of CLASSES) prices[c] = Math.max(0, int(pricesIn[c]));
  const duration = int(body.durationMin, 60);
  if (duration < 10 || duration > 60 * 24 * 14) throw bad("Davomiylik 10 daqiqadan 14 kungacha bo'lishi kerak");
  return {
    category: str(body.category, 40) || 'extra',
    name,
    short: str(body.short, 200),
    description: str(body.description, 3000),
    duration,
    prices,
    imageId: body.imageId ? str(body.imageId, 40) : null,
    popular: bool(body.popular),
    active: body.active === undefined ? true : bool(body.active),
  };
}

export async function createService(body: Record<string, unknown>): Promise<Service> {
  const f = serviceFields(body);
  const max = await one<{ m: number }>(`SELECT coalesce(max(sort), 0)::int AS m FROM services`);
  const r = await q(
    `INSERT INTO services (category, name, short, description, duration_min, prices, image_id, popular, active, sort)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10) RETURNING *`,
    [f.category, f.name, f.short, f.description, f.duration, JSON.stringify(f.prices), f.imageId, f.popular, f.active, (max?.m ?? 0) + 1],
  );
  return mapService(r[0]);
}

export async function updateService(id: number, body: Record<string, unknown>): Promise<Service> {
  const cur = await one(`SELECT * FROM services WHERE id = $1`, [id]);
  if (!cur) throw notFound('Xizmat topilmadi');
  const f = serviceFields({ ...mapService(cur), ...body });
  if (cur.image_id && cur.image_id !== f.imageId) await deleteImage(cur.image_id);
  const r = await q(
    `UPDATE services SET category = $2, name = $3, short = $4, description = $5, duration_min = $6, prices = $7::jsonb,
       image_id = $8, popular = $9, active = $10, updated_at = now() WHERE id = $1 RETURNING *`,
    [id, f.category, f.name, f.short, f.description, f.duration, JSON.stringify(f.prices), f.imageId, f.popular, f.active],
  );
  return mapService(r[0]);
}

export async function deleteService(id: number) {
  const cur = await one<{ image_id: string | null }>(`SELECT image_id FROM services WHERE id = $1`, [id]);
  if (!cur) throw notFound('Xizmat topilmadi');
  await q(`DELETE FROM services WHERE id = $1`, [id]);
  await deleteImage(cur.image_id);
}

export async function reorder(table: 'services' | 'portfolio', ids: unknown) {
  if (!Array.isArray(ids)) throw bad("Tartib noto'g'ri");
  let i = 0;
  for (const id of ids.slice(0, 300)) await q(`UPDATE ${table} SET sort = $2 WHERE id = $1`, [int(id), i++]);
}

// ---------- Portfolio ----------

export function mapPortfolio(r: Row): PortfolioItem {
  return {
    id: Number(r.id),
    title: r.title || '',
    category: r.category || '',
    beforeImageId: r.before_image_id || null,
    afterImageId: r.after_image_id,
    sort: Number(r.sort || 0),
  };
}

export async function listPortfolio(): Promise<PortfolioItem[]> {
  const rows = await q(`SELECT * FROM portfolio WHERE active ORDER BY sort, id DESC`);
  return rows.map(mapPortfolio);
}

export async function createPortfolio(body: Record<string, unknown>) {
  const after = str(body.afterImageId, 40);
  if (!after) throw bad('«Keyin» rasmini yuklang');
  const r = await q(
    `INSERT INTO portfolio (title, category, before_image_id, after_image_id, sort)
     VALUES ($1, $2, $3, $4, (SELECT coalesce(min(sort), 0) - 1 FROM portfolio)) RETURNING *`,
    [str(body.title, 120), str(body.category, 40), str(body.beforeImageId, 40) || null, after],
  );
  return mapPortfolio(r[0]);
}

export async function updatePortfolio(id: number, body: Record<string, unknown>) {
  const r = await q(`UPDATE portfolio SET title = $2, category = $3 WHERE id = $1 RETURNING *`, [id, str(body.title, 120), str(body.category, 40)]);
  if (!r[0]) throw notFound();
  return mapPortfolio(r[0]);
}

export async function deletePortfolio(id: number) {
  const cur = await one(`SELECT before_image_id, after_image_id FROM portfolio WHERE id = $1`, [id]);
  if (!cur) throw notFound();
  await q(`DELETE FROM portfolio WHERE id = $1`, [id]);
  await deleteImage(cur.before_image_id);
  await deleteImage(cur.after_image_id);
}

// ---------- Sharhlar ----------

function mapReview(r: Row): Review {
  return {
    id: Number(r.id),
    bookingId: r.booking_id ? Number(r.booking_id) : null,
    authorName: r.author_name || 'Mijoz',
    rating: Number(r.rating),
    text: r.text || '',
    reply: r.reply || '',
    visible: !!r.visible,
    createdAt: r.created_at,
    services: r.services || '',
  };
}

export async function listReviews(all = false, limit = 100): Promise<Review[]> {
  const rows = await q(
    `SELECT r.*, (SELECT string_agg(x->>'name', ', ') FROM jsonb_array_elements(b.items) x) AS services
     FROM reviews r LEFT JOIN bookings b ON b.id = r.booking_id
     ${all ? '' : 'WHERE r.visible'} ORDER BY r.created_at DESC LIMIT $1`,
    [limit],
  );
  return rows.map(mapReview);
}

export async function ratingSummary() {
  const r = await one<{ avg: number | null; count: number }>(
    `SELECT avg(rating)::float8 AS avg, count(*)::int AS count FROM reviews WHERE visible`,
  );
  return { avg: r?.avg ? Math.round(r.avg * 10) / 10 : 0, count: r?.count ?? 0 };
}

export async function ratingDistribution() {
  const rows = await q<{ rating: number; c: number }>(`SELECT rating, count(*)::int AS c FROM reviews WHERE visible GROUP BY rating`);
  const dist = [0, 0, 0, 0, 0];
  for (const r of rows) dist[r.rating - 1] = r.c;
  return dist;
}

export async function updateReview(id: number, body: Record<string, unknown>) {
  const fields: string[] = [];
  const vals: unknown[] = [id];
  if ('visible' in body) {
    vals.push(bool(body.visible));
    fields.push(`visible = $${vals.length}`);
  }
  if ('reply' in body) {
    vals.push(str(body.reply, 1000));
    fields.push(`reply = $${vals.length}`);
  }
  if (!fields.length) return;
  await q(`UPDATE reviews SET ${fields.join(', ')} WHERE id = $1`, vals);
}

// ---------- Mijozlar ----------

export async function listClients(search: string) {
  const vals: unknown[] = [];
  let where = `WHERE b.status NOT IN ('expired')`;
  const s = search.trim();
  if (s) {
    vals.push(`%${s}%`);
    const d = s.replace(/\D/g, '');
    where += ` AND (b.client_name ILIKE $1 OR b.car_model ILIKE $1 OR b.car_plate ILIKE $1${d.length >= 4 ? ` OR b.client_phone LIKE $2` : ''})`;
    if (d.length >= 4) vals.push(`%${d}%`);
  }
  const rows = await q(
    `SELECT coalesce(b.user_id::text, b.client_phone) AS key,
            (array_agg(b.client_name ORDER BY b.created_at DESC))[1] AS name,
            (array_agg(b.client_phone ORDER BY b.created_at DESC))[1] AS phone,
            max(b.user_id) AS user_id,
            count(*)::int AS bookings,
            count(*) FILTER (WHERE b.status = 'done')::int AS visits,
            coalesce(sum(b.total) FILTER (WHERE b.status = 'done'), 0)::float8 AS spent,
            max(b.start_at) AS last_at,
            (array_agg(b.car_model ORDER BY b.created_at DESC))[1] AS car
     FROM bookings b ${where}
     GROUP BY coalesce(b.user_id::text, b.client_phone)
     ORDER BY max(b.start_at) DESC LIMIT 300`,
    vals,
  );
  const ids = rows.map((r) => r.user_id).filter(Boolean);
  const users = ids.length ? await q(`SELECT id, username, can_message, blocked_bot FROM users WHERE id = ANY($1::bigint[])`, [ids]) : [];
  const um = new Map(users.map((u) => [Number(u.id), u]));
  return rows.map((r) => {
    const u = r.user_id ? um.get(Number(r.user_id)) : null;
    return {
      key: r.key as string,
      name: r.name as string,
      phone: r.phone as string,
      userId: r.user_id ? Number(r.user_id) : null,
      username: (u?.username as string) || '',
      reachable: !!u && !!u.can_message && !u.blocked_bot,
      bookings: Number(r.bookings),
      visits: Number(r.visits),
      spent: Number(r.spent),
      lastAt: r.last_at as string,
      car: r.car as string,
    };
  });
}

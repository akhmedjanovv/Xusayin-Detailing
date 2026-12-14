// Statistika: tushum, yozuvlar, ommabop xizmatlar
import { addDays, diffDays, isValidDateStr, todayStr, toUtcMs } from '../shared/time';
import { one, q } from './db';

const LOCAL_DAY = `to_char((start_at AT TIME ZONE 'UTC') + interval '5 hours', 'YYYY-MM-DD')`;

export async function getStats(fromIn: string, toIn: string) {
  const today = todayStr();
  let from = isValidDateStr(fromIn) ? fromIn : addDays(today, -29);
  let to = isValidDateStr(toIn) ? toIn : today;
  if (from > to) [from, to] = [to, from];
  if (diffDays(to, from) > 370) from = addDays(to, -370);
  const a = new Date(toUtcMs(from)).toISOString();
  const b = new Date(toUtcMs(addDays(to, 1))).toISOString();

  const k = await one(
    `SELECT
       coalesce(sum(total) FILTER (WHERE status = 'done'), 0)::float8 AS revenue,
       count(*) FILTER (WHERE status = 'done')::int AS done,
       count(*) FILTER (WHERE status NOT IN ('expired', 'awaiting_payment'))::int AS bookings,
       count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
       count(*) FILTER (WHERE status = 'no_show')::int AS no_show,
       count(*) FILTER (WHERE status IN ('confirmed', 'in_progress', 'pending', 'payment_review'))::int AS upcoming,
       coalesce(sum(total) FILTER (WHERE status IN ('confirmed', 'in_progress', 'pending', 'payment_review')), 0)::float8 AS expected,
       coalesce(sum(deposit_amount) FILTER (WHERE deposit_status IN ('confirmed', 'kept')), 0)::float8 AS deposits,
       count(*) FILTER (WHERE source = 'app' AND status NOT IN ('expired', 'awaiting_payment'))::int AS from_app
     FROM bookings WHERE start_at >= $1 AND start_at < $2`,
    [a, b],
  );

  const dailyRows = await q<{ d: string; revenue: number; cnt: number }>(
    `SELECT ${LOCAL_DAY} AS d,
            coalesce(sum(total) FILTER (WHERE status = 'done'), 0)::float8 AS revenue,
            count(*) FILTER (WHERE status NOT IN ('expired', 'awaiting_payment', 'cancelled'))::int AS cnt
     FROM bookings WHERE start_at >= $1 AND start_at < $2 GROUP BY 1`,
    [a, b],
  );
  const map = new Map(dailyRows.map((r) => [r.d, r]));
  const days = diffDays(to, from) + 1;
  const daily = Array.from({ length: days }, (_, i) => {
    const d = addDays(from, i);
    const r = map.get(d);
    return { date: d, revenue: r ? Number(r.revenue) : 0, count: r ? Number(r.cnt) : 0 };
  });

  const top = await q<{ name: string; c: number; revenue: number }>(
    `SELECT x->>'name' AS name, count(*)::int AS c, coalesce(sum((x->>'price')::numeric), 0)::float8 AS revenue
     FROM bookings b, jsonb_array_elements(b.items) x
     WHERE b.status = 'done' AND b.start_at >= $1 AND b.start_at < $2
     GROUP BY 1 ORDER BY revenue DESC, c DESC LIMIT 6`,
    [a, b],
  );

  const nc = await one<{ c: number }>(
    `SELECT count(*)::int AS c FROM (
       SELECT coalesce(user_id::text, client_phone) AS k, min(start_at) AS f
       FROM bookings WHERE status NOT IN ('expired', 'awaiting_payment') GROUP BY 1
     ) t WHERE f >= $1 AND f < $2`,
    [a, b],
  );

  const classes = await q<{ car_class: string; c: number }>(
    `SELECT car_class, count(*)::int AS c FROM bookings
     WHERE start_at >= $1 AND start_at < $2 AND status NOT IN ('expired', 'awaiting_payment', 'cancelled')
     GROUP BY 1 ORDER BY 2 DESC`,
    [a, b],
  );

  const rv = await one<{ avg: number | null; c: number }>(
    `SELECT avg(rating)::float8 AS avg, count(*)::int AS c FROM reviews WHERE created_at >= $1 AND created_at < $2`,
    [a, b],
  );

  const revenue = Number(k?.revenue || 0);
  const done = Number(k?.done || 0);
  return {
    from,
    to,
    kpi: {
      revenue,
      done,
      bookings: Number(k?.bookings || 0),
      cancelled: Number(k?.cancelled || 0),
      noShow: Number(k?.no_show || 0),
      upcoming: Number(k?.upcoming || 0),
      expected: Number(k?.expected || 0),
      deposits: Number(k?.deposits || 0),
      fromApp: Number(k?.from_app || 0),
      avgCheck: done ? Math.round(revenue / done) : 0,
      newClients: Number(nc?.c || 0),
      rating: rv?.avg ? Math.round(rv.avg * 10) / 10 : 0,
      reviews: Number(rv?.c || 0),
    },
    daily,
    top: top.map((t) => ({ name: t.name, count: Number(t.c), revenue: Number(t.revenue) })),
    classes: classes.map((c) => ({ key: c.car_class, count: Number(c.c) })),
  };
}

export async function dashboard() {
  const today = todayStr();
  const t0 = new Date(toUtcMs(today)).toISOString();
  const t1 = new Date(toUtcMs(addDays(today, 1))).toISOString();
  const t2 = new Date(toUtcMs(addDays(today, 2))).toISOString();
  const m0 = new Date(toUtcMs(today.slice(0, 8) + '01')).toISOString();
  const r = await one(
    `SELECT
       count(*) FILTER (WHERE status = 'payment_review')::int AS payments,
       count(*) FILTER (WHERE status = 'pending')::int AS pending,
       count(*) FILTER (WHERE deposit_status = 'refund_due')::int AS refunds,
       count(*) FILTER (WHERE start_at >= $1 AND start_at < $2 AND status IN ('confirmed', 'in_progress', 'pending', 'payment_review', 'done'))::int AS today,
       count(*) FILTER (WHERE start_at >= $2 AND start_at < $3 AND status IN ('confirmed', 'pending', 'payment_review'))::int AS tomorrow,
       count(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
       coalesce(sum(total) FILTER (WHERE status = 'done' AND start_at >= $4), 0)::float8 AS month_revenue,
       count(*) FILTER (WHERE status = 'done' AND start_at >= $4)::int AS month_done
     FROM bookings`,
    [t0, t1, t2, m0],
  );
  return {
    payments: Number(r?.payments || 0),
    pending: Number(r?.pending || 0),
    refunds: Number(r?.refunds || 0),
    today: Number(r?.today || 0),
    tomorrow: Number(r?.tomorrow || 0),
    inProgress: Number(r?.in_progress || 0),
    monthRevenue: Number(r?.month_revenue || 0),
    monthDone: Number(r?.month_done || 0),
  };
}

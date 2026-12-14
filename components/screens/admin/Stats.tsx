'use client';
// Statistika: dataviz qoidalari — bitta seriya = bitta rang (--chart-1), ingichka ustunlar,
// 2px oraliq, yumshoq to'r chiziqlari, tanlab yozilgan qiymatlar, har bir ustunda tooltip va jadval ko'rinishi.
import { ArrowDownRight, ArrowUpRight, Table2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useApp } from '@/components/ctx';
import { Page } from '@/components/nav';
import { Skeleton, cx } from '@/components/ui/base';
import { Segmented } from '@/components/ui/form';
import { useApi } from '@/lib/client/api';
import { haptic } from '@/lib/client/tg';
import { fmtCompact, fmtMoney, fmtNum, fmtRating } from '@/lib/shared/money';
import { addDays, diffDays, fmtDate, fmtDateShort, todayStr } from '@/lib/shared/time';

interface StatsResp {
  from: string;
  to: string;
  kpi: {
    revenue: number;
    done: number;
    bookings: number;
    cancelled: number;
    noShow: number;
    upcoming: number;
    expected: number;
    deposits: number;
    fromApp: number;
    avgCheck: number;
    newClients: number;
    rating: number;
    reviews: number;
  };
  daily: { date: string; revenue: number; count: number }[];
  top: { name: string; count: number; revenue: number }[];
  classes: { key: string; count: number }[];
}

type Period = '7' | '30' | 'month' | '90';

function range(p: Period): { from: string; to: string; label: string } {
  const to = todayStr();
  if (p === 'month') return { from: to.slice(0, 8) + '01', to, label: 'oyning shu kunlariga' };
  const n = Number(p);
  return { from: addDays(to, -(n - 1)), to, label: `oldingi ${n} kunga` };
}

function prevRange(from: string, to: string) {
  const len = diffDays(to, from) + 1;
  const pTo = addDays(from, -1);
  return { from: addDays(pTo, -(len - 1)), to: pTo };
}

export function AdminStats() {
  const app = useApp();
  const [period, setPeriod] = useState<Period>('30');
  const r = range(period);
  const pr = prevRange(r.from, r.to);
  const { data, isValidating } = useApi<StatsResp>(`/admin/stats?from=${r.from}&to=${r.to}`);
  const { data: prev } = useApi<StatsResp>(`/admin/stats?from=${pr.from}&to=${pr.to}`);
  const k = data?.kpi;
  const p = prev?.kpi;

  return (
    <Page title="Statistika">
      {/* Filtr — hamma narsadan yuqorida, bitta qatorda */}
      <Segmented<Period>
        value={period}
        onChange={setPeriod}
        options={[
          { value: '7', label: '7 kun' },
          { value: '30', label: '30 kun' },
          { value: 'month', label: 'Shu oy' },
          { value: '90', label: '90 kun' },
        ]}
      />
      {!data || !k ? (
        <div className="mt-5 space-y-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-56" />
        </div>
      ) : (
        <div className={cx('mt-5 space-y-3 transition-opacity', isValidating && 'opacity-60')}>
          {/* Asosiy raqam */}
          <div className="card p-5">
            <div className="text-[13px] font-semibold text-muted">Tushum</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[48px] font-bold leading-none tracking-tight">{k.revenue >= 1000 ? fmtCompact(k.revenue) : fmtNum(k.revenue)}</span>
              <span className="text-[16px] font-semibold text-muted">so&apos;m</span>
            </div>
            <Delta cur={k.revenue} prev={p?.revenue} label={r.label} />
            <div className="mt-3 border-t border-line pt-3 text-[12.5px] leading-relaxed text-muted">
              Bajarilgan ishlar bo&apos;yicha · {fmtDate(data.from, false)} – {fmtDate(data.to, false)}
              {k.expected > 0 && (
                <>
                  <br />
                  Oldinda kutilayotgan: <b className="text-text">{fmtMoney(k.expected)}</b> ({k.upcoming} ta yozuv)
                </>
              )}
            </div>
          </div>

          {/* KPI */}
          <div className="grid grid-cols-2 gap-2.5">
            <Tile label="Bajarilgan ishlar" value={fmtNum(k.done)} delta={<Delta cur={k.done} prev={p?.done} small />} />
            <Tile label="O'rtacha chek" value={k.avgCheck ? fmtCompact(k.avgCheck) : '—'} hint={k.avgCheck ? "so'm" : undefined} />
            <Tile label="Yozuvlar" value={fmtNum(k.bookings)} delta={<Delta cur={k.bookings} prev={p?.bookings} small />} />
            <Tile label="Yangi mijozlar" value={fmtNum(k.newClients)} delta={<Delta cur={k.newClients} prev={p?.newClients} small />} />
            <Tile label="Bekor / kelmadi" value={`${k.cancelled} / ${k.noShow}`} hint={k.bookings ? `${Math.round(((k.cancelled + k.noShow) / k.bookings) * 100)}% yozuvlardan` : undefined} />
            <Tile label="Olingan zakalatlar" value={k.deposits ? fmtCompact(k.deposits) : '0'} hint="so'm" />
            <Tile label="Ilova orqali" value={k.bookings ? `${Math.round((k.fromApp / k.bookings) * 100)}%` : '—'} hint={`${k.fromApp} ta yozuv`} />
            <Tile label="Reyting" value={k.rating ? fmtRating(k.rating) : '—'} hint={`${k.reviews} ta sharh`} />
          </div>

          <DailyChart daily={data.daily} />

          {data.top.length > 0 && (
            <div className="card p-4">
              <div className="text-[15px] font-bold">Eng ko&apos;p daromad keltirgan xizmatlar</div>
              <div className="mb-3 text-[12.5px] text-muted">Bajarilgan ishlar tushumi, so&apos;m</div>
              <MeterList rows={data.top.map((t) => ({ key: t.name, name: t.name, value: t.revenue, detail: `${t.count} marta` }))} fmt={fmtCompact} />
            </div>
          )}

          {data.classes.length > 0 && (
            <div className="card p-4">
              <div className="text-[15px] font-bold">Mashina turlari</div>
              <div className="mb-3 text-[12.5px] text-muted">Yozuvlar soni</div>
              <MeterList
                rows={data.classes.map((c) => ({
                  key: c.key,
                  name: app.settings.carClasses.find((x) => x.key === c.key)?.name || c.key,
                  value: c.count,
                  detail: k.bookings ? `${Math.round((c.count / Math.max(1, data.classes.reduce((a, x) => a + x.count, 0))) * 100)}%` : '',
                }))}
                fmt={(v) => fmtNum(v)}
              />
            </div>
          )}
        </div>
      )}
    </Page>
  );
}

function Delta({ cur, prev, label, small }: { cur: number; prev?: number; label?: string; small?: boolean }) {
  if (prev === undefined || prev === 0) return null;
  const pct = Math.round(((cur - prev) / prev) * 100);
  if (!isFinite(pct)) return null;
  const up = pct >= 0;
  const I = up ? ArrowUpRight : ArrowDownRight;
  return (
    <div className={cx('flex items-center gap-1 font-semibold', small ? 'mt-1 text-[11.5px]' : 'mt-2 text-[13px]', up ? 'text-success' : 'text-danger')}>
      <I className={small ? 'size-3.5' : 'size-4'} />
      <span>
        {up ? '+' : '−'}
        {Math.abs(pct)}%
      </span>
      {label && <span className="font-medium text-muted">{label} nisbatan</span>}
    </div>
  );
}

function Tile({ label, value, hint, delta }: { label: string; value: string; hint?: string; delta?: React.ReactNode }) {
  return (
    <div className="card p-4">
      <div className="text-[12.5px] font-medium text-muted">{label}</div>
      <div className="mt-1.5 text-[22px] font-bold leading-tight tracking-tight">{value}</div>
      {hint && <div className="mt-0.5 text-[12px] text-faint">{hint}</div>}
      {delta}
    </div>
  );
}

// ---------- Kunlik ustunli grafik (bitta o'q, bitta seriya) ----------

function niceStep(raw: number) {
  if (raw <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return m * pow;
}

function DailyChart({ daily }: { daily: StatsResp['daily'] }) {
  const [measure, setMeasure] = useState<'revenue' | 'count'>('revenue');
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const plotRef = useRef<HTMLDivElement>(null);
  const vals = daily.map((d) => (measure === 'revenue' ? d.revenue : d.count));
  const max = Math.max(0, ...vals);
  const isInt = measure === 'count';
  const step = isInt ? Math.max(1, Math.ceil(niceStep(max / 3))) : niceStep(max / 3);
  const top = max > 0 ? Math.ceil(max / step) * step : isInt ? 3 : 3_000_000;
  const ticks = useMemo(() => {
    const t: number[] = [];
    for (let v = 0; v <= top + 1e-9; v += max > 0 ? step : top / 3) t.push(v);
    return t;
  }, [top, step, max]);
  const fmtTick = (v: number) => (isInt ? fmtNum(v) : v === 0 ? '0' : fmtCompact(v));
  const fmtVal = (v: number) => (isInt ? `${fmtNum(v)} ta yozuv` : fmtMoney(v));
  const maxIdx = max > 0 ? vals.indexOf(max) : -1;
  const H = 168;
  const n = daily.length;
  const labelIdx = n <= 8 ? daily.map((_, i) => i) : [0, Math.floor((n - 1) / 2), n - 1];

  const pick = (clientX: number) => {
    const el = plotRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const i = Math.max(0, Math.min(n - 1, Math.floor(((clientX - rect.left) / rect.width) * n)));
    if (i !== active) haptic.select();
    setActive(i);
  };

  const a = active !== null ? daily[active] : null;
  const aVal = active !== null ? vals[active] : 0;

  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[15px] font-bold">{measure === 'revenue' ? 'Kunlik tushum' : 'Kunlik yozuvlar'}</div>
          <div className="text-[12.5px] text-muted">{measure === 'revenue' ? "Bajarilgan ishlar, so'm" : 'Bekor qilinmagan yozuvlar'}</div>
        </div>
        <button
          onClick={() => setTable((v) => !v)}
          className={cx('tap flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold', table ? 'bg-text text-bg' : 'bg-surface-2 text-muted hairline')}
        >
          <Table2 className="size-3.5" /> Jadval
        </button>
      </div>
      <Segmented
        size="sm"
        className="mt-3"
        value={measure}
        onChange={(v) => {
          setMeasure(v);
          setActive(null);
        }}
        options={[
          { value: 'revenue', label: 'Tushum' },
          { value: 'count', label: 'Yozuvlar' },
        ]}
      />

      {table ? (
        <div className="mt-3 max-h-[320px] overflow-y-auto rounded-xl hairline">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 bg-surface-2 text-left text-muted">
              <tr>
                <th className="px-3 py-2 font-semibold">Sana</th>
                <th className="px-3 py-2 text-right font-semibold">Tushum</th>
                <th className="px-3 py-2 text-right font-semibold">Yozuvlar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[...daily].reverse().map((d) => (
                <tr key={d.date}>
                  <td className="px-3 py-2">{fmtDateShort(d.date)}</td>
                  <td className="px-3 py-2 text-right tabular">{fmtNum(d.revenue)}</td>
                  <td className="px-3 py-2 text-right tabular">{d.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative mt-4 select-none" style={{ height: H + 26 }}>
          {/* To'r chiziqlari va o'q yozuvlari */}
          {ticks.map((t) => (
            <div key={t} className="pointer-events-none absolute left-0 right-0" style={{ bottom: 26 + (t / top) * H }}>
              <div className={cx('ml-11 h-px', t === 0 ? 'bg-white/16' : 'bg-white/[0.06]')} />
              <span className="absolute left-0 w-10 -translate-y-1/2 text-right text-[10.5px] font-medium tabular text-muted" style={{ top: 0 }}>
                {fmtTick(t)}
              </span>
            </div>
          ))}
          {/* Ustunlar */}
          <div
            ref={plotRef}
            className="absolute bottom-[26px] left-11 right-0 flex items-end gap-[2px]"
            style={{ height: H, touchAction: 'pan-y' }}
            onPointerDown={(e) => pick(e.clientX)}
            onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && pick(e.clientX)}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
            role="list"
            aria-label={measure === 'revenue' ? 'Kunlik tushum' : 'Kunlik yozuvlar'}
          >
            {daily.map((d, i) => {
              const v = vals[i];
              const h = top > 0 ? (v / top) * 100 : 0;
              return (
                <button
                  key={d.date}
                  role="listitem"
                  aria-label={`${fmtDate(d.date, false)}: ${fmtVal(v)}`}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="relative flex h-full min-w-0 flex-1 items-end justify-center outline-none"
                >
                  {v > 0 && (
                    <div
                      className="w-full max-w-[24px] rounded-t-[4px] transition-[filter,opacity] duration-150"
                      style={{
                        height: `${h}%`,
                        background: 'var(--chart-1)',
                        opacity: active === null || active === i ? 1 : 0.45,
                        filter: active === i ? 'brightness(1.15)' : undefined,
                      }}
                    />
                  )}
                  {i === maxIdx && active === null && (
                    <span
                      className={cx(
                        'pointer-events-none absolute whitespace-nowrap text-[11px] font-bold text-text',
                        i < n * 0.2 ? 'left-0' : i > n * 0.8 ? 'right-0' : 'left-1/2 -translate-x-1/2',
                      )}
                      style={{ bottom: `calc(${h}% + 4px)` }}
                    >
                      {isInt ? fmtNum(v) : fmtCompact(v)}
                    </span>
                  )}
                </button>
              );
            })}
            {a && (
              <div
                className="pointer-events-none absolute -top-2 z-10 rounded-xl bg-[#1d1d23] px-3 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.5)] ring-1 ring-white/10"
                style={{
                  left: `${((active! + 0.5) / n) * 100}%`,
                  transform: `translateX(${active! < n * 0.25 ? '-12px' : active! > n * 0.75 ? 'calc(-100% + 12px)' : '-50%'})`,
                }}
              >
                <div className="whitespace-nowrap text-[14px] font-bold">{isInt ? `${fmtNum(aVal)} ta` : fmtMoney(aVal)}</div>
                <div className="whitespace-nowrap text-[11.5px] text-muted">{fmtDate(a.date)}</div>
              </div>
            )}
          </div>
          {max === 0 && (
            <div className="pointer-events-none absolute left-11 right-0 grid place-items-center text-center text-[13px] font-medium text-muted" style={{ bottom: 26, height: H }}>
              <span className="rounded-full bg-surface-2 px-3.5 py-1.5 hairline">
                {measure === 'revenue' ? "Bu davrda bajarilgan ishlar yo'q" : "Bu davrda yozuvlar yo'q"}
              </span>
            </div>
          )}
          {/* Sana yozuvlari */}
          <div className="pointer-events-none absolute bottom-0 left-11 right-0 h-5">
            {labelIdx.map((i) => (
              <span
                key={i}
                className={cx(
                  'absolute top-1 whitespace-nowrap text-[10.5px] font-medium text-muted',
                  i === 0 ? 'left-0' : i === n - 1 ? 'right-0' : '-translate-x-1/2',
                )}
                style={i !== 0 && i !== n - 1 ? { left: `${((i + 0.5) / n) * 100}%` } : undefined}
              >
                {fmtDateShort(daily[i].date)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Tartiblangan gorizontal ustunlar (bitta rang) ----------

function MeterList({ rows, fmt }: { rows: { key: string; name: string; value: number; detail?: string }[]; fmt: (v: number) => string }) {
  const [open, setOpen] = useState<string | null>(null);
  const max = Math.max(1, ...rows.map((r) => r.value));
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  return (
    <div className="space-y-3">
      {sorted.map((r) => (
        <button
          key={r.key}
          onClick={() => setOpen(open === r.key ? null : r.key)}
          className="tap block w-full text-left"
          aria-label={`${r.name}: ${fmt(r.value)}${r.detail ? `, ${r.detail}` : ''}`}
        >
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-[13.5px] font-semibold">{r.name}</span>
            <span className="shrink-0 text-[13px] font-bold tabular">{fmt(r.value)}</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: 'var(--chart-1)' }} />
          </div>
          {open === r.key && r.detail && <div className="mt-1 text-[12px] text-muted">{r.detail}</div>}
        </button>
      ))}
    </div>
  );
}

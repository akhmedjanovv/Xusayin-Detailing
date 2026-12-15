'use client';
// Kirim-chiqim hisoboti (faqat egasi uchun).
// Kirim: bajarilgan ishlar va ushlab qolingan zakalatlar avtomatik, boshqa kirim va chiqimlar qo'lda.
// Grafik: bitta o'q, kirim yuqoriga, chiqim pastga. Ranglar dataviz validatoridan o'tgan juftlik
// (to'q karta foni #131317): kirim #00a888, chiqim #e76624. Yozuvlar matn ranglarida, rang — faqat belgida.
import {
  ArrowDown, ArrowDownRight, ArrowUp, ArrowUpRight, Building2, CalendarDays, Car, ChartColumn, ChevronLeft, ChevronRight, Coffee, Droplets, Ellipsis,
  FlaskConical, Fuel, Gift, Hammer, Landmark, Megaphone, Package, Plus, ReceiptText, Settings2, ShieldCheck, Shirt, ShoppingCart, Smartphone,
  Sparkles, Table2, Tag, Trash2, TrendingDown, Users, Wallet, Wrench, Zap, type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Page, useMainButton, useNav } from '@/components/nav';
import { Badge, Button, Chip, Empty, Group, IconButton, Row, SectionTitle, Skeleton, cx } from '@/components/ui/base';
import { Field, Input, MoneyInput, Segmented } from '@/components/ui/form';
import { Sheet, confirmDialog, toast } from '@/components/ui/overlay';
import { api, errMsg, refresh, useApi } from '@/lib/client/api';
import { haptic } from '@/lib/client/tg';
import { fmtCompact, fmtMoney, fmtNum } from '@/lib/shared/money';
import { MONTHS, MONTHS_SHORT, addDays, fmtDate, fmtDateShort, relDay, todayStr } from '@/lib/shared/time';
import type { FinCategory, FinKind, FinReport, FinRow } from '@/lib/shared/types';

const IN = '#00a888';
const OUT = '#e76624';

export const FIN_ICON: Record<string, LucideIcon> = {
  package: Package,
  flask: FlaskConical,
  users: Users,
  building: Building2,
  zap: Zap,
  wrench: Wrench,
  megaphone: Megaphone,
  landmark: Landmark,
  fuel: Fuel,
  car: Car,
  droplets: Droplets,
  sparkles: Sparkles,
  cart: ShoppingCart,
  wallet: Wallet,
  receipt: ReceiptText,
  phone: Smartphone,
  coffee: Coffee,
  shirt: Shirt,
  hammer: Hammer,
  gift: Gift,
  tag: Tag,
  ellipsis: Ellipsis,
  shield: ShieldCheck,
};
/** Bo'lim uchun tanlanadigan belgilar (server ro'yxati bilan bir xil) */
const PICKABLE = Object.keys(FIN_ICON).filter((k) => k !== 'shield');

function FinIcon({ name, className }: { name: string; className?: string }) {
  const I = FIN_ICON[name] || Tag;
  return <I className={className} strokeWidth={1.9} />;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const signed = (n: number, f: (v: number) => string = fmtNum) => (n < 0 ? '−' : '') + f(Math.abs(n));
const compact = (n: number) => (Math.abs(n) >= 1000 ? fmtCompact(Math.abs(n)) : fmtNum(Math.abs(n)));

function periodLabel(unit: 'month' | 'year', at: string, short = false) {
  if (unit === 'year') return `${at}-yil`;
  const [y, m] = at.split('-').map(Number);
  return `${cap((short ? MONTHS_SHORT : MONTHS)[m - 1])} ${y}`;
}

function shiftPeriod(unit: 'month' | 'year', at: string, d: number) {
  if (unit === 'year') return String(Number(at) + d);
  const [y, m] = at.split('-').map(Number);
  const t = y * 12 + (m - 1) + d;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

// ===================== Asosiy ekran =====================

export function AdminFinance() {
  const nav = useNav();
  const today = todayStr();
  const [unit, setUnit] = useState<'month' | 'year'>('month');
  const [at, setAt] = useState(today.slice(0, 7));
  const [filter, setFilter] = useState<'all' | FinKind>('all');
  const [sheet, setSheet] = useState<{ open: boolean; kind: FinKind; row?: FinRow }>({ open: false, kind: 'expense' });
  const { data, isValidating } = useApi<FinReport>(`/admin/finance?unit=${unit}&at=${at}`);
  const { data: cats } = useApi<{ items: FinCategory[] }>('/admin/finance/categories');
  const current = unit === 'year' ? today.slice(0, 4) : today.slice(0, 7);
  const canNext = at < current;

  useMainButton({ text: "Chiqim qo'shish", onClick: () => setSheet({ open: true, kind: 'expense' }) });

  const changeUnit = (u: 'month' | 'year') => {
    if (u === unit) return;
    setUnit(u);
    if (u === 'year') setAt(at.slice(0, 4));
    else setAt(at === today.slice(0, 4) ? today.slice(0, 7) : `${at}-12`);
  };

  const r = data;

  return (
    <Page
      title="Kirim-chiqim"
      subtitle="Umumiy hisob, foyda va xarajatlar"
      right={
        <IconButton label="Bo'limlar" onClick={() => nav.push('a-finance-cats', {})}>
          <Settings2 className="size-[18px]" />
        </IconButton>
      }
    >
      {/* Filtr — bitta qatorda, hamma narsadan yuqorida */}
      <div className="flex items-stretch gap-2">
        <Segmented<'month' | 'year'>
          className="w-[100px] shrink-0 min-[360px]:w-[124px]"
          value={unit}
          onChange={changeUnit}
          options={[
            { value: 'month', label: 'Oy' },
            { value: 'year', label: 'Yil' },
          ]}
        />
        <div className="flex min-w-0 flex-1 items-center justify-between rounded-2xl bg-surface-2 p-1 hairline">
          <button
            aria-label="Oldingi davr"
            onClick={() => {
              haptic.select();
              setAt(shiftPeriod(unit, at, -1));
            }}
            className="tap grid size-9 place-items-center rounded-xl text-muted min-[360px]:size-10"
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            onClick={() => at !== current && setAt(current)}
            className="min-w-0 truncate px-1 text-[14.5px] font-bold"
            aria-label={`Davr: ${periodLabel(unit, at)}`}
          >
            {/* Tor ekranda oy nomi qisqa: «Dek 2026» */}
            <span className="min-[360px]:hidden">{periodLabel(unit, at, true)}</span>
            <span className="hidden min-[360px]:inline">{periodLabel(unit, at)}</span>
          </button>
          <button
            aria-label="Keyingi davr"
            disabled={!canNext}
            onClick={() => {
              haptic.select();
              setAt(shiftPeriod(unit, at, 1));
            }}
            className="tap grid size-9 place-items-center rounded-xl text-muted disabled:opacity-25 min-[360px]:size-10"
          >
            <ChevronRight className="size-5" />
          </button>
        </div>
      </div>

      {!r ? (
        <div className="mt-4 space-y-3">
          <Skeleton className="h-48" />
          <Skeleton className="h-16" />
          <Skeleton className="h-64" />
        </div>
      ) : (
        <div className={cx('mt-4 space-y-3 transition-opacity', isValidating && 'opacity-60')}>
          <Hero r={r} />
          <AllTime r={r} />
          <CashflowChart r={r} today={today} />
          {r.expenseByCategory.length > 0 && (
            <div className="card p-4">
              <div className="text-[15px] font-bold">Chiqimlar bo&apos;limlar bo&apos;yicha</div>
              <div className="mb-3 text-[12.5px] text-muted">Jami {fmtMoney(r.totals.expense)}</div>
              <Bars rows={r.expenseByCategory.map((c) => ({ key: `${c.id}`, name: c.name, icon: c.icon, amount: c.amount, count: c.count }))} color={OUT} total={r.totals.expense} unitWord="ta chiqim" />
            </div>
          )}
          {r.incomeBySource.length > 0 && (
            <div className="card p-4">
              <div className="text-[15px] font-bold">Kirim manbalari</div>
              <div className="mb-3 text-[12.5px] text-muted">Xizmatlar va zakalatlar avtomatik hisoblanadi</div>
              <Bars
                rows={r.incomeBySource.map((c) => ({ key: c.key, name: c.name, icon: c.icon, amount: c.amount, count: c.count }))}
                color={IN}
                total={r.totals.income}
                unitWord="ta"
              />
            </div>
          )}

          <section className="pt-4">
            <SectionTitle>Amaliyotlar</SectionTitle>
            <div className="mb-3 flex gap-2">
              <Chip active={filter === 'all'} onClick={() => setFilter('all')}>
                Hammasi
              </Chip>
              <Chip active={filter === 'income'} onClick={() => setFilter('income')}>
                Kirim
              </Chip>
              <Chip active={filter === 'expense'} onClick={() => setFilter('expense')}>
                Chiqim
              </Chip>
            </div>
            <RowsList
              key={`${unit}-${at}-${filter}`}
              rows={filter === 'all' ? r.rows : r.rows.filter((x) => x.kind === filter)}
              truncated={r.truncated}
              onOpen={(x) => {
                if (x.source === 'entry') setSheet({ open: true, kind: x.kind, row: x });
                else if (x.bookingId) nav.push('a-booking', { id: x.bookingId });
              }}
            />
          </section>
        </div>
      )}

      <EntrySheet
        state={sheet}
        cats={cats?.items}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
      />
    </Page>
  );
}

// ---------- Asosiy raqamlar ----------

function compareLabel(r: FinReport) {
  const what = r.unit === 'year' ? 'yil' : 'oy';
  return r.compare.partial ? `o'tgan ${what}ning shu davriga nisbatan` : `o'tgan ${what}ga nisbatan`;
}

function Hero({ r }: { r: FinReport }) {
  const t = r.totals;
  const p = r.prev;
  const hasPrev = p.income > 0 || p.expense > 0;
  const diff = t.net - p.net;
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[13px] font-semibold text-muted">Sof foyda</div>
        {t.net < 0 && (
          <Badge tone="red">
            <TrendingDown className="size-3.5" /> Zarar
          </Badge>
        )}
      </div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-[48px] font-bold leading-none tracking-tight">{signed(t.net, compact)}</span>
        <span className="text-[16px] font-semibold text-muted">so&apos;m</span>
      </div>
      {hasPrev && (
        <div className={cx('mt-2 flex flex-wrap items-center gap-x-1 text-[13px] font-semibold', diff >= 0 ? 'text-success' : 'text-danger')}>
          {diff >= 0 ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}
          <span>
            {diff >= 0 ? '+' : '−'}
            {compact(diff)} so&apos;m
          </span>
          <span className="font-medium text-muted">{compareLabel(r)}</span>
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4">
        <Figure color={IN} label="Kirim" value={t.income} prev={hasPrev ? p.income : undefined} upGood />
        <Figure color={OUT} label="Chiqim" value={t.expense} prev={hasPrev ? p.expense : undefined} upGood={false} />
      </div>
      <div className="mt-3 text-[12px] text-faint">
        {fmtDate(r.from, false)} – {fmtDate(r.to, false)}
      </div>
    </div>
  );
}

function Figure({ color, label, value, prev, upGood }: { color: string; label: string; value: number; prev?: number; upGood: boolean }) {
  let delta: React.ReactNode = null;
  if (prev !== undefined && prev > 0) {
    const pct = Math.round(((value - prev) / prev) * 100);
    const good = pct >= 0 === upGood;
    const I = pct >= 0 ? ArrowUpRight : ArrowDownRight;
    delta = (
      <div className={cx('mt-0.5 flex items-center gap-0.5 text-[11.5px] font-semibold', pct === 0 ? 'text-muted' : good ? 'text-success' : 'text-danger')}>
        <I className="size-3.5" />
        {pct >= 0 ? '+' : '−'}
        {Math.abs(pct)}%
      </div>
    );
  }
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-muted">
        <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
        {label}
      </div>
      <div className="mt-1 truncate text-[19px] font-bold tracking-tight">{fmtNum(value)}</div>
      {delta}
    </div>
  );
}

function AllTime({ r }: { r: FinReport }) {
  const a = r.allTime;
  return (
    <div className="card flex items-center gap-3 p-4">
      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-3 text-accent">
        <Landmark className="size-[18px]" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[14.5px] font-semibold">Umumiy hisob</div>
        <div className="text-[12px] leading-snug text-muted">
          Barcha vaqt: kirim {compact(a.income)} · chiqim {compact(a.expense)}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className="text-[16px] font-bold">{signed(a.net, compact)}</div>
        <div className="text-[11.5px] text-faint">so&apos;m</div>
      </div>
    </div>
  );
}

// ---------- Kirim / chiqim grafigi (bitta o'q, nol chizig'idan yuqoriga va pastga) ----------

function niceStep(raw: number) {
  if (raw <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return m * pow;
}

function bucketLabel(r: FinReport, key: string, long = true) {
  if (r.unit === 'year') {
    const m = Number(key.slice(5, 7));
    return long ? `${cap(MONTHS[m - 1])} ${key.slice(0, 4)}` : MONTHS_SHORT[m - 1];
  }
  return long ? fmtDate(key) : fmtDateShort(key);
}

function CashflowChart({ r, today }: { r: FinReport; today: string }) {
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const plotRef = useRef<HTMLDivElement>(null);
  const b = r.buckets;
  const n = b.length;
  const incMax = Math.max(0, ...b.map((x) => x.income));
  const expMax = Math.max(0, ...b.map((x) => x.expense));
  const empty = incMax === 0 && expMax === 0;
  const step = niceStep(Math.max(incMax, expMax) / 4);
  const top = incMax > 0 ? Math.ceil(incMax / step) * step : step;
  const bot = expMax > 0 ? Math.ceil(expMax / step) * step : step;
  const R = top + bot;
  const H = 196;
  const zero = (bot / R) * 100; // nol chizig'i pastdan, %
  const ticks = useMemo(() => {
    const t: number[] = [];
    for (let v = -bot; v <= top + step / 1000; v += step) t.push(Math.round(v));
    return t;
  }, [top, bot, step]);
  const maxInc = incMax > 0 ? b.findIndex((x) => x.income === incMax) : -1;
  const maxExp = expMax > 0 ? b.findIndex((x) => x.expense === expMax) : -1;
  const labelIdx = r.unit === 'year' ? b.map((_, i) => i) : b.map((_, i) => i).filter((i) => i % 7 === 0);
  const cutoff = r.unit === 'year' ? today.slice(0, 7) : today;
  // Jadvalda faqat harakat bo'lgan kunlar/oylar, eng yangisi tepada
  const tableRows = b.filter((x) => x.key <= cutoff && (x.income > 0 || x.expense > 0)).reverse();

  const pick = (clientX: number) => {
    const el = plotRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const i = Math.max(0, Math.min(n - 1, Math.floor(((clientX - rect.left) / rect.width) * n)));
    if (i !== active) haptic.select();
    setActive(i);
  };

  const a = active !== null ? b[active] : null;
  const edge = (i: number) => (i < n * 0.2 ? 'left-0' : i > n * 0.8 ? 'right-0' : 'left-1/2 -translate-x-1/2');

  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[15px] font-bold">Kirim va chiqim</div>
          <div className="text-[12.5px] text-muted">{r.unit === 'year' ? "Oylar bo'yicha, so'm" : "Kunlar bo'yicha, so'm"}</div>
        </div>
        <button
          onClick={() => setTable((v) => !v)}
          className="tap flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-[12.5px] font-semibold text-muted hairline"
        >
          {table ? <ChartColumn className="size-3.5" /> : <Table2 className="size-3.5" />}
          {table ? 'Grafik' : 'Jadval'}
        </button>
      </div>
      {/* Legenda: belgi + nom (rang yolg'iz o'zi ma'no tashimaydi) */}
      <div className="mt-2.5 flex items-center gap-4 text-[12.5px] font-semibold text-muted">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: IN }} />
          <ArrowUp className="-mx-0.5 size-3" /> Kirim
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: OUT }} />
          <ArrowDown className="-mx-0.5 size-3" /> Chiqim
        </span>
      </div>

      {table && tableRows.length === 0 ? (
        <div className="mt-3 rounded-xl bg-surface-2 px-4 py-6 text-center text-[13px] font-medium text-muted hairline">Bu davrda kirim va chiqim yo&apos;q</div>
      ) : table ? (
        <div className="mt-3 max-h-[340px] overflow-y-auto rounded-xl hairline">
          <table className="w-full text-[12.5px]">
            <thead className="sticky top-0 bg-surface-2 text-left text-muted">
              <tr>
                <th className="px-3 py-2 font-semibold">{r.unit === 'year' ? 'Oy' : 'Sana'}</th>
                <th className="px-2 py-2 text-right font-semibold">Kirim</th>
                <th className="px-2 py-2 text-right font-semibold">Chiqim</th>
                <th className="px-3 py-2 text-right font-semibold">Foyda</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {tableRows.map((x) => (
                  <tr key={x.key}>
                    <td className="whitespace-nowrap px-3 py-2">{r.unit === 'year' ? cap(MONTHS[Number(x.key.slice(5, 7)) - 1]) : bucketLabel(r, x.key, false)}</td>
                    <td className="px-2 py-2 text-right tabular">{fmtNum(x.income)}</td>
                    <td className="px-2 py-2 text-right tabular">{fmtNum(x.expense)}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular">{signed(x.income - x.expense)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative mt-4 select-none" style={{ height: H + 26 }}>
          {/* To'r chiziqlari va o'q yozuvlari (chiqim tomoni ham musbat summa bilan) */}
          {ticks.map((t) => (
            <div key={t} className="pointer-events-none absolute left-0 right-0" style={{ bottom: 26 + ((t + bot) / R) * H }}>
              <div className={cx('ml-11 h-px', t === 0 ? 'bg-white/20' : 'bg-white/[0.06]')} />
              <span className="absolute left-0 w-10 -translate-y-1/2 text-right text-[10.5px] font-medium tabular text-muted" style={{ top: 0 }}>
                {t === 0 ? '0' : fmtCompact(Math.abs(t))}
              </span>
            </div>
          ))}
          <div
            ref={plotRef}
            className="absolute bottom-[26px] left-11 right-0 flex gap-[2px]"
            style={{ height: H, touchAction: 'pan-y' }}
            onPointerDown={(e) => pick(e.clientX)}
            onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && pick(e.clientX)}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
            role="list"
            aria-label="Kirim va chiqim grafigi"
          >
            {b.map((x, i) => {
              const dim = active !== null && active !== i ? 0.4 : 1;
              const ih = (x.income / R) * 100;
              const eh = (x.expense / R) * 100;
              return (
                <button
                  key={x.key}
                  role="listitem"
                  aria-label={`${bucketLabel(r, x.key)}: kirim ${fmtMoney(x.income)}, chiqim ${fmtMoney(x.expense)}`}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="relative h-full min-w-0 flex-1 outline-none"
                >
                  {x.income > 0 && (
                    <div
                      className="absolute left-1/2 w-full max-w-[24px] -translate-x-1/2 rounded-t-[4px] transition-opacity duration-150"
                      style={{ bottom: `${zero}%`, height: `max(2px, ${ih}%)`, background: IN, opacity: dim }}
                    />
                  )}
                  {x.expense > 0 && (
                    <div
                      className="absolute left-1/2 w-full max-w-[24px] -translate-x-1/2 rounded-b-[4px] transition-opacity duration-150"
                      style={{ top: `${100 - zero}%`, height: `max(2px, ${eh}%)`, background: OUT, opacity: dim }}
                    />
                  )}
                  {active === null && i === maxInc && (
                    <span className={cx('pointer-events-none absolute whitespace-nowrap text-[11px] font-bold text-text', edge(i))} style={{ bottom: `calc(${zero + ih}% + 4px)` }}>
                      {fmtCompact(x.income)}
                    </span>
                  )}
                  {active === null && i === maxExp && (
                    <span className={cx('pointer-events-none absolute whitespace-nowrap text-[11px] font-bold text-text', edge(i))} style={{ top: `calc(${100 - zero + eh}% + 3px)` }}>
                      {fmtCompact(x.expense)}
                    </span>
                  )}
                </button>
              );
            })}
            {a && (
              <div
                className="pointer-events-none absolute -top-3 z-10 min-w-[168px] rounded-xl bg-[#1d1d23] px-3 py-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.5)] ring-1 ring-white/10"
                style={{
                  left: `${((active! + 0.5) / n) * 100}%`,
                  transform: `translateX(${active! < n * 0.3 ? '-12px' : active! > n * 0.7 ? 'calc(-100% + 12px)' : '-50%'})`,
                }}
              >
                <div className="mb-1 whitespace-nowrap text-[11.5px] font-medium text-muted">{bucketLabel(r, a.key)}</div>
                <TipRow color={IN} label="Kirim" value={a.income} />
                <TipRow color={OUT} label="Chiqim" value={a.expense} />
                <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-white/10 pt-1">
                  <span className="text-[11.5px] text-muted">Foyda</span>
                  <span className="text-[13.5px] font-bold tabular">{signed(a.income - a.expense)}</span>
                </div>
              </div>
            )}
          </div>
          {empty && (
            <div className="pointer-events-none absolute left-11 right-0 grid place-items-center text-center text-[13px] font-medium text-muted" style={{ bottom: 26, height: H }}>
              <span className="rounded-full bg-surface-2 px-3.5 py-1.5 hairline">Bu davrda kirim va chiqim yo&apos;q</span>
            </div>
          )}
          <div className="pointer-events-none absolute bottom-0 left-11 right-0 h-5">
            {labelIdx.map((i) => (
              <span
                key={i}
                className={cx(
                  'absolute top-1 whitespace-nowrap text-[10.5px] font-medium text-muted',
                  r.unit === 'year' ? '-translate-x-1/2' : i === 0 ? 'left-0' : '-translate-x-1/2',
                )}
                style={r.unit === 'year' || i !== 0 ? { left: `${((i + 0.5) / n) * 100}%` } : undefined}
              >
                {bucketLabel(r, b[i].key, false)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function TipRow({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-4 py-0.5">
      <span className="flex items-center gap-1.5 text-[11.5px] text-muted">
        <span className="h-[2px] w-2.5 rounded-full" style={{ background: color }} />
        {label}
      </span>
      <span className="text-[13.5px] font-bold tabular">{fmtNum(value)}</span>
    </div>
  );
}

// ---------- Tartiblangan gorizontal ustunlar (bitta rang) ----------

function Bars({
  rows,
  color,
  total,
  unitWord,
}: {
  rows: { key: string; name: string; icon: string; amount: number; count: number }[];
  color: string;
  total: number;
  unitWord: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const max = Math.max(1, ...rows.map((r) => r.amount));
  return (
    <div className="space-y-3.5">
      {rows.map((r) => (
        <button
          key={r.key}
          onClick={() => {
            haptic.select();
            setOpen(open === r.key ? null : r.key);
          }}
          className="tap block w-full text-left"
          aria-label={`${r.name}: ${fmtMoney(r.amount)}`}
        >
          <div className="flex items-center gap-2.5">
            <FinIcon name={r.icon} className="size-4 shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{r.name}</span>
            <span className="shrink-0 text-[13px] font-bold">{compact(r.amount)}</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full" style={{ width: `${(r.amount / max) * 100}%`, background: color }} />
          </div>
          {open === r.key && (
            <div className="mt-1 text-[12px] text-muted">
              {fmtMoney(r.amount)} · {r.count} {unitWord} · {total > 0 ? Math.round((r.amount / total) * 100) : 0}%
            </div>
          )}
        </button>
      ))}
    </div>
  );
}

// ---------- Amaliyotlar ro'yxati ----------

function RowsList({ rows, truncated, onOpen }: { rows: FinRow[]; truncated: boolean; onOpen: (r: FinRow) => void }) {
  const [limit, setLimit] = useState(80);
  const groups = useMemo(() => {
    const out: { day: string; rows: FinRow[]; net: number }[] = [];
    for (const r of rows.slice(0, limit)) {
      let g = out[out.length - 1];
      if (!g || g.day !== r.day) {
        g = { day: r.day, rows: [], net: 0 };
        out.push(g);
      }
      g.rows.push(r);
      g.net += r.kind === 'income' ? r.amount : -r.amount;
    }
    return out;
  }, [rows, limit]);

  if (!rows.length) {
    return (
      <div className="card">
        <Empty
          icon={<Wallet className="size-7" />}
          title="Bu davrda amaliyotlar yo'q"
          text="Chiqim qo'shish uchun pastdagi tugmani bosing. Xizmatlardan tushgan pul avtomatik qo'shiladi."
        />
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <div key={g.day}>
          <div className="mb-1.5 flex items-baseline justify-between px-1">
            <span className="text-[13px] font-semibold text-muted">{relDay(g.day)}</span>
            <span className="text-[12.5px] font-semibold tabular text-faint">
              {g.net >= 0 ? '+' : '−'}
              {fmtNum(Math.abs(g.net))}
            </span>
          </div>
          <Group>
            {g.rows.map((r) => (
              <button key={r.key} onClick={() => onOpen(r)} className="tap flex w-full items-center gap-3 px-4 py-3 text-left">
                <div
                  className="grid size-10 shrink-0 place-items-center rounded-xl"
                  style={{ background: `color-mix(in oklab, ${r.kind === 'income' ? IN : OUT} 16%, transparent)`, color: r.kind === 'income' ? IN : OUT }}
                >
                  <FinIcon name={r.icon} className="size-[18px]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14.5px] font-semibold">{r.title}</div>
                  <div className="truncate text-[12.5px] text-muted">
                    {r.source === 'entry' ? r.subtitle || (r.kind === 'income' ? 'Boshqa kirim' : 'Chiqim') : r.subtitle || 'Xizmat'}
                  </div>
                </div>
                <div className={cx('shrink-0 text-[14.5px] font-bold tabular', r.kind === 'income' ? 'text-success' : 'text-text')}>
                  {r.kind === 'income' ? '+' : '−'}
                  {fmtNum(r.amount)}
                </div>
              </button>
            ))}
          </Group>
        </div>
      ))}
      {rows.length > limit && (
        <Button variant="secondary" className="w-full" onClick={() => setLimit((l) => l + 80)}>
          Yana ko&apos;rsatish ({rows.length - limit})
        </Button>
      )}
      {truncated && rows.length <= limit && <div className="px-1 text-center text-[12px] text-faint">Ro&apos;yxatda oxirgi 500 tasi ko&apos;rsatildi. Jami summalar to&apos;liq hisoblangan.</div>}
    </div>
  );
}

// ---------- Kirim / chiqim qo'shish va tahrirlash ----------

function EntrySheet({
  state,
  cats,
  onClose,
}: {
  state: { open: boolean; kind: FinKind; row?: FinRow };
  cats?: FinCategory[];
  onClose: () => void;
}) {
  const today = todayStr();
  const yesterday = addDays(today, -1);
  const row = state.row;
  const editing = !!row;
  const [kind, setKind] = useState<FinKind>('expense');
  const [amount, setAmount] = useState(0);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [day, setDay] = useState(today);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const dateRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!state.open) return;
    setKind(row?.kind ?? state.kind);
    setAmount(row?.amount ?? 0);
    setCategoryId(row?.categoryId ?? null);
    setDay(row?.day ?? todayStr());
    setNote(row?.note ?? '');
  }, [state.open, state.kind, row]);

  const list = (cats || []).filter((c) => c.kind === kind);
  const archivedSel = editing && categoryId !== null && row?.categoryId === categoryId && !list.some((c) => c.id === categoryId);

  const addCategory = async () => {
    const res = await confirmDialog({
      title: kind === 'income' ? "Yangi kirim bo'limi" : "Yangi chiqim bo'limi",
      input: { placeholder: kind === 'income' ? "Masalan: Sovg'a sertifikati" : "Masalan: Yoqilg'i", required: true },
      confirmText: "Qo'shish",
    });
    if (!res.ok || !res.value) return;
    try {
      const c = await api<FinCategory>('/admin/finance/categories', { method: 'POST', body: { kind, name: res.value.slice(0, 40), icon: 'tag' } });
      await refresh('/admin/finance/categories');
      setCategoryId(c.id);
      toast.success("Bo'lim qo'shildi");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const save = async () => {
    if (amount <= 0) return toast.error('Summani kiriting');
    if (!categoryId) return toast.error("Bo'limni tanlang");
    setBusy(true);
    try {
      const body = { kind, amount, categoryId, day, note: note.trim() };
      if (editing) await api(`/admin/finance/entries/${row!.entryId}`, { method: 'PATCH', body });
      else await api('/admin/finance/entries', { method: 'POST', body });
      toast.success(editing ? 'Saqlandi' : kind === 'income' ? "Kirim qo'shildi" : "Chiqim qo'shildi");
      refresh('/admin/finance');
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const r = await confirmDialog({
      title: "Amaliyotni o'chirasizmi?",
      message: `${row?.title} · ${fmtMoney(row?.amount || 0)}`,
      confirmText: "O'chirish",
      danger: true,
    });
    if (!r.ok) return;
    setBusy(true);
    try {
      await api(`/admin/finance/entries/${row!.entryId}`, { method: 'DELETE' });
      toast.success("O'chirildi");
      refresh('/admin/finance');
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const otherDay = day !== today && day !== yesterday;

  return (
    <Sheet
      open={state.open}
      onClose={onClose}
      title={editing ? 'Amaliyotni tahrirlash' : kind === 'income' ? "Kirim qo'shish" : "Chiqim qo'shish"}
      footer={
        <div className="flex gap-2.5">
          {editing && (
            <Button variant="danger" className="w-14 shrink-0 px-0" aria-label="O'chirish" disabled={busy} onClick={remove}>
              <Trash2 className="size-5" />
            </Button>
          )}
          <Button className="flex-1" loading={busy} onClick={save}>
            Saqlash
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <Segmented<FinKind>
          value={kind}
          onChange={(k) => {
            setKind(k);
            if (k !== kind) setCategoryId(null);
          }}
          options={[
            { value: 'expense', label: 'Chiqim' },
            { value: 'income', label: 'Kirim' },
          ]}
        />
        <Field label="Summa">
          <MoneyInput big value={amount} onChange={setAmount} />
        </Field>
        <div>
          <div className="mb-2 px-1 text-[13px] font-semibold text-muted">Bo&apos;lim</div>
          {!cats ? (
            <Skeleton className="h-36" />
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {archivedSel && (
                <CatTile icon={row?.icon || 'tag'} name={row?.title || "Bo'lim"} active onClick={() => undefined} />
              )}
              {list.map((c) => (
                <CatTile key={c.id} icon={c.icon} name={c.name} active={c.id === categoryId} onClick={() => setCategoryId(c.id)} />
              ))}
              <button
                onClick={addCategory}
                className="tap flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line-2 px-2 py-3 text-muted"
              >
                <Plus className="size-5" />
                <span className="text-[12px] font-semibold">Yangi</span>
              </button>
            </div>
          )}
          {kind === 'income' && (
            <div className="mt-2.5 px-1 text-[12.5px] leading-relaxed text-faint">
              Xizmatlardan tushgan pul (bajarilgan ishlar) avtomatik hisoblanadi — bu yerga faqat boshqa kirimlarni yozing.
            </div>
          )}
        </div>
        <div>
          <div className="mb-2 px-1 text-[13px] font-semibold text-muted">Sana</div>
          <div className="flex flex-wrap gap-2">
            <Chip active={day === today} onClick={() => setDay(today)}>
              Bugun
            </Chip>
            <Chip active={day === yesterday} onClick={() => setDay(yesterday)}>
              Kecha
            </Chip>
            <label
              className={cx(
                'tap relative inline-flex h-9 items-center gap-1.5 overflow-hidden rounded-full px-3.5 text-[13.5px] font-semibold',
                otherDay ? 'accent-bg' : 'bg-surface-2 text-muted hairline',
              )}
            >
              <CalendarDays className="size-4" />
              {otherDay ? fmtDateShort(day) : 'Boshqa kun'}
              <input
                ref={dateRef}
                type="date"
                max={today}
                value={day}
                onClick={(e) => {
                  try {
                    (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
                  } catch {}
                }}
                onChange={(e) => e.target.value && e.target.value <= today && setDay(e.target.value)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                aria-label="Sanani tanlash"
              />
            </label>
          </div>
        </div>
        <Field label="Izoh">
          <Input value={note} onChange={(e) => setNote(e.target.value.slice(0, 300))} placeholder={kind === 'income' ? 'Ixtiyoriy' : "Masalan: 3M pasta, 2 dona"} />
        </Field>
      </div>
    </Sheet>
  );
}

function CatTile({ icon, name, active, onClick }: { icon: string; name: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={() => {
        haptic.select();
        onClick();
      }}
      className={cx(
        'tap flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-3 text-center transition-colors',
        active ? 'bg-accent/14 text-text ring-[1.5px] ring-accent' : 'bg-surface-2 text-muted hairline',
      )}
    >
      <FinIcon name={icon} className={cx('size-5', active && 'text-accent')} />
      <span className="line-clamp-2 text-[12px] font-semibold leading-tight">{name}</span>
    </button>
  );
}

// ===================== Bo'limlar =====================

export function AdminFinanceCategories() {
  const [kind, setKind] = useState<FinKind>('expense');
  const [sheet, setSheet] = useState<{ open: boolean; cat?: FinCategory }>({ open: false });
  const { data } = useApi<{ items: FinCategory[] }>('/admin/finance/categories');
  const list = (data?.items || []).filter((c) => c.kind === kind);
  useMainButton({ text: "Bo'lim qo'shish", onClick: () => setSheet({ open: true }) });

  return (
    <Page title="Bo'limlar" subtitle="Kirim va chiqim turlari">
      <Segmented<FinKind>
        value={kind}
        onChange={setKind}
        options={[
          { value: 'expense', label: 'Chiqim' },
          { value: 'income', label: 'Kirim' },
        ]}
      />
      {!data ? (
        <Skeleton className="mt-4 h-72" />
      ) : list.length ? (
        <Group className="mt-4">
          {list.map((c) => (
            <Row
              key={c.id}
              icon={<FinIcon name={c.icon} className="size-[18px]" />}
              title={c.name}
              subtitle={c.count ? `${c.count} ta amaliyot` : "Hali amaliyot yo'q"}
              onClick={() => setSheet({ open: true, cat: c })}
            />
          ))}
        </Group>
      ) : (
        <div className="card mt-4">
          <Empty icon={<Tag className="size-7" />} title="Bo'limlar yo'q" text="Pastdagi tugma bilan bo'lim qo'shing." />
        </div>
      )}
      <p className="mt-3 px-1 text-[12.5px] leading-relaxed text-faint">
        {kind === 'income'
          ? "Xizmatlardan tushgan pul va ushlab qolingan zakalatlar avtomatik hisoblanadi — ular uchun bo'lim kerak emas."
          : "O'chirilgan bo'limning eski amaliyotlari hisobotda saqlanib qoladi."}
      </p>
      <CategorySheet state={sheet} kind={kind} onClose={() => setSheet((s) => ({ ...s, open: false }))} />
    </Page>
  );
}

function CategorySheet({ state, kind, onClose }: { state: { open: boolean; cat?: FinCategory }; kind: FinKind; onClose: () => void }) {
  const cat = state.cat;
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('tag');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!state.open) return;
    setName(cat?.name || '');
    setIcon(cat?.icon || 'tag');
  }, [state.open, cat]);

  const save = async () => {
    if (!name.trim()) return toast.error("Bo'lim nomini kiriting");
    setBusy(true);
    try {
      if (cat) await api(`/admin/finance/categories/${cat.id}`, { method: 'PATCH', body: { name: name.trim(), icon } });
      else await api('/admin/finance/categories', { method: 'POST', body: { kind, name: name.trim(), icon } });
      toast.success(cat ? 'Saqlandi' : "Bo'lim qo'shildi");
      refresh('/admin/finance');
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!cat) return;
    const r = await confirmDialog({
      title: `«${cat.name}» bo'limini o'chirasizmi?`,
      message: cat.count
        ? `Bu bo'limda ${cat.count} ta amaliyot bor. Bo'lim ro'yxatdan olib tashlanadi, eski amaliyotlar esa hisobotda saqlanib qoladi.`
        : "Bo'lim butunlay o'chiriladi.",
      confirmText: "O'chirish",
      danger: true,
    });
    if (!r.ok) return;
    setBusy(true);
    try {
      await api(`/admin/finance/categories/${cat.id}`, { method: 'DELETE' });
      toast.success("O'chirildi");
      refresh('/admin/finance');
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={state.open}
      onClose={onClose}
      title={cat ? "Bo'limni tahrirlash" : kind === 'income' ? "Yangi kirim bo'limi" : "Yangi chiqim bo'limi"}
      footer={
        <div className="flex gap-2.5">
          {cat && (
            <Button variant="danger" className="w-14 shrink-0 px-0" aria-label="O'chirish" disabled={busy} onClick={remove}>
              <Trash2 className="size-5" />
            </Button>
          )}
          <Button className="flex-1" loading={busy} onClick={save}>
            Saqlash
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <Field label="Nomi">
          <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder={kind === 'income' ? 'Masalan: Mahsulot sotuvi' : 'Masalan: Materiallar'} />
        </Field>
        <div>
          <div className="mb-2 px-1 text-[13px] font-semibold text-muted">Belgi</div>
          <div className="grid grid-cols-6 gap-2">
            {PICKABLE.map((k) => (
              <button
                key={k}
                aria-label={k}
                onClick={() => {
                  haptic.select();
                  setIcon(k);
                }}
                className={cx(
                  'tap grid aspect-square place-items-center rounded-xl transition-colors',
                  icon === k ? 'bg-accent/14 text-accent ring-[1.5px] ring-accent' : 'bg-surface-2 text-muted hairline',
                )}
              >
                <FinIcon name={k} className="size-5" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}

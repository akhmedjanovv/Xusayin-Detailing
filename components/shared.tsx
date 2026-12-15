'use client';
// Mijoz va admin ekranlarida qayta ishlatiladigan bloklar
import { AnimatePresence, motion } from 'motion/react';
import { CalendarX2, Check, Clock, Hourglass } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApi } from '@/lib/client/api';
import { haptic } from '@/lib/client/tg';
import { fmtMoney } from '@/lib/shared/money';
import { DEPOSIT_STATUS, STATUS } from '@/lib/shared/status';
import {
  MONTHS_SHORT, WEEKDAYS_SHORT, addDays, dowOf, fmtDate, fmtDuration, localDateStr, localParts, localTimeStr, minutesOf, todayStr,
} from '@/lib/shared/time';
import { workDayLength } from '@/lib/shared/defaults';
import type { Booking, BookingStatus, CarClassKey, DayAvailability, DepositStatus, Service, Settings } from '@/lib/shared/types';
import { Badge, Card, Empty, Skeleton, cx } from './ui/base';
import { CarPhoto } from './ui/car';
import { guessClass } from '@/lib/shared/cars';
import { useApp } from './ctx';

export const imgUrl = (id: string | null | undefined) => (id ? `/api/img/${id}` : null);

export function priceOf(s: Service, cls: CarClassKey) {
  return Number(s.prices?.[cls] ?? 0);
}

export function minPrice(s: Service) {
  const v = Object.values(s.prices || {}).map(Number).filter((n) => n > 0);
  return v.length ? Math.min(...v) : 0;
}

export function useDayLen() {
  const { settings } = useApp();
  return useMemo(() => workDayLength(settings), [settings]);
}

export function StatusBadge({ status, className }: { status: BookingStatus; className?: string }) {
  const s = STATUS[status];
  return (
    <Badge tone={s.tone} dot={['awaiting_payment', 'payment_review', 'pending', 'in_progress'].includes(status)} className={className}>
      {s.short}
    </Badge>
  );
}

export function DepositBadge({ status }: { status: DepositStatus }) {
  if (status === 'none') return null;
  const s = DEPOSIT_STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

/** Ish vaqti bo'yicha hozir ochiqmi */
export function openState(s: Settings, now = Date.now()): { open: boolean; text: string } {
  const p = localParts(now);
  const today = todayStr(now);
  const cur = p.hh * 60 + p.mm;
  const isClosedDate = (d: string) => s.schedule.closedDates.includes(d);
  const day = s.schedule.days[p.dow];
  if (!day.off && !isClosedDate(today)) {
    const o = minutesOf(day.open);
    const c = minutesOf(day.close);
    if (cur >= o && cur < c) return { open: true, text: `Ochiq · ${day.close} gacha` };
    if (cur < o) return { open: false, text: `Yopiq · bugun ${day.open} da ochiladi` };
  }
  for (let i = 1; i <= 14; i++) {
    const d = addDays(today, i);
    const dd = s.schedule.days[dowOf(d)];
    if (!dd.off && !isClosedDate(d)) {
      return { open: false, text: `Yopiq · ${i === 1 ? 'ertaga' : WEEKDAYS_SHORT[dowOf(d)]} ${dd.open} da ochiladi` };
    }
  }
  return { open: false, text: 'Vaqtincha yopiq' };
}

/** "Har kuni 09:00–20:00" yoki kunlar bo'yicha guruhlangan ro'yxat */
export function hoursSummary(s: Settings): { label: string; value: string }[] {
  const days = s.schedule.days;
  const key = (i: number) => (days[i].off ? 'off' : `${days[i].open}–${days[i].close}`);
  const groups: { from: number; to: number; k: string }[] = [];
  for (let i = 0; i < 7; i++) {
    const last = groups[groups.length - 1];
    if (last && last.k === key(i)) last.to = i;
    else groups.push({ from: i, to: i, k: key(i) });
  }
  if (groups.length === 1) return [{ label: 'Har kuni', value: groups[0].k === 'off' ? 'Dam olish' : groups[0].k }];
  return groups.map((g) => ({
    label: g.from === g.to ? WEEKDAYS_SHORT[g.from] : `${WEEKDAYS_SHORT[g.from]}–${WEEKDAYS_SHORT[g.to]}`,
    value: g.k === 'off' ? 'Dam olish' : g.k,
  }));
}

/** Teskari sanoq */
export function useCountdown(iso: string | null | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!iso) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [iso]);
  if (!iso) return { left: 0, text: '', expired: false };
  const left = Math.max(0, new Date(iso).getTime() - now);
  const m = Math.floor(left / 60000);
  const sec = Math.floor((left % 60000) / 1000);
  const h = Math.floor(m / 60);
  const text = h > 0 ? `${h}:${String(m % 60).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return { left, text, expired: left <= 0 };
}

/** Mashina turi tanlash. Tanlangan kartada — kiritilgan modelning rasmi (topilsa) */
export function ClassPicker({ value, onChange, model }: { value: CarClassKey; onChange: (c: CarClassKey) => void; model?: string }) {
  const { settings } = useApp();
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {settings.carClasses.map((c) => {
        const active = c.key === value;
        return (
          <button
            key={c.key}
            onClick={() => {
              haptic.select();
              onChange(c.key);
            }}
            className={cx(
              'tap relative flex flex-col items-start overflow-hidden rounded-[20px] p-3.5 pt-3 text-left transition-colors',
              active ? 'bg-accent/10 ring-[1.5px] ring-accent' : 'bg-surface-2 hairline',
            )}
          >
            <CarPhoto
              model={active && model && guessClass(model) === c.key ? model : null}
              carClass={c.key}
              eager
              className={cx('h-[64px] w-full transition-opacity', !active && 'opacity-75')}
            />
            <div className="mt-2 text-[15px] font-bold">{c.name}</div>
            <div className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-faint">{c.hint}</div>
            {active && (
              <motion.div layoutId="cls-check" className="absolute right-2.5 top-2.5 grid size-5 place-items-center rounded-full accent-bg">
                <Check className="size-3.5" strokeWidth={3} />
              </motion.div>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Sanalar tasmasi */
export function DateStrip({ days, value, onChange }: { days: DayAvailability[]; value: string | null; onChange: (d: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!value || !ref.current) return;
    const el = ref.current.querySelector<HTMLElement>(`[data-date="${value}"]`);
    el?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [value]);
  return (
    <div ref={ref} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {days.map((d) => {
        const p = d.date.split('-').map(Number);
        const avail = !d.closed && d.slots.length > 0;
        const active = d.date === value;
        const dow = dowOf(d.date);
        return (
          <button
            key={d.date}
            data-date={d.date}
            disabled={!avail}
            onClick={() => {
              haptic.select();
              onChange(d.date);
            }}
            className={cx(
              'tap relative flex w-[58px] shrink-0 flex-col items-center rounded-2xl py-2.5 transition-colors',
              active ? 'accent-bg' : avail ? 'bg-surface-2 hairline' : 'bg-surface/60 opacity-40',
            )}
          >
            <span className={cx('text-[11.5px] font-semibold', active ? 'opacity-75' : dow >= 5 ? 'text-accent' : 'text-muted')}>
              {d.date === todayStr() ? 'Bugun' : WEEKDAYS_SHORT[dow]}
            </span>
            <span className="mt-0.5 font-display text-[19px] font-semibold leading-tight tabular">{p[2]}</span>
            <span className={cx('text-[11px] font-medium', active ? 'opacity-75' : 'text-faint')}>{MONTHS_SHORT[p[1] - 1]}</span>
            {avail && !active && <span className="absolute bottom-1 size-1 rounded-full bg-success" />}
          </button>
        );
      })}
    </div>
  );
}

/** Bo'sh vaqtlar */
export function SlotGrid({ day, value, onChange }: { day: DayAvailability | undefined; value: string | null; onChange: (t: string) => void }) {
  if (!day) return null;
  if (day.closed || !day.slots.length) {
    return (
      <div className="card flex items-center gap-3 p-4 text-[14px] text-muted">
        <CalendarX2 className="size-5 shrink-0 text-faint" />
        {day.closed ? 'Bu kun studiya dam oladi' : "Bu kunda bo'sh vaqt qolmagan"}
      </div>
    );
  }
  const groups: { title: string; slots: DayAvailability['slots'] }[] = [
    { title: 'Ertalab', slots: day.slots.filter((s) => minutesOf(s.time) < 12 * 60) },
    { title: 'Kunduzi', slots: day.slots.filter((s) => minutesOf(s.time) >= 12 * 60 && minutesOf(s.time) < 17 * 60) },
    { title: 'Kechqurun', slots: day.slots.filter((s) => minutesOf(s.time) >= 17 * 60) },
  ].filter((g) => g.slots.length);
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <div key={g.title}>
          <div className="mb-2 px-1 text-[12.5px] font-semibold uppercase tracking-wider text-faint">{g.title}</div>
          <div className="grid grid-cols-4 gap-2">
            {g.slots.map((s) => {
              const active = s.time === value;
              return (
                <button
                  key={s.time}
                  onClick={() => {
                    haptic.select();
                    onChange(s.time);
                  }}
                  className={cx(
                    'tap h-11 rounded-xl text-[15px] font-semibold tabular transition-colors',
                    active ? 'accent-bg' : 'bg-surface-2 hairline text-text',
                  )}
                >
                  {s.time}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Sana + vaqt tanlash (bo'sh joylarni serverdan oladi) */
export function TimePicker({
  serviceIds,
  carClass,
  exclude,
  date,
  time,
  onChange,
}: {
  serviceIds: number[];
  carClass: CarClassKey;
  exclude?: number;
  date: string | null;
  time: string | null;
  onChange: (date: string | null, time: string | null, endAt: string | null) => void;
}) {
  const dayLen = useDayLen();
  const key = serviceIds.length ? `/availability?services=${serviceIds.join(',')}&class=${carClass}${exclude ? `&exclude=${exclude}` : ''}` : null;
  const { data, error, isLoading } = useApi<{ durationMin: number; total: number; days: DayAvailability[] }>(key, {
    revalidateOnFocus: true,
    refreshInterval: 60_000,
  });
  const days = data?.days || [];
  const firstAvail = days.find((d) => !d.closed && d.slots.length)?.date || null;
  const cur = days.find((d) => d.date === date);

  // Birinchi bo'sh kunni avtomatik tanlash; tanlangan vaqt band bo'lib qolsa — bekor qilish
  useEffect(() => {
    if (!data) return;
    if (!date || !cur || cur.closed || !cur.slots.length) {
      if (firstAvail !== date) onChange(firstAvail, null, null);
      return;
    }
    if (time && !cur.slots.some((s) => s.time === time)) onChange(date, null, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  if (isLoading && !data) {
    return (
      <div className="space-y-4">
        <div className="flex gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[76px] w-[58px] shrink-0" />
          ))}
        </div>
        <div className="grid grid-cols-4 gap-2">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="h-11 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }
  if (error) return <div className="card p-4 text-[14px] text-danger">{error.message}</div>;
  if (!firstAvail) {
    return (
      <Empty
        icon={<CalendarX2 className="size-7" />}
        title="Yaqin kunlarda bo'sh vaqt yo'q"
        text="Iltimos, studiya bilan bog'laning — sizga mos vaqtni topib beramiz."
      />
    );
  }
  const slot = cur?.slots.find((s) => s.time === time);
  return (
    <div>
      <div className="card mb-4 flex items-center gap-3 px-4 py-3">
        <div className="grid size-9 place-items-center rounded-xl bg-accent/12 text-accent">
          <Hourglass className="size-[18px]" />
        </div>
        <div className="text-[13.5px] leading-snug text-muted">
          Ish taxminan <b className="text-text">{fmtDuration(data?.durationMin || 0, dayLen)}</b> davom etadi
        </div>
      </div>
      <DateStrip days={days} value={date} onChange={(d) => onChange(d, null, null)} />
      <div className="mt-5">
        <SlotGrid day={cur} value={time} onChange={(t) => onChange(date, t, cur?.slots.find((s) => s.time === t)?.endAt || null)} />
      </div>
      <AnimatePresence>
        {slot && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="mt-5 flex items-center gap-3 rounded-2xl bg-success/8 px-4 py-3 ring-1 ring-success/20"
          >
            <Clock className="size-5 shrink-0 text-success" />
            <div className="text-[13.5px] leading-snug">
              <span className="text-muted">Mashinangiz tayyor bo&apos;ladi: </span>
              <b>
                {localDateStr(slot.endAt) === date ? '' : `${fmtDate(localDateStr(slot.endAt), false)}, `}
                {localTimeStr(slot.endAt)}
              </b>
              <span className="text-muted"> (taxminan)</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Yozuv kartasi (ro'yxatlar uchun) */
export function BookingCard({ b, onClick, admin }: { b: Booking; onClick: () => void; admin?: boolean }) {
  const ds = localDateStr(b.startAt);
  const p = ds.split('-').map(Number);
  const past = ['done', 'cancelled', 'expired', 'no_show'].includes(b.status);
  return (
    <Card onClick={onClick} className={cx('flex gap-3.5 p-3.5', past && 'opacity-80')}>
      <div className={cx('flex w-[58px] shrink-0 flex-col items-center justify-center rounded-2xl py-2', past ? 'bg-surface-3' : 'bg-accent/10')}>
        <span className={cx('font-display text-[20px] font-semibold leading-none tabular', !past && 'text-accent')}>{p[2]}</span>
        <span className="mt-1 text-[11px] font-semibold uppercase text-muted">{MONTHS_SHORT[p[1] - 1]}</span>
        <span className="mt-1.5 text-[12.5px] font-bold tabular">{localTimeStr(b.startAt)}</span>
      </div>
      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex items-start justify-between gap-2">
          <div className="truncate text-[15px] font-bold">{admin ? b.clientName : b.carModel}</div>
          <StatusBadge status={b.status} className="shrink-0" />
        </div>
        <div className="mt-1 line-clamp-1 text-[13px] text-muted">{b.items.map((i) => i.name).join(', ')}</div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="truncate text-[12.5px] text-faint">
            {admin ? `${b.carModel}${b.carPlate ? ` · ${b.carPlate}` : ''}` : `#${b.id}`}
          </span>
          <span className="shrink-0 text-[14px] font-bold tabular">{fmtMoney(b.total)}</span>
        </div>
      </div>
    </Card>
  );
}

/** Yozuv holati bo'yicha bosqichlar */
export function Timeline({ b }: { b: Booking }) {
  const paid = ['confirmed', 'refund_due', 'refunded', 'kept'].includes(b.depositStatus);
  const hasDeposit = b.depositStatus !== 'none';
  const steps = [
    { key: 'created', label: 'Yozildi', done: true },
    ...(hasDeposit ? [{ key: 'paid', label: "Zakalat", done: paid || ['confirmed', 'in_progress', 'done'].includes(b.status) }] : []),
    { key: 'confirmed', label: 'Tasdiq', done: ['confirmed', 'in_progress', 'done'].includes(b.status) },
    { key: 'progress', label: 'Jarayon', done: ['in_progress', 'done'].includes(b.status) },
    { key: 'done', label: 'Tayyor', done: b.status === 'done' },
  ];
  const activeIdx = steps.findIndex((s) => !s.done);
  return (
    <div className="flex items-start">
      {steps.map((s, i) => (
        <div key={s.key} className="relative flex flex-1 flex-col items-center">
          {i > 0 && (
            <div className={cx('absolute right-1/2 top-[11px] h-0.5 w-full', s.done ? 'bg-accent' : 'bg-white/8')} />
          )}
          <div
            className={cx(
              'relative z-10 grid size-6 place-items-center rounded-full text-[11px] font-bold',
              s.done ? 'accent-bg' : i === activeIdx ? 'bg-surface-3 text-accent ring-2 ring-accent/60' : 'bg-surface-3 text-faint',
            )}
          >
            {s.done ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
          </div>
          <div className={cx('mt-1.5 text-center text-[11px] font-semibold', s.done || i === activeIdx ? 'text-text' : 'text-faint')}>{s.label}</div>
        </div>
      ))}
    </div>
  );
}

export function SectionCard({ title, children, className, right }: { title?: string; children: React.ReactNode; className?: string; right?: React.ReactNode }) {
  return (
    <div className={cx('card p-4', className)}>
      {title && (
        <div className="mb-2.5 flex items-center justify-between">
          <div className="text-[12.5px] font-bold uppercase tracking-wider text-faint">{title}</div>
          {right}
        </div>
      )}
      {children}
    </div>
  );
}

export type PortfolioView = import('@/lib/shared/types').PortfolioItem & { beforeUrl: string | null; afterUrl: string };
export interface ReviewsResp {
  summary: { avg: number; count: number };
  dist: number[];
  items: import('@/lib/shared/types').Review[];
}

/** Telegram / Instagram havolalarini to'g'rilash */
export function tgLink(v: string) {
  const s = v.trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return `https://t.me/${s.replace(/^@/, '').replace(/^t\.me\//i, '')}`;
}
export function igLink(v: string) {
  const s = v.trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return `https://instagram.com/${s.replace(/^@/, '').replace(/^instagram\.com\//i, '')}`;
}
export function handleOf(v: string) {
  const s = v.trim().replace(/\/+$/, '');
  const m = /([A-Za-z0-9_.]+)$/.exec(s);
  return m ? `@${m[1]}` : s;
}

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="flex h-11 items-center gap-2 rounded-2xl bg-surface-2 px-3.5 hairline">
      <svg viewBox="0 0 24 24" className="size-[18px] shrink-0 text-faint" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none"
        enterKeyHint="search"
      />
      {value && (
        <button onClick={() => onChange('')} className="tap grid size-6 place-items-center rounded-full bg-white/10 text-[12px] text-muted" aria-label="Tozalash">
          ✕
        </button>
      )}
    </div>
  );
}

export const LOG_LABEL: Record<string, string> = {
  created: 'Yozuv yaratildi',
  receipt: 'Chek yuborildi',
  cancelled: 'Mijoz bekor qildi',
  rescheduled: "Vaqt ko'chirildi",
  payment_ok: "To'lov tasdiqlandi",
  payment_reject: 'Chek rad etildi',
  confirm: 'Tasdiqlandi',
  start: 'Ish boshlandi',
  done: 'Ish tayyor',
  cancel: 'Studiya bekor qildi',
  no_show: 'Mijoz kelmadi',
  refunded: 'Zakalat qaytarildi',
  keep_deposit: 'Zakalat ushlab qolindi',
  deposit_off: "Zakalat o'chirildi — oddiy tasdiqlashga o'tdi",
};

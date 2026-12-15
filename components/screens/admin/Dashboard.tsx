'use client';
import { motion } from 'motion/react';
import {
  CalendarDays, CalendarPlus, ChartColumn, ChevronRight, Circle, CircleCheck, Hourglass, Images, Megaphone, MessageSquareQuote, ReceiptText,
  RefreshCw, Settings, Tags, Undo2, UserCog, Users, Wallet, type LucideIcon,
} from 'lucide-react';
import { ROLE_LABEL, useApp } from '@/components/ctx';
import { Page, useNav } from '@/components/nav';
import { StatusBadge } from '@/components/shared';
import { Card, Empty, IconButton, SectionTitle, Skeleton, cx } from '@/components/ui/base';
import { useApi } from '@/lib/client/api';
import { fmtCompact, fmtRating } from '@/lib/shared/money';
import { depositActive } from '@/lib/shared/policy';
import { fmtDate, localTimeStr, todayStr } from '@/lib/shared/time';
import type { Booking } from '@/lib/shared/types';

export interface DashData {
  payments: number;
  pending: number;
  refunds: number;
  today: number;
  tomorrow: number;
  inProgress: number;
  monthRevenue: number;
  monthDone: number;
  todayList: Booking[];
  rating: { avg: number; count: number };
}

export default function AdminHome() {
  const app = useApp();
  const nav = useNav();
  const { data, mutate, isValidating } = useApi<DashData>('/admin/dashboard', { refreshInterval: 30_000 });
  const attention = data ? data.payments + data.pending + data.refunds : 0;

  const tiles: { key: string; label: string; icon: LucideIcon; screen: string; params?: object; admin?: boolean; owner?: boolean }[] = [
    { key: 'bookings', label: 'Yozuvlar', icon: CalendarDays, screen: 'a-bookings' },
    { key: 'new', label: 'Yangi yozuv', icon: CalendarPlus, screen: 'a-new-booking', admin: true },
    { key: 'services', label: 'Xizmat va narxlar', icon: Tags, screen: 'a-services', admin: true },
    { key: 'portfolio', label: 'Portfolio', icon: Images, screen: 'a-portfolio', admin: true },
    { key: 'clients', label: 'Mijozlar', icon: Users, screen: 'a-clients', admin: true },
    { key: 'reviews', label: 'Sharhlar', icon: MessageSquareQuote, screen: 'a-reviews', admin: true },
    { key: 'broadcast', label: 'Xabar yuborish', icon: Megaphone, screen: 'a-broadcast', admin: true },
    { key: 'stats', label: 'Statistika', icon: ChartColumn, screen: 'a-stats', admin: true },
    { key: 'finance', label: 'Kirim-chiqim', icon: Wallet, screen: 'a-finance', owner: true },
    { key: 'staff', label: 'Xodimlar', icon: UserCog, screen: 'a-staff', admin: true },
    { key: 'settings', label: 'Sozlamalar', icon: Settings, screen: 'a-settings', admin: true },
  ];
  const visible = tiles.filter((t) => (!t.admin || app.isAdmin) && (!t.owner || app.isOwner));

  return (
    <Page
      title="Boshqaruv"
      subtitle={`${ROLE_LABEL[app.role]} · ${app.data.me.firstName}`}
      right={
        <IconButton label="Yangilash" onClick={() => mutate()}>
          <RefreshCw className={cx('size-[18px]', isValidating && 'spin')} />
        </IconButton>
      }
    >
      {!data ? (
        <div className="space-y-3">
          <Skeleton className="h-16" />
          <div className="grid grid-cols-2 gap-2.5">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        </div>
      ) : (
        <div className="space-y-7">
          {app.isAdmin && <SetupCard />}
          {app.isAdmin && attention > 0 && (
            <div className="space-y-2">
              {data.payments > 0 && (
                <Alert icon={ReceiptText} tone="info" title={`${data.payments} ta chek tekshirilishi kerak`} onClick={() => nav.push('a-bookings', { filter: 'action' })} />
              )}
              {data.pending > 0 && (
                <Alert icon={Hourglass} tone="warning" title={`${data.pending} ta yozuv tasdiq kutmoqda`} onClick={() => nav.push('a-bookings', { filter: 'action' })} />
              )}
              {data.refunds > 0 && (
                <Alert icon={Undo2} tone="danger" title={`${data.refunds} ta zakalatni qaytarish kerak`} onClick={() => nav.push('a-bookings', { filter: 'action' })} />
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <Kpi label="Bugun" value={String(data.today)} hint="ta yozuv" onClick={() => nav.push('a-bookings', { filter: 'today' })} />
            <Kpi label="Ertaga" value={String(data.tomorrow)} hint="ta yozuv" onClick={() => nav.push('a-bookings', { filter: 'upcoming' })} />
            <Kpi label="Jarayonda" value={String(data.inProgress)} hint="ta mashina" onClick={() => nav.push('a-bookings', { filter: 'today' })} />
            {app.isAdmin ? (
              <Kpi label="Shu oy tushumi" value={fmtCompact(data.monthRevenue)} hint={`${data.monthDone} ta bajarildi`} accent onClick={() => nav.push('a-stats', {})} />
            ) : (
              <Kpi label="Reyting" value={data.rating.avg ? fmtRating(data.rating.avg) : '—'} hint={`${data.rating.count} ta sharh`} />
            )}
          </div>

          <section>
            <SectionTitle action="Barchasi" onAction={() => nav.push('a-bookings', { filter: 'today' })}>
              Bugungi jadval
            </SectionTitle>
            {data.todayList.length ? (
              <div className="card divide-y divide-line overflow-hidden">
                {data.todayList.map((b) => (
                  <ScheduleRow key={b.id} b={b} onClick={() => nav.push('a-booking', { id: b.id })} />
                ))}
              </div>
            ) : (
              <div className="card">
                <Empty icon={<CalendarDays className="size-7" />} title="Bugun yozuvlar yo'q" text={fmtDate(todayStr())} />
              </div>
            )}
          </section>

          <section>
            <SectionTitle>Bo&apos;limlar</SectionTitle>
            <div className="grid grid-cols-3 gap-2.5">
              {visible.map((t, i) => {
                const I = t.icon;
                return (
                  <motion.button
                    key={t.key}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.025 }}
                    onClick={() => nav.push(t.screen, t.params || {})}
                    className="tap card flex aspect-[1/0.92] flex-col items-start justify-between p-3.5 text-left"
                  >
                    <div className="grid size-9 place-items-center rounded-xl bg-accent/12 text-accent">
                      <I className="size-[18px]" />
                    </div>
                    <div className="text-[13px] font-bold leading-tight">{t.label}</div>
                  </motion.button>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </Page>
  );
}

/** Studiya to'liq sozlanmaguncha ko'rinadigan qisqa ro'yxat */
function SetupCard() {
  const app = useApp();
  const nav = useNav();
  const s = app.settings;
  const steps = [
    { key: 'studio', done: !!(s.studio.address && s.studio.phone), title: 'Manzil va telefon', hint: "Mijozlar sizni topishi uchun" },
    {
      key: 'deposit',
      done: !s.deposit.enabled || depositActive(s),
      title: 'Zakalat uchun karta',
      hint: app.isOwner ? "Karta raqami va egasining ismi" : 'Faqat studiya egasi kiritadi',
    },
    { key: 'schedule', done: !!s.schedule.days.some((d) => !d.off), title: 'Ish vaqti', hint: 'Qaysi kunlari va soat nechigacha' },
  ];
  const left = steps.filter((x) => !x.done);
  if (!left.length) return null;
  return (
    <div className="card overflow-hidden">
      <div className="px-4 pb-1 pt-4">
        <div className="text-[15px] font-bold">Sozlashni yakunlang</div>
        <div className="text-[12.5px] text-muted">
          {steps.length - left.length} / {steps.length} bajarildi · mijozlar uchun muhim
        </div>
      </div>
      <div className="divide-y divide-line">
        {steps.map((x) => (
          <button
            key={x.key}
            disabled={x.done}
            onClick={() => nav.push('a-settings-section', { section: x.key })}
            className="tap flex w-full items-center gap-3 px-4 py-3 text-left disabled:opacity-60"
          >
            {x.done ? <CircleCheck className="size-5 shrink-0 text-success" /> : <Circle className="size-5 shrink-0 text-faint" />}
            <div className="min-w-0 flex-1">
              <div className={cx('text-[14px] font-semibold', x.done && 'line-through decoration-white/30')}>{x.title}</div>
              {!x.done && <div className="text-[12px] text-muted">{x.hint}</div>}
            </div>
            {!x.done && <ChevronRight className="size-4 text-faint" />}
          </button>
        ))}
      </div>
    </div>
  );
}

function Alert({ icon: I, tone, title, onClick }: { icon: LucideIcon; tone: 'info' | 'warning' | 'danger'; title: string; onClick: () => void }) {
  const c = { info: 'bg-info/10 text-info ring-info/25', warning: 'bg-warning/10 text-warning ring-warning/25', danger: 'bg-danger/10 text-danger ring-danger/25' }[tone];
  return (
    <button onClick={onClick} className={cx('tap flex w-full items-center gap-3 rounded-[20px] px-4 py-3.5 text-left ring-1', c)}>
      <I className="size-5 shrink-0" />
      <span className="flex-1 text-[14.5px] font-bold text-text">{title}</span>
      <ChevronRight className="size-4" />
    </button>
  );
}

function Kpi({ label, value, hint, accent, onClick }: { label: string; value: string; hint?: string; accent?: boolean; onClick?: () => void }) {
  return (
    <Card onClick={onClick} className="p-4">
      <div className="text-[12.5px] font-medium text-muted">{label}</div>
      <div className={cx('mt-1.5 font-display text-[24px] font-semibold leading-none tracking-tight tabular', accent && 'accent-text')}>{value}</div>
      {hint && <div className="mt-1.5 text-[12px] text-faint">{hint}</div>}
    </Card>
  );
}

export function ScheduleRow({ b, onClick }: { b: Booking; onClick: () => void }) {
  return (
    <button onClick={onClick} className="tap flex w-full items-center gap-3.5 px-4 py-3 text-left">
      <div className="w-12 shrink-0 text-center">
        <div className="text-[15px] font-bold tabular">{localTimeStr(b.startAt)}</div>
        <div className="text-[11px] tabular text-faint">{localTimeStr(b.endAt)}</div>
      </div>
      <div className="h-9 w-px bg-line" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14.5px] font-semibold">
          {b.carModel}
          {b.carPlate && <span className="font-normal text-muted"> · {b.carPlate}</span>}
        </div>
        <div className="truncate text-[12.5px] text-muted">{b.items.map((i) => i.name).join(', ')}</div>
      </div>
      <StatusBadge status={b.status} />
    </button>
  );
}


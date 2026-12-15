'use client';
import { motion } from 'motion/react';
import {
  BadgeCheck, CalendarClock, CalendarPlus, CalendarX2, CircleCheck, Hourglass, MapPin, MessageCircle, Navigation, Phone, Plus,
  ReceiptText, Sparkles, Star, Wallet, XCircle, type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useApp } from '@/components/ctx';
import { Page, useMainButton, useNav } from '@/components/nav';
import { BookingCard, DepositBadge, TimePicker, Timeline, tgLink, useCountdown, useDayLen } from '@/components/shared';
import { Button, Empty, IconButton, Skeleton, cx } from '@/components/ui/base';
import { Segmented, Stars, StarsInput, Textarea } from '@/components/ui/form';
import { CarPhoto } from '@/components/ui/car';
import { Lightbox, confirmDialog, toast } from '@/components/ui/overlay';
import { api, errMsg, refresh, useApi } from '@/lib/client/api';
import { callPhone, haptic, openLink } from '@/lib/client/tg';
import { fmtMoney } from '@/lib/shared/money';
import { cancelInfo } from '@/lib/shared/policy';
import { isActive } from '@/lib/shared/status';
import { fmtDate, fmtDuration, fmtWhen, localDateStr, localTimeStr, relDay } from '@/lib/shared/time';
import type { Booking, BookingStatus } from '@/lib/shared/types';

// ===================== Ro'yxat (tab) =====================

export default function MyBookings() {
  const nav = useNav();
  const { data, isLoading } = useApi<{ items: Booking[] }>('/bookings');
  const [seg, setSeg] = useState<'active' | 'history'>('active');
  const items = data?.items || [];
  const active = items.filter((b) => isActive(b.status)).sort((a, b) => a.startAt.localeCompare(b.startAt));
  const history = items.filter((b) => !isActive(b.status)).sort((a, b) => b.startAt.localeCompare(a.startAt));
  const list = seg === 'active' ? active : history;
  return (
    <Page
      title="Yozuvlarim"
      right={
        <IconButton label="Yangi yozuv" onClick={() => nav.push('book', {})} className="accent-bg">
          <Plus className="size-5" />
        </IconButton>
      }
    >
      <Segmented
        value={seg}
        onChange={setSeg}
        options={[
          { value: 'active', label: active.length ? `Faol · ${active.length}` : 'Faol' },
          { value: 'history', label: 'Tarix' },
        ]}
      />
      <div className="mt-4 space-y-2.5">
        {isLoading && !data && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[104px]" />)}
        {list.map((b, i) => (
          <motion.div key={b.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 6) * 0.03 }}>
            <BookingCard b={b} onClick={() => nav.push(b.status === 'awaiting_payment' ? 'pay' : 'booking', { id: b.id })} />
          </motion.div>
        ))}
      </div>
      {data && !list.length && (
        <Empty
          icon={<CalendarClock className="size-7" />}
          title={seg === 'active' ? "Faol yozuvlar yo'q" : "Tarix bo'sh"}
          text={seg === 'active' ? "Qulay vaqtni tanlang — bir daqiqada yozilasiz." : "Bajarilgan va bekor qilingan yozuvlar shu yerda ko'rinadi."}
          action={
            seg === 'active' ? (
              <Button icon={<CalendarPlus className="size-[18px]" />} onClick={() => nav.push('book', {})}>
                Yozilish
              </Button>
            ) : undefined
          }
        />
      )}
    </Page>
  );
}

// ===================== Yozuv tafsilotlari =====================

const HEAD: Record<BookingStatus, { icon: LucideIcon; tone: string; title: string }> = {
  awaiting_payment: { icon: Wallet, tone: 'text-warning bg-warning/12', title: 'Zakalat kutilmoqda' },
  payment_review: { icon: Hourglass, tone: 'text-info bg-info/12', title: "To'lov tekshirilmoqda" },
  pending: { icon: Hourglass, tone: 'text-warning bg-warning/12', title: 'Tasdiq kutilmoqda' },
  confirmed: { icon: CircleCheck, tone: 'text-success bg-success/12', title: 'Yozuv tasdiqlandi' },
  in_progress: { icon: Sparkles, tone: 'text-accent bg-accent/12', title: 'Mashinangiz ustida ishlanmoqda' },
  done: { icon: BadgeCheck, tone: 'text-[#5eead4] bg-[#2dd4bf]/12', title: 'Mashinangiz tayyor!' },
  cancelled: { icon: XCircle, tone: 'text-danger bg-danger/12', title: 'Yozuv bekor qilindi' },
  expired: { icon: CalendarX2, tone: 'text-muted bg-white/6', title: "To'lov muddati o'tdi" },
  no_show: { icon: CalendarX2, tone: 'text-muted bg-white/6', title: 'Tashrif amalga oshmadi' },
};

function headText(b: Booking, countdown: string) {
  switch (b.status) {
    case 'awaiting_payment':
      return countdown ? `Vaqt ${countdown} davomida siz uchun band. Zakalatni to'lab, chekni yuklang.` : "Zakalatni to'lab, chekni yuklang.";
    case 'payment_review':
      return 'Administrator chekni tekshirmoqda. Odatda 5–15 daqiqa oladi.';
    case 'pending':
      return 'Administrator tez orada yozuvingizni tasdiqlaydi.';
    case 'confirmed':
      return `Sizni ${fmtWhen(b.startAt).toLowerCase()} da kutamiz!`;
    case 'in_progress':
      return "Tayyor bo'lishi bilan botga xabar yuboramiz.";
    case 'done':
      return "Tashrifingiz uchun rahmat! Mashinangizni olib ketishingiz mumkin.";
    case 'cancelled':
      return b.cancelReason ? `Sabab: ${b.cancelReason}` : b.cancelledBy === 'studio' ? 'Studiya tomonidan bekor qilindi.' : 'Siz bekor qildingiz.';
    case 'expired':
      return "Zakalat vaqtida to'lanmagani uchun vaqt bo'shatildi. Qaytadan yozilishingiz mumkin.";
    case 'no_show':
      return "Belgilangan vaqtda tashrif bo'lmadi.";
  }
}

export function BookingScreen({ params }: { params: { id: number; fresh?: boolean } }) {
  const app = useApp();
  const nav = useNav();
  const dayLen = useDayLen();
  const s = app.settings;
  const { data: b, mutate, error } = useApi<Booking>(`/bookings/${params.id}`, {
    refreshInterval: (d) => (d && isActive(d.status) ? 20_000 : 0),
  });
  const [photo, setPhoto] = useState<string | null>(null);
  const cd = useCountdown(b?.status === 'awaiting_payment' ? b.holdExpiresAt : null);

  const info = b ? cancelInfo(s, b) : null;
  const reorder = () => nav.push('book', { serviceIds: b?.items.map((i) => i.serviceId) || [] });

  useMainButton(
    !b
      ? null
      : b.status === 'awaiting_payment'
        ? { text: "Zakalatni to'lash", onClick: () => nav.push('pay', { id: b.id }) }
        : b.status === 'done' && !b.review
          ? { text: 'Xizmatni baholash', onClick: () => nav.push('review', { id: b.id }) }
          : ['cancelled', 'expired', 'no_show', 'done'].includes(b.status)
            ? { text: 'Yana yozilish', tone: b.status === 'done' ? 'neutral' : 'accent', onClick: reorder }
            : null,
  );

  if (error && !b) {
    return (
      <Page title="Yozuv">
        <Empty icon={<CalendarX2 className="size-7" />} title="Yozuv topilmadi" text={error.message} />
      </Page>
    );
  }
  if (!b || !info) {
    return (
      <Page title="Yozuv">
        <div className="space-y-3">
          <Skeleton className="h-40" />
          <Skeleton className="h-24" />
          <Skeleton className="h-48" />
        </div>
      </Page>
    );
  }

  const h = HEAD[b.status];
  const Icon = h.icon;
  const paidDeposit = ['confirmed', 'refund_due', 'kept', 'submitted'].includes(b.depositStatus) ? b.depositAmount : 0;
  const rest = Math.max(0, b.total - (b.depositStatus === 'confirmed' ? b.depositAmount : 0));
  const endDate = localDateStr(b.endAt);
  const startDate = localDateStr(b.startAt);
  const closed = ['cancelled', 'expired', 'no_show'].includes(b.status);
  const st = s.studio;

  const cancel = async () => {
    const r = await confirmDialog({
      title: 'Yozuvni bekor qilasizmi?',
      message: info.message,
      confirmText: 'Bekor qilish',
      cancelText: 'Ortga',
      danger: true,
      input: { placeholder: 'Sababi (ixtiyoriy)' },
    });
    if (!r.ok) return;
    try {
      const nb = await api<Booking>(`/bookings/${b.id}/cancel`, { method: 'POST', body: { reason: r.value } });
      await mutate(nb, { revalidate: false });
      toast.success('Yozuv bekor qilindi');
      refresh(['/bootstrap', '/bookings', '/availability']);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <Page title={`Yozuv #${b.id}`} large={false}>
      <motion.div
        initial={params.fresh ? { opacity: 0, scale: 0.96 } : false}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', damping: 20, stiffness: 260 }}
        className="card relative mt-4 overflow-hidden p-5"
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(90% 120% at 100% 0%, color-mix(in oklab, var(--accent) 12%, transparent), transparent 60%)' }}
        />
        {params.fresh && (
          <div className="relative mb-3 inline-flex items-center gap-1.5 rounded-full bg-success/12 px-2.5 py-1 text-[12px] font-bold text-success">
            <CircleCheck className="size-3.5" /> Yozuvingiz qabul qilindi
          </div>
        )}
        <div className="relative flex items-start gap-3.5">
          <div className={cx('grid size-12 shrink-0 place-items-center rounded-2xl', h.tone)}>
            <Icon className="size-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[18px] font-bold leading-snug">{h.title}</div>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{headText(b, cd.expired ? '' : cd.text)}</p>
          </div>
        </div>
        {!closed && (
          <div className="relative mt-5 border-t border-line pt-4">
            <Timeline b={b} />
          </div>
        )}
      </motion.div>

      {/* Sana */}
      <div className="card mt-3 p-4">
        <div className="flex items-center gap-3.5">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-surface-3 text-accent">
            <CalendarClock className="size-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] text-muted">{relDay(startDate) === fmtDate(startDate) ? fmtDate(startDate) : `${relDay(startDate)} · ${fmtDate(startDate)}`}</div>
            <div className="mt-0.5 text-[19px] font-bold tabular">
              {localTimeStr(b.startAt)}
              <span className="text-faint"> → </span>
              {endDate !== startDate && <span className="text-[15px] font-semibold">{fmtDate(endDate, false)}, </span>}
              {localTimeStr(b.endAt)}
            </div>
            <div className="text-[12.5px] text-faint">Taxminiy davomiyligi: {fmtDuration(b.durationMin, dayLen)}</div>
          </div>
        </div>
      </div>

      {/* Mashina va xizmatlar */}
      <div className="card mt-3 p-4">
        <div className="flex items-center gap-3 border-b border-line pb-3.5">
          <CarPhoto model={b.carModel} carClass={b.carClass} className="h-9 w-[72px]" />
          <div className="min-w-0">
            <div className="truncate text-[15px] font-bold">{b.carModel}</div>
            <div className="text-[12.5px] text-muted">
              {s.carClasses.find((c) => c.key === b.carClass)?.name}
              {b.carPlate ? ` · ${b.carPlate}` : ''}
            </div>
          </div>
        </div>
        <div className="space-y-2 pt-3.5">
          {b.items.map((i) => (
            <div key={i.serviceId} className="flex items-start justify-between gap-3 text-[14px]">
              <span className="text-text/90">{i.name}</span>
              <span className="shrink-0 font-semibold tabular">{fmtMoney(i.price)}</span>
            </div>
          ))}
        </div>
        <div className="mt-3.5 space-y-1.5 border-t border-line pt-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[14px] text-muted">Jami</span>
            <span className="text-[17px] font-bold tabular">{fmtMoney(b.total)}</span>
          </div>
          {b.depositStatus !== 'none' && (
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-[14px] text-muted">
                Zakalat <DepositBadge status={b.depositStatus} />
              </span>
              <span className="text-[14px] font-semibold tabular">{fmtMoney(b.depositAmount)}</span>
            </div>
          )}
          {!closed && paidDeposit > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-[14px] text-muted">Xizmatdan keyin to&apos;lanadi</span>
              <span className="text-[14px] font-semibold tabular">{fmtMoney(rest)}</span>
            </div>
          )}
        </div>
        {b.comment && <div className="mt-3 rounded-xl bg-white/4 px-3 py-2 text-[13px] text-muted">{b.comment}</div>}
      </div>

      {/* Foto-hisobot */}
      {!!b.photos?.length && (
        <div className="card mt-3 p-4">
          <div className="mb-3 text-[12px] font-bold uppercase tracking-wider text-faint">Foto-hisobot</div>
          <div className="grid grid-cols-3 gap-2">
            {b.photos.map((p) => (
              <button key={p.id} onClick={() => setPhoto(p.url)} className="tap aspect-square overflow-hidden rounded-xl hairline">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Baho */}
      {b.status === 'done' &&
        (b.review ? (
          <div className="card mt-3 p-4">
            <div className="mb-2 text-[12px] font-bold uppercase tracking-wider text-faint">Sizning bahoingiz</div>
            <Stars value={b.review.rating} size={18} />
            {b.review.text && <p className="mt-2 text-[14px] leading-relaxed text-text/90">{b.review.text}</p>}
            {b.review.reply && (
              <div className="mt-3 rounded-xl bg-accent/8 px-3 py-2.5 text-[13px] leading-relaxed">
                <b className="text-accent">Studiya javobi:</b> {b.review.reply}
              </div>
            )}
          </div>
        ) : (
          <button onClick={() => nav.push('review', { id: b.id })} className="tap card mt-3 flex w-full items-center gap-3.5 p-4 text-left">
            <div className="grid size-12 place-items-center rounded-2xl bg-accent/12 text-accent">
              <Star className="size-6" />
            </div>
            <div className="flex-1">
              <div className="text-[15px] font-bold">Xizmatimizni baholang</div>
              <div className="text-[13px] text-muted">Fikringiz biz uchun juda muhim</div>
            </div>
          </button>
        ))}

      {/* Manzil va aloqa */}
      {!closed && b.status !== 'done' && (st.address || st.phone) && (
        <div className="card mt-3 overflow-hidden">
          {st.address && (
            <button
              onClick={() => st.mapUrl && openLink(st.mapUrl)}
              className={cx('flex w-full items-center gap-3 px-4 py-3.5 text-left', st.mapUrl && 'tap')}
            >
              <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-3 text-accent">
                <MapPin className="size-[18px]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[14.5px] font-semibold leading-snug">{st.address}</div>
                {st.landmark && <div className="text-[12.5px] text-muted">Mo&apos;ljal: {st.landmark}</div>}
              </div>
              {st.mapUrl && <Navigation className="size-4 text-accent" />}
            </button>
          )}
          <div className="grid grid-cols-2 gap-2 border-t border-line p-3">
            {st.phone && (
              <Button variant="secondary" size="sm" className="h-11" icon={<Phone className="size-4" />} onClick={() => callPhone(st.phone)}>
                Qo&apos;ng&apos;iroq
              </Button>
            )}
            {st.telegram && (
              <Button variant="secondary" size="sm" className="h-11" icon={<MessageCircle className="size-4" />} onClick={() => openLink(tgLink(st.telegram))}>
                Yozish
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Amallar */}
      {(info.canReschedule || info.canCancel) && (
        <div className="mt-6 space-y-2.5">
          {info.canReschedule && b.status !== 'awaiting_payment' && (
            <Button variant="secondary" className="w-full" icon={<CalendarClock className="size-[18px]" />} onClick={() => nav.push('reschedule', { id: b.id })}>
              Boshqa vaqtga ko&apos;chirish
            </Button>
          )}
          {info.canCancel && (
            <Button variant="ghost" className="w-full text-danger" icon={<XCircle className="size-[18px]" />} onClick={cancel}>
              Yozuvni bekor qilish
            </Button>
          )}
          <p className="px-2 text-center text-[12px] leading-relaxed text-faint">
            {s.cancel.mode === 'refund' && info.hasDeposit
              ? `Zakalat ${s.cancel.hours} soatdan oldin bekor qilinsa qaytariladi.`
              : s.cancel.mode === 'transfer' && info.hasDeposit
                ? `Zakalat qaytarilmaydi, ammo ${s.cancel.hours} soatdan oldin ko'chirish mumkin.`
                : ''}
          </p>
        </div>
      )}

      {b.receiptUrl && (
        <button onClick={() => setPhoto(b.receiptUrl!)} className="tap mx-auto mt-4 flex items-center gap-1.5 text-[13px] font-semibold text-muted">
          <ReceiptText className="size-4" /> Yuborilgan chek
        </button>
      )}

      <Lightbox src={photo} onClose={() => setPhoto(null)} />
    </Page>
  );
}

// ===================== Ko'chirish =====================

export function RescheduleScreen({ params }: { params: { id: number; admin?: boolean } }) {
  const nav = useNav();
  const key = params.admin ? `/admin/bookings/${params.id}` : `/bookings/${params.id}`;
  const { data } = useApi<Booking | { booking: Booking }>(key);
  const b = data ? ('booking' in data ? data.booking : data) : null;
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!b || !date || !time) return;
    setBusy(true);
    try {
      await api(params.admin ? `/admin/bookings/${b.id}/reschedule` : `/bookings/${b.id}/reschedule`, { method: 'POST', body: { date, time } });
      haptic.success();
      toast.success("Yozuv yangi vaqtga ko'chirildi");
      refresh(['/bootstrap', '/bookings', '/availability', '/admin']);
      nav.pop();
    } catch (e) {
      toast.error(errMsg(e));
      refresh('/availability');
    } finally {
      setBusy(false);
    }
  };

  useMainButton({
    text: date && time ? `Ko'chirish · ${relDay(date)}, ${time}` : 'Yangi vaqtni tanlang',
    disabled: !date || !time,
    loading: busy,
    onClick: save,
  });

  return (
    <Page title="Boshqa vaqtga ko'chirish" subtitle={b ? `Hozirgi vaqt: ${fmtWhen(b.startAt)}` : undefined}>
      {!b ? (
        <Skeleton className="h-60" />
      ) : (
        <TimePicker
          serviceIds={b.items.map((i) => i.serviceId)}
          carClass={b.carClass}
          exclude={b.id}
          date={date}
          time={time}
          onChange={(d, t) => {
            setDate(d);
            setTime(t);
          }}
        />
      )}
    </Page>
  );
}

// ===================== Baho berish =====================

const TAGS = ['Sifatli ish', 'Tez bajarildi', 'Xushmuomala xodimlar', 'Toza va shinam', 'Narxi munosib'];
const RATE_TEXT = ['', 'Juda yomon', 'Yomon', "O'rtacha", 'Yaxshi', "A'lo!"];

export function ReviewScreen({ params }: { params: { id: number } }) {
  const nav = useNav();
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    try {
      const full = [tags.join(', '), text.trim()].filter(Boolean).join('. ');
      await api(`/bookings/${params.id}/review`, { method: 'POST', body: { rating, text: full } });
      haptic.success();
      toast.success('Rahmat! Fikringiz biz uchun muhim');
      refresh([`/bookings/${params.id}`, '/reviews', '/bootstrap']);
      nav.pop();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  useMainButton({ text: rating ? 'Bahoni yuborish' : 'Yulduzchani tanlang', disabled: !rating, loading: busy, onClick: send });

  return (
    <Page title="Baho berish" large={false}>
      <div className="flex flex-col items-center pt-10 text-center">
        <div className="grid size-16 place-items-center rounded-3xl bg-accent/12 text-accent">
          <Star className="size-8" />
        </div>
        <h1 className="mt-5 text-[24px] font-extrabold tracking-tight">Xizmat sizga yoqdimi?</h1>
        <p className="mt-1.5 text-[14px] text-muted">Bahoyingiz boshqa mijozlarga tanlov qilishda yordam beradi</p>
        <div className="mt-7">
          <StarsInput value={rating} onChange={setRating} />
        </div>
        <div className="mt-2 h-6 text-[15px] font-bold text-accent">{RATE_TEXT[rating]}</div>
      </div>
      {rating > 0 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6">
          <div className="flex flex-wrap justify-center gap-2">
            {TAGS.map((t) => {
              const on = tags.includes(t);
              return (
                <button
                  key={t}
                  onClick={() => {
                    haptic.select();
                    setTags((v) => (on ? v.filter((x) => x !== t) : [...v, t]));
                  }}
                  className={cx('tap h-9 rounded-full px-3.5 text-[13px] font-semibold', on ? 'accent-bg' : 'bg-surface-2 text-muted hairline')}
                >
                  {t}
                </button>
              );
            })}
          </div>
          <Textarea className="mt-5" rows={4} placeholder="Fikringizni yozing (ixtiyoriy)" value={text} onChange={(e) => setText(e.target.value.slice(0, 900))} />
        </motion.div>
      )}
    </Page>
  );
}


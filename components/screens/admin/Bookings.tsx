'use client';
import {
  BellRing, CalendarClock, CalendarDays, Camera, Check, ChevronLeft, ChevronRight, CircleCheck, Copy, PencilLine, Phone, Plus,
  ReceiptText, Send, Undo2, UserX, Wallet, X, XCircle, type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/ctx';
import { Page, useMainButton, useNav } from '@/components/nav';
import {
  BookingCard, ClassPicker, DepositBadge, LOG_LABEL, SearchBox, StatusBadge, TimePicker, priceOf, useDayLen, useDebounced,
} from '@/components/shared';
import { Badge, Button, Empty, IconButton, Skeleton, cx } from '@/components/ui/base';
import { Field, Input, MoneyInput, PhoneInput, SwitchRow, Textarea } from '@/components/ui/form';
import { CarPhoto } from '@/components/ui/car';
import { PickButton } from '@/components/ui/media';
import { Lightbox, Sheet, confirmDialog, toast } from '@/components/ui/overlay';
import { api, errMsg, refresh, uploadImage, useApi } from '@/lib/client/api';
import { callPhone, copyText, haptic, openLink } from '@/lib/client/tg';
import { suggestModels, guessClass } from '@/lib/shared/cars';
import { fmtMoney } from '@/lib/shared/money';
import { fmtPhone, isValidPhone, normalizePhone } from '@/lib/shared/phone';
import type { CancelInfo } from '@/lib/shared/policy';
import {
  addDays, fmtDate, fmtDateShort, fmtDuration, isValidDateStr, isValidTimeStr, localDateStr, localTimeStr, relDay, todayStr,
} from '@/lib/shared/time';
import type { Booking, CarClassKey } from '@/lib/shared/types';

// ===================== Ro'yxat =====================

const FILTERS_ADMIN: [string, string][] = [
  ['action', 'Diqqat'],
  ['today', 'Bugun'],
  ['upcoming', 'Kelgusi'],
  ['date', 'Sana'],
  ['unpaid', "To'lanmagan"],
  ['past', "O'tgan"],
  ['cancelled', 'Bekor'],
  ['all', 'Barchasi'],
];
const FILTERS_MASTER: [string, string][] = [
  ['today', 'Bugun'],
  ['upcoming', 'Kelgusi'],
  ['date', 'Sana'],
  ['past', "O'tgan"],
];

export function AdminBookings({ params }: { params: { filter?: string; date?: string } }) {
  const app = useApp();
  const nav = useNav();
  const filters = app.isAdmin ? FILTERS_ADMIN : FILTERS_MASTER;
  const [filter, setFilter] = useState(params.filter && filters.some((f) => f[0] === params.filter) ? params.filter : filters[0][0]);
  const [date, setDate] = useState(params.date || todayStr());
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim(), 350);
  const key = `/admin/bookings?filter=${dq ? 'all' : filter}${filter === 'date' && !dq ? `&date=${date}` : ''}${dq ? `&q=${encodeURIComponent(dq)}` : ''}`;
  const { data, isLoading } = useApi<{ items: Booking[] }>(key, { refreshInterval: 30_000 });
  const items = data?.items || [];
  const grouped = !['today', 'date', 'action', 'unpaid', 'cancelled'].includes(filter) || !!dq;
  const groups = useMemo(() => {
    if (!grouped) return [{ day: '', items }];
    const m = new Map<string, Booking[]>();
    for (const b of items) {
      const d = localDateStr(b.startAt);
      m.set(d, [...(m.get(d) || []), b]);
    }
    return Array.from(m.entries()).map(([day, list]) => ({ day, items: list }));
  }, [items, grouped]);

  return (
    <Page
      title="Yozuvlar"
      right={
        app.isAdmin ? (
          <IconButton label="Yangi yozuv" className="accent-bg" onClick={() => nav.push('a-new-booking', { date: filter === 'date' ? date : undefined })}>
            <Plus className="size-5" />
          </IconButton>
        ) : undefined
      }
    >
      <SearchBox value={q} onChange={setQ} placeholder="Ism, telefon, mashina yoki #raqam" />
      {!dq && (
        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {filters.map(([k, label]) => (
            <button
              key={k}
              onClick={() => {
                haptic.select();
                setFilter(k);
              }}
              className={cx('tap h-9 shrink-0 rounded-full px-3.5 text-[13.5px] font-semibold', filter === k ? 'bg-text text-bg' : 'bg-surface-2 text-muted hairline')}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {filter === 'date' && !dq && (
        <div className="mt-3 flex items-center gap-2">
          <IconButton label="Oldingi kun" onClick={() => setDate(addDays(date, -1))}>
            <ChevronLeft className="size-5" />
          </IconButton>
          <label className="tap relative flex h-10 flex-1 items-center justify-center rounded-full bg-surface-2 text-[14px] font-semibold hairline">
            {relDay(date) === fmtDate(date) ? fmtDate(date) : `${relDay(date)}, ${fmtDate(date, false)}`}
            <input
              type="date"
              value={date}
              onChange={(e) => isValidDateStr(e.target.value) && setDate(e.target.value)}
              className="absolute inset-0 opacity-0"
            />
          </label>
          <IconButton label="Keyingi kun" onClick={() => setDate(addDays(date, 1))}>
            <ChevronRight className="size-5" />
          </IconButton>
        </div>
      )}

      <div className="mt-4 space-y-5">
        {isLoading && !data && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[104px]" />)}
        {groups.map((g) => (
          <section key={g.day || 'all'}>
            {g.day && (
              <div className="mb-2 px-1 text-[12.5px] font-bold uppercase tracking-wider text-faint">
                {relDay(g.day) === fmtDate(g.day) ? fmtDate(g.day) : `${relDay(g.day)} · ${fmtDate(g.day, false)}`}
              </div>
            )}
            <div className="space-y-2.5">
              {g.items.map((b) => (
                <BookingCard key={b.id} b={b} admin onClick={() => nav.push('a-booking', { id: b.id })} />
              ))}
            </div>
          </section>
        ))}
        {data && !items.length && (
          <Empty
            icon={<CalendarDays className="size-7" />}
            title={dq ? 'Hech narsa topilmadi' : filter === 'action' ? 'Hammasi joyida!' : "Yozuvlar yo'q"}
            text={filter === 'action' && !dq ? "Tekshirilishi kerak bo'lgan chek yoki tasdiq yo'q." : undefined}
          />
        )}
      </div>
    </Page>
  );
}

// ===================== Yozuv (admin) =====================

interface AdminBookingResp {
  booking: Booking;
  log: { at: string; actor: string; action: string; note: string }[];
  client: { username: string; reachable: boolean; bookings: number; visits: number };
  policy: CancelInfo;
}

type Act = { key: string; label: string; icon: LucideIcon; tone?: 'danger'; run: () => void };

export function AdminBooking({ params }: { params: { id: number } }) {
  const app = useApp();
  const nav = useNav();
  const dayLen = useDayLen();
  const key = `/admin/bookings/${params.id}`;
  const { data, mutate, error } = useApi<AdminBookingResp>(key, { refreshInterval: 30_000 });
  const [busy, setBusy] = useState<string | null>(null);
  const [light, setLight] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [uploading, setUploading] = useState(0);
  const b = data?.booking;

  const act = async (action: string, extra: Record<string, unknown> = {}, okText?: string) => {
    if (!b) return;
    setBusy(action);
    try {
      await api(`/admin/bookings/${b.id}/action`, { method: 'POST', body: { action, ...extra } });
      haptic.success();
      if (okText) toast.success(okText);
      await mutate();
      refresh(['/admin/dashboard', '/admin/bookings']);
    } catch (e) {
      toast.error(errMsg(e));
      mutate();
    } finally {
      setBusy(null);
    }
  };

  const reject = async () => {
    const r = await confirmDialog({
      title: 'Chekni rad etasizmi?',
      message: 'Mijozga sababi bilan xabar boradi va u chekni qayta yuklay oladi.',
      confirmText: 'Rad etish',
      danger: true,
      input: { placeholder: "Sababi: masalan, summa to'liq emas", required: true },
    });
    if (r.ok) act('payment_reject', { reason: r.value }, 'Chek rad etildi');
  };

  const simple = async (action: string, title: string, message: string, okText: string, danger = false) => {
    const r = await confirmDialog({ title, message, confirmText: 'Ha', danger });
    if (r.ok) act(action, {}, okText);
  };

  const remind = async () => {
    if (!b) return;
    try {
      await api(`/admin/bookings/${b.id}/notify`, { method: 'POST' });
      toast.success('Eslatma yuborildi');
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const uploadPhotos = async (files: File[]) => {
    if (!b) return;
    setUploading(files.length);
    let ok = 0;
    for (const f of files) {
      try {
        await uploadImage(`/admin/bookings/${b.id}/photos`, f, undefined, 1600);
        ok++;
      } catch (e) {
        toast.error(errMsg(e));
        break;
      } finally {
        setUploading((n) => Math.max(0, n - 1));
      }
    }
    if (ok) {
      haptic.success();
      await mutate();
    }
  };

  const delPhoto = async (imageId: string) => {
    if (!b) return;
    await api(`/admin/bookings/${b.id}/photos/${imageId}`, { method: 'DELETE' }).catch((e) => toast.error(errMsg(e)));
    mutate();
  };

  const sendPhotos = async () => {
    if (!b) return;
    const markDone = b.status === 'in_progress' || b.status === 'confirmed';
    const r = await confirmDialog({
      title: 'Foto-hisobotni yuborasizmi?',
      message: markDone ? "Rasmlar mijozga botda yuboriladi va yozuv «Tayyor» holatiga o'tadi." : 'Rasmlar mijozga botda yuboriladi.',
      confirmText: 'Yuborish',
      input: { placeholder: 'Izoh (ixtiyoriy)' },
    });
    if (!r.ok) return;
    setBusy('photos');
    try {
      const res = await api<{ sent: number }>(`/admin/bookings/${b.id}/photos/send`, { method: 'POST', body: { markDone, caption: r.value } });
      toast.success(`${res.sent} ta rasm yuborildi`);
      await mutate();
      refresh(['/admin/dashboard', '/admin/bookings']);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  // ---- Asosiy amal (pastki tugma) ----
  let primary: { text: string; run: () => void } | null = null;
  if (b) {
    const isAdmin = app.isAdmin;
    if (b.status === 'payment_review' && isAdmin) primary = { text: "To'lovni tasdiqlash", run: () => act('payment_ok', {}, "To'lov tasdiqlandi") };
    else if (b.status === 'pending' && isAdmin) primary = { text: 'Yozuvni tasdiqlash', run: () => act('confirm', {}, 'Tasdiqlandi') };
    else if (b.status === 'confirmed') primary = { text: 'Ishni boshlash', run: () => act('start', {}, 'Ish boshlandi') };
    else if (b.status === 'in_progress') primary = { text: 'Ish tayyor', run: () => simple('done', 'Ish tayyormi?', 'Mijozga «mashinangiz tayyor» xabari boradi.', 'Yakunlandi') };
    else if (b.depositStatus === 'refund_due' && isAdmin)
      primary = { text: 'Zakalat qaytarildi', run: () => simple('refunded', 'Zakalat qaytarildimi?', `${fmtMoney(b.depositAmount)} mijozga qaytarilganini tasdiqlang.`, 'Belgilandi') };
  }
  useMainButton(primary ? { text: primary.text, loading: !!busy, onClick: primary.run } : null);

  if (error && !data) {
    return (
      <Page title="Yozuv">
        <Empty icon={<XCircle className="size-7" />} title="Yozuv topilmadi" text={error.message} />
      </Page>
    );
  }
  if (!b || !data) {
    return (
      <Page title="Yozuv">
        <div className="space-y-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
        </div>
      </Page>
    );
  }

  // ---- Qo'shimcha amallar ----
  const acts: Act[] = [];
  if (app.isAdmin) {
    if (b.status === 'payment_review') acts.push({ key: 'reject', label: 'Chekni rad etish', icon: X, tone: 'danger', run: reject });
    if (['awaiting_payment', 'expired'].includes(b.status)) {
      acts.push({ key: 'paid', label: "To'lov olindi deb belgilash", icon: Wallet, run: () => simple('payment_ok', "To'lov olindimi?", "Zakalat to'langan deb belgilanadi va yozuv tasdiqlanadi.", 'Tasdiqlandi') });
      acts.push({ key: 'confirm', label: 'Zakalatsiz tasdiqlash', icon: CircleCheck, run: () => simple('confirm', 'Zakalatsiz tasdiqlaysizmi?', 'Yozuv zakalat olinmasdan tasdiqlanadi.', 'Tasdiqlandi') });
    }
    if (['payment_review', 'pending', 'confirmed'].includes(b.status)) {
      acts.push({ key: 'move', label: "Boshqa vaqtga ko'chirish", icon: CalendarClock, run: () => nav.push('reschedule', { id: b.id, admin: true }) });
    }
    if (b.status === 'confirmed' && b.userId) acts.push({ key: 'remind', label: 'Mijozga eslatma yuborish', icon: BellRing, run: remind });
    if (b.status === 'confirmed') acts.push({ key: 'noshow', label: 'Mijoz kelmadi', icon: UserX, run: () => simple('no_show', 'Mijoz kelmadimi?', "Yozuv «Kelmadi» deb belgilanadi. To'langan zakalat ushlab qolinadi.", 'Belgilandi', true) });
    if (b.depositStatus === 'refund_due') acts.push({ key: 'keep', label: 'Zakalatni ushlab qolish', icon: Wallet, run: () => simple('keep_deposit', 'Zakalat ushlab qolinsinmi?', 'Zakalat qaytarilmaydi deb belgilanadi.', 'Belgilandi') });
    if (b.depositStatus === 'kept') acts.push({ key: 'refund', label: 'Zakalat qaytarildi', icon: Undo2, run: () => simple('refunded', 'Zakalat qaytarildimi?', 'Mijozga xabar boradi.', 'Belgilandi') });
    if (['awaiting_payment', 'payment_review', 'pending', 'confirmed', 'in_progress'].includes(b.status))
      acts.push({ key: 'cancel', label: 'Yozuvni bekor qilish', icon: XCircle, tone: 'danger', run: () => setCancelOpen(true) });
  }

  const start = localDateStr(b.startAt);
  const end = localDateStr(b.endAt);
  const cls = app.settings.carClasses.find((c) => c.key === b.carClass)?.name;
  const showPhotos = ['confirmed', 'in_progress', 'done'].includes(b.status) || !!b.photos?.length;

  return (
    <Page title={`Yozuv #${b.id}`} large={false}>
      {/* Sarlavha */}
      <div className="pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={b.status} />
          <DepositBadge status={b.depositStatus} />
          <Badge>{b.source === 'admin' ? 'Admin yozgan' : 'Ilova orqali'}</Badge>
        </div>
        <h1 className="mt-3 text-[26px] font-extrabold leading-tight tracking-tight">{b.clientName}</h1>
        <div className="mt-1 text-[14.5px] font-semibold text-muted">
          {relDay(start) === fmtDate(start) ? fmtDate(start) : `${relDay(start)}, ${fmtDate(start, false)}`} · {localTimeStr(b.startAt)} →{' '}
          {end !== start ? `${fmtDateShort(end)} ` : ''}
          {localTimeStr(b.endAt)}
        </div>
      </div>

      {/* Mijoz */}
      <div className="card mt-5 p-4">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-bold tabular">{fmtPhone(b.clientPhone)}</div>
            <div className="mt-0.5 text-[12.5px] text-muted">
              {data.client.bookings} ta yozuv · {data.client.visits} ta tashrif
              {b.userId ? (data.client.reachable ? ' · botda faol' : ' · botga yozolmaydi') : ''}
            </div>
          </div>
          <IconButton label="Nusxalash" onClick={async () => (await copyText(b.clientPhone)) && toast.success('Raqam nusxalandi')}>
            <Copy className="size-[18px]" />
          </IconButton>
          <IconButton label="Qo'ng'iroq" className="accent-bg" onClick={() => callPhone(b.clientPhone)}>
            <Phone className="size-[18px]" />
          </IconButton>
        </div>
        {(data.client.username || app.isAdmin) && (
          <div className="mt-3 flex gap-2 border-t border-line pt-3">
            {data.client.username && (
              <Button variant="secondary" size="sm" className="flex-1" icon={<Send className="size-4" />} onClick={() => openLink(`https://t.me/${data.client.username}`)}>
                @{data.client.username}
              </Button>
            )}
            {app.isAdmin && (
              <Button
                variant="secondary"
                size="sm"
                className="flex-1"
                onClick={() => nav.push('a-client', { userId: b.userId, phone: b.clientPhone, name: b.clientName })}
              >
                Mijoz tarixi
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Mashina va xizmatlar */}
      <div className="card mt-3 p-4">
        <div className="flex items-center gap-3 border-b border-line pb-3.5">
          <CarPhoto model={b.carModel} carClass={b.carClass} className="h-9 w-[72px]" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-bold">{b.carModel}</div>
            <div className="text-[12.5px] text-muted">
              {cls}
              {b.carPlate ? ` · ${b.carPlate}` : ''}
              {b.carColor ? ` · ${b.carColor}` : ''}
            </div>
          </div>
        </div>
        <div className="space-y-2 pt-3.5">
          {b.items.map((i) => (
            <div key={i.serviceId} className="flex items-start justify-between gap-3 text-[14px]">
              <span className="text-text/90">
                {i.name} <span className="text-faint">· {fmtDuration(i.durationMin, dayLen)}</span>
              </span>
              <span className="shrink-0 font-semibold tabular">{fmtMoney(i.price)}</span>
            </div>
          ))}
        </div>
        <div className="mt-3.5 space-y-1.5 border-t border-line pt-3.5 text-[14px]">
          <div className="flex justify-between">
            <span className="text-muted">Jami</span>
            <span className="text-[17px] font-bold tabular">{fmtMoney(b.total)}</span>
          </div>
          {b.depositStatus !== 'none' && (
            <div className="flex justify-between">
              <span className="text-muted">Zakalat</span>
              <span className="font-semibold tabular">{fmtMoney(b.depositAmount)}</span>
            </div>
          )}
          {b.depositStatus === 'confirmed' && (
            <div className="flex justify-between">
              <span className="text-muted">Qolgan to&apos;lov</span>
              <span className="font-bold tabular text-accent">{fmtMoney(Math.max(0, b.total - b.depositAmount))}</span>
            </div>
          )}
        </div>
        {app.isAdmin && (
          <button onClick={() => setEditOpen(true)} className="tap mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-accent">
            <PencilLine className="size-4" /> Narx va izohni tahrirlash
          </button>
        )}
      </div>

      {/* Chek */}
      {b.receiptUrl && (
        <button onClick={() => setLight(b.receiptUrl!)} className="tap card mt-3 flex w-full items-center gap-3.5 p-3 text-left">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={b.receiptUrl} alt="" className="size-16 rounded-xl object-cover hairline" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[15px] font-bold">
              <ReceiptText className="size-4 text-accent" /> To&apos;lov cheki
            </div>
            <div className="mt-0.5 text-[13px] text-muted">
              {fmtMoney(b.depositAmount)} · kattalashtirish uchun bosing
            </div>
          </div>
        </button>
      )}

      {(b.comment || b.adminNote || b.depositNote || b.cancelReason) && (
        <div className="card mt-3 space-y-2.5 p-4 text-[13.5px] leading-relaxed">
          {b.comment && (
            <div>
              <span className="font-semibold text-muted">Mijoz izohi: </span>
              {b.comment}
            </div>
          )}
          {b.adminNote && (
            <div>
              <span className="font-semibold text-accent">Admin eslatmasi: </span>
              {b.adminNote}
            </div>
          )}
          {b.depositNote && (
            <div>
              <span className="font-semibold text-muted">To&apos;lov izohi: </span>
              {b.depositNote}
            </div>
          )}
          {b.cancelReason && (
            <div>
              <span className="font-semibold text-danger">Bekor qilish sababi: </span>
              {b.cancelReason}
            </div>
          )}
        </div>
      )}

      {/* Foto-hisobot */}
      {showPhotos && (
        <div className="card mt-3 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-[12px] font-bold uppercase tracking-wider text-faint">Foto-hisobot</div>
            <span className="text-[12px] text-faint">{b.photos?.length || 0}/10</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {b.photos?.map((p) => (
              <div key={p.id} className="relative aspect-square">
                <button onClick={() => setLight(p.url)} className="tap h-full w-full overflow-hidden rounded-xl hairline">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="" className="h-full w-full object-cover" />
                </button>
                <button
                  aria-label="O'chirish"
                  onClick={() => delPhoto(p.id)}
                  className="tap absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-black/80 text-white ring-1 ring-white/20"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            {(b.photos?.length || 0) < 10 && (
              <PickButton
                multiple
                onPick={(f) => uploadPhotos(f.slice(0, 10 - (b.photos?.length || 0)))}
                className="tap grid aspect-square place-items-center rounded-xl border-[1.5px] border-dashed border-white/15 bg-surface-2 text-accent"
              >
                {uploading ? <span className="text-[12px] font-bold">{uploading}…</span> : <Camera className="size-6" />}
              </PickButton>
            )}
          </div>
          {!!b.photos?.length && b.userId && (
            <Button variant="secondary" className="mt-3 w-full" loading={busy === 'photos'} icon={<Send className="size-4" />} onClick={sendPhotos}>
              Mijozga yuborish
            </Button>
          )}
          {!b.userId && <p className="mt-3 text-[12px] text-faint">Mijoz botdan foydalanmagani uchun rasmlarni bot orqali yuborib bo&apos;lmaydi.</p>}
        </div>
      )}

      {/* Amallar */}
      {acts.length > 0 && (
        <div className="card mt-3 divide-y divide-line overflow-hidden">
          {acts.map((a) => {
            const I = a.icon;
            return (
              <button key={a.key} onClick={a.run} disabled={!!busy} className="tap flex w-full items-center gap-3 px-4 py-3.5 text-left disabled:opacity-50">
                <I className={cx('size-5', a.tone === 'danger' ? 'text-danger' : 'text-accent')} />
                <span className={cx('flex-1 text-[15px] font-semibold', a.tone === 'danger' && 'text-danger')}>{a.label}</span>
                <ChevronRight className="size-4 text-faint" />
              </button>
            );
          })}
        </div>
      )}

      {/* Tarix */}
      {data.log.length > 0 && (
        <div className="mt-6">
          <div className="mb-3 px-1 text-[12px] font-bold uppercase tracking-wider text-faint">Tarix</div>
          <div className="relative space-y-4 pl-5">
            <div className="absolute bottom-2 left-[5px] top-2 w-px bg-line-2" />
            {data.log.map((l, i) => (
              <div key={i} className="relative">
                <div className={cx('absolute -left-5 top-1.5 size-2.5 rounded-full ring-4 ring-bg', i === data.log.length - 1 ? 'bg-accent' : 'bg-surface-3')} />
                <div className="text-[14px] font-semibold">{LOG_LABEL[l.action] || l.action}</div>
                <div className="text-[12.5px] text-faint">
                  {fmtDateShort(l.at)}, {localTimeStr(l.at)} · {l.actor === 'client' ? 'Mijoz' : l.actor}
                </div>
                {l.note && <div className="mt-0.5 text-[12.5px] text-muted">{l.note}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      <Lightbox src={light} onClose={() => setLight(null)} />
      <CancelSheet open={cancelOpen} onClose={() => setCancelOpen(false)} b={b} onDone={(extra) => act('cancel', extra, 'Yozuv bekor qilindi')} />
      <EditSheet open={editOpen} onClose={() => setEditOpen(false)} b={b} onSaved={() => mutate()} />
    </Page>
  );
}

function CancelSheet({ open, onClose, b, onDone }: { open: boolean; onClose: () => void; b: Booking; onDone: (x: Record<string, unknown>) => void }) {
  const [reason, setReason] = useState('');
  const [refund, setRefund] = useState(true);
  const [notify, setNotify] = useState(true);
  const paid = ['confirmed', 'submitted'].includes(b.depositStatus) && b.depositAmount > 0;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Yozuvni bekor qilish"
      footer={
        <Button
          variant="danger"
          className="w-full"
          onClick={() => {
            onClose();
            onDone({ reason, refund: paid ? refund : undefined, silent: !notify });
          }}
        >
          Bekor qilish
        </Button>
      }
    >
      <Field label="Sababi">
        <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value.slice(0, 300))} placeholder="Masalan: usta kasal bo'lib qoldi" />
      </Field>
      <div className="card mt-4 divide-y divide-line overflow-hidden">
        {paid && (
          <SwitchRow
            title={`Zakalatni qaytarish (${fmtMoney(b.depositAmount)})`}
            subtitle={refund ? "«Qaytarilishi kerak» ro'yxatiga tushadi" : 'Zakalat ushlab qolinadi'}
            checked={refund}
            onChange={setRefund}
          />
        )}
        {b.userId && <SwitchRow title="Mijozga xabar yuborish" subtitle="Botda bekor qilinganligi haqida xabar" checked={notify} onChange={setNotify} />}
      </div>
    </Sheet>
  );
}

function EditSheet({ open, onClose, b, onSaved }: { open: boolean; onClose: () => void; b: Booking; onSaved: () => void }) {
  const [total, setTotal] = useState(b.total);
  const [deposit, setDeposit] = useState(b.depositAmount);
  const [note, setNote] = useState(b.adminNote);
  const [plate, setPlate] = useState(b.carPlate);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setTotal(b.total);
      setDeposit(b.depositAmount);
      setNote(b.adminNote);
      setPlate(b.carPlate);
    }
  }, [open, b]);
  const save = async () => {
    setBusy(true);
    try {
      await api(`/admin/bookings/${b.id}`, { method: 'PATCH', body: { total, depositAmount: deposit, adminNote: note, carPlate: plate } });
      toast.success('Saqlandi');
      onSaved();
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Tahrirlash"
      footer={
        <Button className="w-full" loading={busy} onClick={save}>
          Saqlash
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label="Jami narx" hint="Mashina holatiga qarab o'zgartirish mumkin">
          <MoneyInput value={total} onChange={setTotal} />
        </Field>
        <Field label="Zakalat summasi">
          <MoneyInput value={deposit} onChange={setDeposit} />
        </Field>
        <Field label="Davlat raqami">
          <Input value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase().slice(0, 12))} placeholder="01 A 123 BC" />
        </Field>
        <Field label="Admin eslatmasi" hint="Faqat xodimlar ko'radi">
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value.slice(0, 1000))} />
        </Field>
      </div>
    </Sheet>
  );
}

// ===================== Yangi yozuv (admin) =====================

export function AdminNewBooking({ params }: { params: { date?: string } }) {
  const app = useApp();
  const nav = useNav();
  const dayLen = useDayLen();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [model, setModel] = useState('');
  const [cls, setCls] = useState<CarClassKey>('sedan');
  const [plate, setPlate] = useState('');
  const [sel, setSel] = useState<number[]>([]);
  const [manual, setManual] = useState(false);
  const [date, setDate] = useState<string | null>(params.date || null);
  const [time, setTime] = useState<string | null>(null);
  const [mDate, setMDate] = useState(params.date || todayStr());
  const [mTime, setMTime] = useState('10:00');
  const [force, setForce] = useState(false);
  const [deposit, setDeposit] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const chosen = app.services.filter((s) => sel.includes(s.id));
  const total = chosen.reduce((a, s) => a + priceOf(s, cls), 0);
  const duration = chosen.reduce((a, s) => a + s.durationMin, 0);
  const fDate = manual ? mDate : date;
  const fTime = manual ? mTime : time;
  const ready = name.trim().length >= 2 && isValidPhone(phone) && model.trim().length >= 2 && sel.length > 0 && !!fDate && !!fTime;

  const save = async () => {
    if (!ready) {
      haptic.error();
      toast.error(
        name.trim().length < 2
          ? 'Mijoz ismini kiriting'
          : !isValidPhone(phone)
            ? 'Telefon raqamini kiriting'
            : model.trim().length < 2
              ? 'Mashina modelini kiriting'
              : !sel.length
                ? 'Xizmat tanlang'
                : 'Vaqtni tanlang',
      );
      return;
    }
    if (manual && (!isValidDateStr(mDate) || !isValidTimeStr(mTime))) return toast.error("Sana yoki vaqt noto'g'ri");
    setBusy(true);
    try {
      const b = await api<Booking>('/admin/bookings', {
        method: 'POST',
        body: {
          car: { model: model.trim(), carClass: cls, plate },
          serviceIds: sel,
          date: fDate,
          time: fTime,
          name: name.trim(),
          phone: normalizePhone(phone),
          comment: comment.trim(),
          depositPaid: deposit,
          force: manual && force,
        },
      });
      haptic.success();
      toast.success('Yozuv yaratildi');
      refresh(['/admin', '/availability']);
      nav.replace('a-booking', { id: b.id });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  useMainButton({ text: total ? `Saqlash · ${fmtMoney(total)}` : 'Yozuvni saqlash', loading: busy, onClick: save });
  const suggestions = model.trim().length >= 2 ? suggestModels(model, 5).filter((m) => m.toLowerCase() !== model.trim().toLowerCase()) : [];

  return (
    <Page title="Yangi yozuv" subtitle="Telefon yoki tashrif orqali kelgan mijoz uchun">
      <div className="space-y-6">
        <Block title="Mijoz">
          <Field label="Ismi">
            <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} placeholder="Ism" />
          </Field>
          <Field label="Telefon">
            <PhoneInput value={phone} onChange={setPhone} />
          </Field>
        </Block>

        <Block title="Mashina">
          <Field label="Model">
            <Input
              value={model}
              onChange={(e) => {
                setModel(e.target.value.slice(0, 60));
                const g = guessClass(e.target.value);
                if (g) setCls(g);
              }}
              placeholder="Chevrolet Malibu"
            />
            {suggestions.length > 0 && (
              <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4">
                {suggestions.map((m) => (
                  <button
                    key={m}
                    onClick={() => {
                      setModel(m);
                      const g = guessClass(m);
                      if (g) setCls(g);
                    }}
                    className="tap h-8 shrink-0 rounded-full bg-surface-2 px-3 text-[13px] font-semibold text-muted hairline"
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
          </Field>
          <ClassPicker value={cls} onChange={setCls} model={model} />
          <Field label="Davlat raqami" hint="Ixtiyoriy">
            <Input value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase().slice(0, 12))} placeholder="01 A 123 BC" />
          </Field>
        </Block>

        <Block title={`Xizmatlar${sel.length ? ` · ${fmtMoney(total)}` : ''}`}>
          <div className="card divide-y divide-line overflow-hidden">
            {app.services.map((s) => {
              const on = sel.includes(s.id);
              return (
                <button
                  key={s.id}
                  onClick={() => {
                    haptic.select();
                    setSel((v) => (on ? v.filter((x) => x !== s.id) : [...v, s.id]));
                  }}
                  className={cx('tap flex w-full items-center gap-3 px-4 py-3 text-left', on && 'bg-accent/6')}
                >
                  <div className={cx('grid size-[22px] shrink-0 place-items-center rounded-[7px]', on ? 'accent-bg' : 'ring-[1.5px] ring-line-2')}>
                    {on && <Check className="size-3.5" strokeWidth={3} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14.5px] font-semibold">{s.name}</div>
                    <div className="text-[12px] text-faint">{fmtDuration(s.durationMin, dayLen)}</div>
                  </div>
                  <div className="text-[14px] font-bold tabular">{fmtMoney(priceOf(s, cls))}</div>
                </button>
              );
            })}
          </div>
          {sel.length > 0 && <div className="px-1 text-[13px] text-muted">Davomiyligi: {fmtDuration(duration, dayLen)}</div>}
        </Block>

        <Block title="Vaqt">
          <div className="card divide-y divide-line overflow-hidden">
            <SwitchRow title="Vaqtni qo'lda kiritish" subtitle="Ish vaqtidan tashqari yoki band vaqtga yozish uchun" checked={manual} onChange={setManual} />
            {manual && <SwitchRow title="Band bo'lsa ham yozish" subtitle="Bandlik tekshirilmaydi" checked={force} onChange={setForce} />}
          </div>
          {manual ? (
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Sana">
                <Input type="date" value={mDate} onChange={(e) => setMDate(e.target.value)} />
              </Field>
              <Field label="Vaqt">
                <Input type="time" value={mTime} onChange={(e) => setMTime(e.target.value)} />
              </Field>
            </div>
          ) : sel.length ? (
            <TimePicker
              serviceIds={sel}
              carClass={cls}
              date={date}
              time={time}
              onChange={(d, t) => {
                setDate(d);
                setTime(t);
              }}
            />
          ) : (
            <div className="card px-4 py-3.5 text-[13.5px] text-muted">Bo&apos;sh vaqtlarni ko&apos;rish uchun avval xizmat tanlang.</div>
          )}
        </Block>

        <Block title="To'lov va izoh">
          <Field label="Olingan zakalat" hint="Olinmagan bo'lsa 0 qoldiring">
            <MoneyInput value={deposit} onChange={setDeposit} />
          </Field>
          <Field label="Izoh">
            <Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value.slice(0, 500))} />
          </Field>
        </Block>
      </div>
    </Page>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="px-1 text-[12.5px] font-bold uppercase tracking-wider text-faint">{title}</div>
      {children}
    </section>
  );
}


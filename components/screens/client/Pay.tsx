'use client';
import { motion } from 'motion/react';
import { CircleAlert, Copy, Hourglass, ReceiptText, ShieldCheck, Timer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/ctx';
import { Page, useMainButton, useNav } from '@/components/nav';
import { useCountdown } from '@/components/shared';
import { Button, Skeleton, cx } from '@/components/ui/base';
import { MoneyInput } from '@/components/ui/form';
import { ImageDrop } from '@/components/ui/media';
import { confirmDialog, toast } from '@/components/ui/overlay';
import { api, errMsg, refresh, uploadImage, useApi } from '@/lib/client/api';
import { copyText, haptic, requestWriteAccess } from '@/lib/client/tg';
import { fmtMoney, fmtNum } from '@/lib/shared/money';
import { depositBounds } from '@/lib/shared/policy';
import { fmtWhen } from '@/lib/shared/time';
import type { Booking } from '@/lib/shared/types';

export function fmtCard(n: string) {
  const d = n.replace(/\D/g, '');
  return d.replace(/(.{4})/g, '$1 ').trim();
}

export async function askWriteAccess(can: boolean) {
  if (can) return;
  const ok = await requestWriteAccess();
  if (ok) await api('/me/write-access', { method: 'POST', body: { allowed: true } }).catch(() => undefined);
}

export default function PayScreen({ params }: { params: { id: number; fresh?: boolean } }) {
  const app = useApp();
  const nav = useNav();
  const s = app.settings;
  const { data: b, mutate, error } = useApi<Booking>(`/bookings/${params.id}`, { refreshInterval: 15_000 });
  const bounds = useMemo(() => (b ? depositBounds(s, b.total) : null), [b, s]);
  const [amount, setAmount] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);
  const cd = useCountdown(b?.status === 'awaiting_payment' ? b.holdExpiresAt : null);

  useEffect(() => {
    if (b && bounds && !amount) setAmount(bounds.fixed ?? Math.max(bounds.min, b.depositAmount || 0));
  }, [b, bounds, amount]);

  const payable = !!b && (b.status === 'awaiting_payment' || (b.status === 'expired' && b.depositStatus !== 'none'));
  const card = s.deposit.cardNumber.replace(/\D/g, '');
  const amountErr =
    bounds && payable ? (amount < bounds.min ? `Kamida ${fmtMoney(bounds.min)}` : amount > bounds.max ? `Ko'pi bilan ${fmtMoney(bounds.max)}` : '') : '';

  const send = async () => {
    if (!b) return;
    if (!file) return toast.error('Avval chek rasmini yuklang');
    if (amountErr) return toast.error(amountErr);
    setSending(true);
    try {
      const nb = await uploadImage<Booking>(`/bookings/${b.id}/receipt`, file, { amount }, 1800);
      await mutate(nb, { revalidate: false });
      setFile(null);
      haptic.success();
      refresh(['/bootstrap', '/bookings']);
      askWriteAccess(app.data.me.canMessage);
    } catch (e) {
      toast.error(errMsg(e));
      mutate();
    } finally {
      setSending(false);
    }
  };

  const cancel = async () => {
    if (!b) return;
    const r = await confirmDialog({
      title: 'Yozuvni bekor qilasizmi?',
      message: "Band qilingan vaqt boshqa mijozlar uchun bo'shatiladi.",
      confirmText: 'Bekor qilish',
      cancelText: "Yo'q",
      danger: true,
    });
    if (!r.ok) return;
    try {
      await api(`/bookings/${b.id}/cancel`, { method: 'POST', body: { reason: "To'lovdan oldin bekor qilindi" } });
      toast.success('Yozuv bekor qilindi');
      refresh(['/bootstrap', '/bookings', '/availability']);
      nav.pop();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const reviewState = b && !payable && ['payment_review', 'confirmed', 'in_progress', 'done', 'pending'].includes(b.status);
  useMainButton(
    payable
      ? { text: file ? `Chekni yuborish · ${fmtMoney(amount)}` : 'Chek rasmini yuklang', disabled: !file || !card, loading: sending, onClick: send }
      : reviewState
        ? { text: "Yozuvni ko'rish", tone: 'neutral', onClick: () => nav.replace('booking', { id: params.id }) }
        : null,
  );

  if (error && !b) {
    return (
      <Page title="To'lov">
        <div className="card p-4 text-[14px] text-danger">{error.message}</div>
      </Page>
    );
  }
  if (!b || !bounds) {
    return (
      <Page title="To'lov">
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-44" />
          <Skeleton className="h-56" />
        </div>
      </Page>
    );
  }

  if (reviewState) return <Submitted b={b} />;

  if (!payable) {
    return (
      <Page title="To'lov">
        <div className="flex flex-col items-center px-6 pt-16 text-center">
          <div className="grid size-16 place-items-center rounded-3xl bg-surface-2 text-muted hairline">
            <CircleAlert className="size-7" />
          </div>
          <div className="mt-4 text-[19px] font-bold">Bu yozuv uchun to&apos;lov talab qilinmaydi</div>
          <Button className="mt-6" onClick={() => nav.replace('booking', { id: b.id })}>
            Yozuvni ochish
          </Button>
        </div>
      </Page>
    );
  }

  const quick = bounds.fixed
    ? []
    : Array.from(new Set([bounds.min, 100_000, 200_000, 300_000, Math.round(b.total / 2 / 1000) * 1000, b.total]))
        .filter((v) => v >= bounds.min && v <= bounds.max)
        .sort((x, y) => x - y)
        .slice(0, 5);

  return (
    <Page title="Zakalat to'lovi" large={false}>
      <div className="pt-4">
        {params.fresh && (
          <div className="mb-2 text-[13px] font-bold uppercase tracking-wider text-success">Vaqt band qilindi</div>
        )}
        <h1 className="text-[27px] font-extrabold leading-tight tracking-tight">Zakalatni to&apos;lang</h1>
        <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
          {fmtWhen(b.startAt)} · {b.items.map((i) => i.name).join(', ')}
        </p>
      </div>

      <div
        className={cx(
          'mt-5 flex items-center gap-3 rounded-[20px] px-4 py-3.5',
          cd.expired ? 'bg-danger/10 ring-1 ring-danger/25' : 'bg-warning/10 ring-1 ring-warning/25',
        )}
      >
        <Timer className={cx('size-6 shrink-0', cd.expired ? 'text-danger' : 'text-warning')} />
        {b.status === 'awaiting_payment' && !cd.expired ? (
          <div className="min-w-0 flex-1">
            <div className="text-[13px] text-text/80">Vaqt siz uchun band qilib turiladi</div>
            <div className="font-display text-[22px] font-semibold tabular text-warning">{cd.text}</div>
          </div>
        ) : (
          <div className="text-[13px] leading-snug text-text/85">
            Band qilish muddati tugadi. Chekni hozir yuborsangiz va vaqt hali bo&apos;sh bo&apos;lsa, yozuvingiz tiklanadi.
          </div>
        )}
      </div>

      {b.depositStatus === 'rejected' && (
        <div className="mt-3 flex gap-3 rounded-[20px] bg-danger/10 px-4 py-3.5 ring-1 ring-danger/25">
          <CircleAlert className="mt-0.5 size-5 shrink-0 text-danger" />
          <div className="text-[13.5px] leading-snug">
            <b>Oldingi chek qabul qilinmadi.</b>
            {b.depositNote ? ` Sabab: ${b.depositNote}.` : ''} Iltimos, to&apos;g&apos;ri chekni qayta yuklang.
          </div>
        </div>
      )}

      {/* 1. Summa */}
      <StepTitle n={1} title="Zakalat summasi" />
      <div className="card p-4">
        {bounds.fixed ? (
          <div className="flex items-end justify-between">
            <span className="text-[14px] text-muted">To&apos;lanadigan summa</span>
            <span className="font-display text-[24px] font-semibold tabular accent-text">{fmtMoney(bounds.fixed)}</span>
          </div>
        ) : (
          <>
            <MoneyInput big value={amount} onChange={setAmount} />
            <div className={cx('mt-2 px-1 text-[12.5px]', amountErr ? 'text-danger' : 'text-faint')}>
              {amountErr || `Kamida ${fmtMoney(bounds.min)} · ko'pi bilan ${fmtMoney(bounds.max)}`}
            </div>
            {quick.length > 1 && (
              <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
                {quick.map((v) => (
                  <button
                    key={v}
                    onClick={() => {
                      haptic.select();
                      setAmount(v);
                    }}
                    className={cx(
                      'tap h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold tabular',
                      v === amount ? 'accent-bg' : 'bg-surface-2 text-muted hairline',
                    )}
                  >
                    {v === b.total ? "To'liq" : fmtNum(v)}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[13.5px]">
          <span className="text-muted">Xizmatdan keyin to&apos;lanadi</span>
          <span className="font-semibold tabular">{fmtMoney(Math.max(0, b.total - (bounds.fixed ?? amount)))}</span>
        </div>
      </div>

      {/* 2. Karta */}
      <StepTitle n={2} title="Kartaga o'tkazing" />
      {card ? (
        <>
          <button
            onClick={async () => {
              if (await copyText(card)) toast.success('Karta raqami nusxalandi');
            }}
            className="tap relative block aspect-[1.7] w-full overflow-hidden rounded-[24px] p-5 text-left shadow-[0_24px_50px_-20px_rgba(0,0,0,0.8)] ring-1 ring-white/10"
            style={{
              background:
                'radial-gradient(120% 140% at 100% 0%, color-mix(in oklab, var(--accent) 38%, #121216), #121216 55%), linear-gradient(135deg, #1b1b21, #0d0d10)',
            }}
          >
            <div className="grain absolute inset-0 opacity-70" />
            <div className="sheen absolute inset-0" />
            <div className="relative flex h-full flex-col justify-between">
              <div className="flex items-start justify-between">
                <div className="text-[13px] font-bold uppercase tracking-[0.2em] text-white/70">{s.deposit.bank || 'Bank kartasi'}</div>
                <div className="h-8 w-11 rounded-md bg-gradient-to-br from-[#f3d48d] to-[#a8823c] opacity-90" />
              </div>
              <div>
                <div className="whitespace-nowrap text-[clamp(19px,6.2vw,26px)] font-bold tracking-[0.08em] text-white tabular">{fmtCard(card)}</div>
                <div className="mt-3 flex items-end justify-between">
                  <div className="text-[13px] font-semibold uppercase tracking-wider text-white/75">{s.deposit.cardHolder}</div>
                  <div className="flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-[12px] font-semibold text-white backdrop-blur">
                    <Copy className="size-3.5" /> Nusxalash
                  </div>
                </div>
              </div>
            </div>
          </button>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              className="h-11"
              icon={<Copy className="size-4" />}
              onClick={async () => {
                if (await copyText(card)) toast.success('Karta raqami nusxalandi');
              }}
            >
              Karta raqami
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="h-11"
              icon={<Copy className="size-4" />}
              onClick={async () => {
                if (await copyText(String(bounds.fixed ?? amount))) toast.success('Summa nusxalandi');
              }}
            >
              Summa
            </Button>
          </div>
          {s.deposit.note && <p className="mt-3 px-1 text-[13px] leading-relaxed text-muted">{s.deposit.note}</p>}
        </>
      ) : (
        <div className="card p-4 text-[14px] text-warning">To&apos;lov rekvizitlari hali kiritilmagan. Iltimos, studiya bilan bog&apos;laning.</div>
      )}

      {/* 3. Chek */}
      <StepTitle n={3} title="Chekni yuklang" />
      <ImageDrop
        url={preview}
        aspect="aspect-[4/3]"
        label="Chek rasmini tanlang"
        hint="To'lov ilovasidagi chek yoki skrinshot"
        onPick={(f) => {
          setFile(f);
          haptic.success();
        }}
        onRemove={() => setFile(null)}
        loading={sending}
      />

      <div className="mt-5 flex gap-3 px-1 text-[12.5px] leading-relaxed text-faint">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" />
        Administrator chekni tekshirgach, yozuvingiz tasdiqlanadi va botda xabar olasiz. Odatda bu 5–15 daqiqa oladi.
      </div>

      <button onClick={cancel} className="tap mx-auto mt-8 block text-[13.5px] font-semibold text-faint underline-offset-4 hover:underline">
        Yozuvni bekor qilish
      </button>
    </Page>
  );
}

function StepTitle({ n, title }: { n: number; title: string }) {
  return (
    <div className="mb-3 mt-7 flex items-center gap-2.5 px-1">
      <span className="grid size-6 place-items-center rounded-full accent-bg text-[12px] font-bold">{n}</span>
      <span className="text-[16px] font-bold">{title}</span>
    </div>
  );
}

function Submitted({ b }: { b: Booking }) {
  const confirmed = b.depositStatus === 'confirmed' || ['confirmed', 'in_progress', 'done'].includes(b.status);
  return (
    <Page title="To'lov" large={false}>
      <div className="flex flex-col items-center px-4 pt-14 text-center">
        <motion.div
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', damping: 14, stiffness: 220 }}
          className={cx('relative grid size-24 place-items-center rounded-full', confirmed ? 'bg-success/14 text-success' : 'bg-info/14 text-info')}
        >
          <motion.div
            className={cx('absolute inset-0 rounded-full', confirmed ? 'ring-2 ring-success/40' : 'ring-2 ring-info/40')}
            animate={{ scale: [1, 1.35], opacity: [0.8, 0] }}
            transition={{ duration: 1.8, repeat: Infinity }}
          />
          {confirmed ? <ShieldCheck className="size-11" /> : <Hourglass className="size-11" />}
        </motion.div>
        <h1 className="mt-7 text-[25px] font-extrabold tracking-tight">{confirmed ? "To'lov tasdiqlandi" : 'Chek yuborildi!'}</h1>
        <p className="mt-2.5 max-w-[320px] text-[14.5px] leading-relaxed text-muted">
          {confirmed
            ? 'Yozuvingiz tasdiqlangan. Sizni kutamiz!'
            : "Administrator to'lovni tekshirib, yozuvingizni tasdiqlaydi. Natija haqida botda xabar olasiz."}
        </p>
        <div className="card mt-8 w-full p-4 text-left">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-surface-3 text-accent">
              <ReceiptText className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] text-muted">Zakalat</div>
              <div className="text-[16px] font-bold tabular">{fmtMoney(b.depositAmount)}</div>
            </div>
            <div className="text-right">
              <div className="text-[13px] text-muted">Vaqt</div>
              <div className="text-[14px] font-semibold">{fmtWhen(b.startAt)}</div>
            </div>
          </div>
        </div>
      </div>
    </Page>
  );
}

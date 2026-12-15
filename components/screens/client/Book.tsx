'use client';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarClock, Check, Clock, Plus, ShieldCheck, Smartphone, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/ctx';
import { Page, useBackHandler, useMainButton, useNav } from '@/components/nav';
import { ClassPicker, TimePicker, priceOf, useDayLen } from '@/components/shared';
import { Badge, Button, cx } from '@/components/ui/base';
import { Field, Input, PhoneInput, Textarea } from '@/components/ui/form';
import { CategoryIcon } from '@/components/ui/icons';
import { CarPhoto } from '@/components/ui/car';
import { toast } from '@/components/ui/overlay';
import { ApiError, api, errMsg, refresh } from '@/lib/client/api';
import { enableClosingConfirmation, haptic, inTelegram, requestContact, supports } from '@/lib/client/tg';
import { guessClass, suggestModels } from '@/lib/shared/cars';
import { fmtMoney } from '@/lib/shared/money';
import { fmtPhone, fmtPlate, isValidPhone, normalizePhone } from '@/lib/shared/phone';
import { depositActive, depositBounds, policyText } from '@/lib/shared/policy';
import { fmtDate, fmtDuration, localDateStr, localTimeStr, relDay } from '@/lib/shared/time';
import type { Booking, CarClassKey } from '@/lib/shared/types';
import { ServiceThumb } from './Home';

const STEPS = [
  { key: 'car', title: 'Mashinangiz', sub: "Narx mashina turiga qarab hisoblanadi" },
  { key: 'services', title: 'Xizmatlar', sub: 'Bir nechtasini tanlashingiz mumkin' },
  { key: 'time', title: 'Sana va vaqt', sub: "Faqat bo'sh vaqtlar ko'rsatilgan" },
  { key: 'contact', title: "Aloqa ma'lumotlari", sub: 'Tasdiq va eslatma yuborish uchun' },
  { key: 'confirm', title: 'Tekshirib oling', sub: "Hammasi to'g'rimi?" },
] as const;

const QUICK_MODELS = ['Chevrolet Cobalt', 'Chevrolet Gentra', 'Chevrolet Malibu', 'Chevrolet Tracker', 'BYD Song Plus', 'Kia K5', 'Hyundai Tucson', 'Toyota Camry'];

export default function BookScreen({ params }: { params: { serviceIds?: number[] } }) {
  const app = useApp();
  const nav = useNav();
  const dayLen = useDayLen();
  const s = app.settings;
  const me = app.data.me;
  const cars = app.data.cars;

  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [carSel, setCarSel] = useState<number | 'new'>(cars[0]?.id ?? 'new');
  const [model, setModel] = useState('');
  const [cls, setCls] = useState<CarClassKey>(app.carClass);
  const [clsTouched, setClsTouched] = useState(false);
  const [plate, setPlate] = useState('');
  const [sel, setSel] = useState<number[]>(() => (params.serviceIds || []).filter((id) => app.services.some((x) => x.id === id)));
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [endAt, setEndAt] = useState<string | null>(null);
  const [name, setName] = useState(`${me.firstName} ${me.lastName}`.trim());
  const [phone, setPhone] = useState(me.phone);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const saved = typeof carSel === 'number' ? cars.find((c) => c.id === carSel) : undefined;
  const car = saved
    ? { model: saved.model, carClass: saved.carClass, plate: saved.plate }
    : { model: model.trim(), carClass: cls, plate: fmtPlate(plate) };
  const chosen = useMemo(() => app.services.filter((x) => sel.includes(x.id)), [app.services, sel]);
  const total = chosen.reduce((a, x) => a + priceOf(x, car.carClass), 0);
  const duration = chosen.reduce((a, x) => a + x.durationMin, 0);
  const bounds = depositBounds(s, total);
  const clsName = s.carClasses.find((c) => c.key === car.carClass)?.name || '';

  useEffect(() => {
    enableClosingConfirmation(true);
    return () => enableClosingConfirmation(false);
  }, []);

  const go = (to: number) => {
    setDir(to > step ? 1 : -1);
    setStep(to);
    setErrors({});
  };

  useBackHandler(() => {
    if (step > 0) {
      go(step - 1);
      return true;
    }
    return false;
  });

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (step === 0 && car.model.length < 2) e.model = 'Mashina modelini yozing';
    if (step === 3) {
      if (name.trim().length < 2) e.name = 'Ismingizni yozing';
      if (!isValidPhone(phone)) e.phone = "Telefon raqamini to'liq kiriting";
    }
    setErrors(e);
    if (Object.keys(e).length) {
      haptic.error();
      return false;
    }
    return true;
  };

  const submit = async () => {
    setBusy(true);
    try {
      const b = await api<Booking>('/bookings', {
        method: 'POST',
        body: { car, serviceIds: sel, date, time, name: name.trim(), phone: normalizePhone(phone), comment: comment.trim() },
      });
      haptic.success();
      app.setCarClass(car.carClass);
      enableClosingConfirmation(false);
      refresh(['/bootstrap', '/bookings', '/availability']);
      nav.reset('bookings', [{ name: b.status === 'awaiting_payment' ? 'pay' : 'booking', params: { id: b.id, fresh: true } }]);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'slot_taken') {
        toast.error(e.message);
        setTime(null);
        refresh('/availability');
        go(2);
      } else toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    if (!validate()) return;
    if (step < STEPS.length - 1) go(step + 1);
    else submit();
  };

  let mbText = 'Davom etish';
  let mbDisabled = false;
  if (step === 1) {
    mbDisabled = !sel.length;
    mbText = sel.length ? `Davom etish · ${fmtMoney(total)}` : 'Kamida bitta xizmat tanlang';
  }
  if (step === 2) {
    mbDisabled = !date || !time;
    mbText = date && time ? `${relDay(date)}, ${time} · Davom etish` : 'Vaqtni tanlang';
  }
  if (step === 4) mbText = depositActive(s) && total > 0 ? "Joyni band qilish" : 'Yozilishni tasdiqlash';
  useMainButton({ text: mbText, onClick: next, disabled: mbDisabled, loading: busy });

  const cur = STEPS[step];

  return (
    <Page title={cur.title} large={false} scrollKey={step}>
      <div className="pt-3">
        <div className="flex gap-1.5">
          {STEPS.map((x, i) => (
            <div key={x.key} className="h-1 flex-1 overflow-hidden rounded-full bg-white/8">
              <motion.div className="h-full rounded-full bg-accent" initial={false} animate={{ width: i <= step ? '100%' : '0%' }} transition={{ duration: 0.35 }} />
            </div>
          ))}
        </div>
        <div className="mt-5 text-[12.5px] font-semibold text-faint">
          {step + 1}-qadam · {STEPS.length} tadan
        </div>
        <h1 className="mt-1 text-[27px] font-extrabold leading-tight tracking-tight">{cur.title}</h1>
        <p className="mt-1 text-[14px] text-muted">{cur.sub}</p>
      </div>

      <AnimatePresence mode="wait" custom={dir} initial={false}>
        <motion.div
          key={step}
          custom={dir}
          variants={{
            enter: (d: number) => ({ x: d * 36, opacity: 0 }),
            center: { x: 0, opacity: 1 },
            exit: (d: number) => ({ x: -d * 36, opacity: 0 }),
          }}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
          className="mt-6"
        >
          {/* ---------------- 1. Mashina ---------------- */}
          {step === 0 && (
            <div className="space-y-5">
              {cars.length > 0 && (
                <div className="space-y-2.5">
                  {cars.map((c) => (
                    <OptionCard key={c.id} on={carSel === c.id} onClick={() => setCarSel(c.id)}>
                      <CarPhoto model={c.model} carClass={c.carClass} eager className="h-9 w-[72px]" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-bold">{c.model}</div>
                        <div className="text-[12.5px] text-muted">
                          {s.carClasses.find((k) => k.key === c.carClass)?.name}
                          {c.plate ? ` · ${c.plate}` : ''}
                        </div>
                      </div>
                    </OptionCard>
                  ))}
                  <OptionCard on={carSel === 'new'} onClick={() => setCarSel('new')}>
                    <div className="grid h-9 w-[72px] shrink-0 place-items-center text-accent">
                      <Plus className="size-5" />
                    </div>
                    <div className="flex-1 text-[15px] font-bold">Boshqa mashina</div>
                  </OptionCard>
                </div>
              )}
              {carSel === 'new' && (
                <div className="space-y-5">
                  <Field label="Mashina modeli" error={errors.model}>
                    <Input
                      value={model}
                      placeholder="Masalan: Chevrolet Malibu"
                      autoComplete="off"
                      onChange={(e) => {
                        const v = e.target.value.slice(0, 60);
                        setModel(v);
                        const g = guessClass(v);
                        if (g && !clsTouched) setCls(g);
                      }}
                    />
                    <ModelSuggest
                      query={model}
                      onPick={(m) => {
                        setModel(m);
                        const g = guessClass(m);
                        if (g && !clsTouched) setCls(g);
                        haptic.select();
                      }}
                    />
                  </Field>
                  <Field label="Mashina turi">
                    <ClassPicker
                      model={model}
                      value={cls}
                      onChange={(c) => {
                        setCls(c);
                        setClsTouched(true);
                      }}
                    />
                  </Field>
                  <Field label="Davlat raqami" hint="Ixtiyoriy">
                    <Input value={plate} placeholder="01 A 123 BC" autoCapitalize="characters" onChange={(e) => setPlate(e.target.value.toUpperCase().slice(0, 12))} />
                  </Field>
                </div>
              )}
            </div>
          )}

          {/* ---------------- 2. Xizmatlar ---------------- */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="flex items-center gap-2.5 rounded-2xl bg-surface-2 px-3.5 py-2.5 hairline">
                <CarPhoto model={car.model} carClass={car.carClass} eager className="h-9 w-[72px]" />
                <div className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">
                  {car.model} <span className="text-muted">· {clsName}</span>
                </div>
                <button onClick={() => go(0)} className="tap text-[13px] font-semibold text-accent">
                  O&apos;zgartirish
                </button>
              </div>
              {s.categories
                .map((c) => ({ c, items: app.services.filter((x) => x.category === c.key) }))
                .concat([{ c: { key: 'other', name: 'Boshqa', icon: 'sparkles' }, items: app.services.filter((x) => !s.categories.some((c) => c.key === x.category)) }])
                .filter((g) => g.items.length)
                .map((g) => (
                  <section key={g.c.key}>
                    <div className="mb-2.5 flex items-center gap-2 px-1">
                      <CategoryIcon name={g.c.icon} className="size-4 text-accent" />
                      <span className="text-[13px] font-bold uppercase tracking-wider text-faint">{g.c.name}</span>
                    </div>
                    <div className="space-y-2">
                      {g.items.map((x) => {
                        const on = sel.includes(x.id);
                        return (
                          <OptionCard key={x.id} on={on} onClick={() => setSel((v) => (on ? v.filter((i) => i !== x.id) : [...v, x.id]))} check="box">
                            <ServiceThumb s={x} size={44} className="[&_svg]:size-5" />
                            <div className="min-w-0 flex-1">
                              <div className="text-[14.5px] font-semibold leading-snug">{x.name}</div>
                              <div className="mt-0.5 flex items-center gap-1 text-[12px] text-faint">
                                <Clock className="size-3.5" />
                                {fmtDuration(x.durationMin, dayLen)}
                              </div>
                            </div>
                            <div className="shrink-0 text-[14.5px] font-bold tabular">{fmtMoney(priceOf(x, car.carClass))}</div>
                          </OptionCard>
                        );
                      })}
                    </div>
                  </section>
                ))}
              {sel.length > 0 && (
                <div className="card flex items-center justify-between px-4 py-3.5">
                  <div>
                    <div className="text-[13px] text-muted">
                      {sel.length} ta xizmat · {fmtDuration(duration, dayLen)}
                    </div>
                    <div className="mt-0.5 font-display text-[20px] font-semibold tabular">{fmtMoney(total)}</div>
                  </div>
                  <Badge tone="accent">{clsName}</Badge>
                </div>
              )}
            </div>
          )}

          {/* ---------------- 3. Vaqt ---------------- */}
          {step === 2 && (
            <TimePicker
              serviceIds={sel}
              carClass={car.carClass}
              date={date}
              time={time}
              onChange={(d, t, e) => {
                setDate(d);
                setTime(t);
                setEndAt(e);
              }}
            />
          )}

          {/* ---------------- 4. Aloqa ---------------- */}
          {step === 3 && (
            <div className="space-y-5">
              <Field label="Ismingiz" error={errors.name}>
                <Input value={name} placeholder="Ism" autoComplete="name" onChange={(e) => setName(e.target.value.slice(0, 80))} />
              </Field>
              <Field label="Telefon raqamingiz" error={errors.phone}>
                <PhoneInput value={phone} onChange={setPhone} />
              </Field>
              {inTelegram() && supports('6.9') && !isValidPhone(phone) && (
                <Button
                  variant="secondary"
                  className="w-full"
                  icon={<Smartphone className="size-[18px] text-accent" />}
                  onClick={async () => {
                    const p = await requestContact();
                    if (p) {
                      setPhone(normalizePhone(p));
                      haptic.success();
                    }
                  }}
                >
                  Telegram&apos;dagi raqamni yuborish
                </Button>
              )}
              <Field label="Izoh" hint="Ixtiyoriy — ustaga qo'shimcha ma'lumot">
                <Textarea
                  value={comment}
                  rows={3}
                  placeholder="Masalan: o'rindiqda dog' bor"
                  onChange={(e) => setComment(e.target.value.slice(0, 500))}
                />
              </Field>
            </div>
          )}

          {/* ---------------- 5. Tasdiqlash ---------------- */}
          {step === 4 && date && time && (
            <div className="space-y-3">
              <div className="card relative overflow-hidden p-5">
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ background: 'radial-gradient(90% 120% at 100% 0%, color-mix(in oklab, var(--accent) 16%, transparent), transparent 60%)' }}
                />
                <div className="relative flex items-start gap-3.5">
                  <div className="grid size-12 shrink-0 place-items-center rounded-2xl accent-bg">
                    <CalendarClock className="size-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-muted">{relDay(date) === fmtDate(date) ? fmtDate(date) : `${relDay(date)} · ${fmtDate(date)}`}</div>
                    <div className="mt-0.5 font-display text-[26px] font-semibold leading-tight tabular">{time}</div>
                    {endAt && (
                      <div className="mt-1 text-[12.5px] text-muted">
                        Taxminan tayyor: {localDateStr(endAt) === date ? '' : `${fmtDate(localDateStr(endAt), false)}, `}
                        {localTimeStr(endAt)}
                      </div>
                    )}
                  </div>
                  <button onClick={() => go(2)} className="tap text-[13px] font-semibold text-accent">
                    O&apos;zgartirish
                  </button>
                </div>
              </div>

              <SummaryCard title="Mashina" onEdit={() => go(0)}>
                <div className="flex items-center gap-3">
                  <CarPhoto model={car.model} carClass={car.carClass} className="h-9 w-[72px]" />
                  <div>
                    <div className="text-[15px] font-bold">{car.model}</div>
                    <div className="text-[12.5px] text-muted">
                      {clsName}
                      {car.plate ? ` · ${car.plate}` : ''}
                    </div>
                  </div>
                </div>
              </SummaryCard>

              <SummaryCard title="Xizmatlar" onEdit={() => go(1)}>
                <div className="space-y-2">
                  {chosen.map((x) => (
                    <div key={x.id} className="flex items-start justify-between gap-3 text-[14px]">
                      <span className="text-text/90">{x.name}</span>
                      <span className="shrink-0 font-semibold tabular">{fmtMoney(priceOf(x, car.carClass))}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-end justify-between border-t border-line pt-3">
                  <span className="text-[14px] text-muted">Jami · {fmtDuration(duration, dayLen)}</span>
                  <span className="font-display text-[21px] font-semibold tabular">{fmtMoney(total)}</span>
                </div>
              </SummaryCard>

              <SummaryCard title="Aloqa" onEdit={() => go(3)}>
                <div className="text-[15px] font-semibold">{name}</div>
                <div className="text-[13.5px] text-muted">{fmtPhone(phone)}</div>
                {comment && <div className="mt-2 rounded-xl bg-white/4 px-3 py-2 text-[13px] text-muted">{comment}</div>}
              </SummaryCard>

              {depositActive(s) && total > 0 && (
                <div className="rounded-[22px] bg-accent/8 p-4 ring-1 ring-accent/25">
                  <div className="flex items-center gap-2 text-[14.5px] font-bold">
                    <Wallet className="size-[18px] text-accent" />
                    Zakalat bilan band qilinadi
                  </div>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-text/80">
                    {bounds.fixed
                      ? `Vaqtni band qilish uchun ${fmtMoney(bounds.fixed)} zakalat to'lanadi.`
                      : `Vaqtni band qilish uchun kamida ${fmtMoney(bounds.min)} zakalat to'lanadi — summani o'zingiz tanlaysiz.`}{' '}
                    Qolgan summa xizmatdan so&apos;ng to&apos;lanadi. To&apos;lov uchun {s.deposit.holdMin} daqiqa vaqt beriladi.
                  </p>
                </div>
              )}

              <div className="card p-4">
                <div className="flex items-center gap-2 text-[14px] font-bold">
                  <ShieldCheck className="size-[18px] text-accent" />
                  Bekor qilish shartlari
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-muted">{policyText(s)}</p>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </Page>
  );
}

function OptionCard({ on, onClick, children, check = 'radio' }: { on: boolean; onClick: () => void; children: React.ReactNode; check?: 'radio' | 'box' }) {
  return (
    <button
      onClick={() => {
        haptic.select();
        onClick();
      }}
      className={cx(
        'tap flex w-full items-center gap-3 rounded-[20px] p-3 text-left transition-colors',
        on ? 'bg-accent/8 ring-[1.5px] ring-accent' : 'card',
      )}
    >
      {children}
      <div
        className={cx(
          'grid size-[22px] shrink-0 place-items-center transition-colors',
          check === 'box' ? 'rounded-[7px]' : 'rounded-full',
          on ? 'accent-bg' : 'ring-[1.5px] ring-line-2',
        )}
      >
        {on && <Check className="size-3.5" strokeWidth={3} />}
      </div>
    </button>
  );
}

function SummaryCard({ title, onEdit, children }: { title: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <div className="card p-4">
      <div className="mb-2.5 flex items-center justify-between">
        <div className="text-[12px] font-bold uppercase tracking-wider text-faint">{title}</div>
        <button onClick={onEdit} className="tap text-[13px] font-semibold text-accent">
          O&apos;zgartirish
        </button>
      </div>
      {children}
    </div>
  );
}

function ModelSuggest({ query, onPick }: { query: string; onPick: (m: string) => void }) {
  const list = query.trim().length >= 2 ? suggestModels(query) : QUICK_MODELS;
  const exact = list.some((m) => m.toLowerCase() === query.trim().toLowerCase());
  if (!list.length || exact) return null;
  return (
    <div className="no-scrollbar -mx-4 mt-2.5 flex gap-2 overflow-x-auto px-4">
      {list.map((m) => (
        <button
          key={m}
          onClick={() => onPick(m)}
          className="tap flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-surface-2 pl-1.5 pr-3 text-[13px] font-semibold text-muted hairline"
        >
          <CarPhoto model={m} className="h-5 w-10 drop-shadow-none" />
          {m}
        </button>
      ))}
    </div>
  );
}

'use client';
import { Bell, Bot, Building2, CalendarOff, Check, Clock, CreditCard, Palette, Plus, ShieldCheck, Trash2, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/ctx';
import { Page, useMainButton, useNav } from '@/components/nav';
import { imgUrl } from '@/components/shared';
import { Badge, Button, Group, Row, Skeleton, cx } from '@/components/ui/base';
import { Field, Input, MoneyInput, NumberInput, Segmented, Switch, SwitchRow, Textarea } from '@/components/ui/form';
import { Monogram } from '@/components/ui/icons';
import { ImageDrop } from '@/components/ui/media';
import { toast } from '@/components/ui/overlay';
import { api, errMsg, refresh, uploadImage, useApi } from '@/lib/client/api';
import { haptic } from '@/lib/client/tg';
import { ACCENTS } from '@/lib/shared/defaults';
import { fmtMoney } from '@/lib/shared/money';
import { fmtPhone } from '@/lib/shared/phone';
import { depositActive, policyText } from '@/lib/shared/policy';
import { WEEKDAYS, fmtDate, isValidDateStr, todayStr } from '@/lib/shared/time';
import type { AccentKey, CancelMode, DepositMode, Settings } from '@/lib/shared/types';

type Section = 'studio' | 'schedule' | 'deposit' | 'cancel' | 'notify' | 'theme';

const SECTIONS: Record<Section, { title: string; icon: LucideIcon }> = {
  studio: { title: "Studiya ma'lumotlari", icon: Building2 },
  schedule: { title: 'Ish vaqti va jadval', icon: Clock },
  deposit: { title: "Zakalat (oldindan to'lov)", icon: CreditCard },
  cancel: { title: 'Bekor qilish qoidasi', icon: ShieldCheck },
  notify: { title: 'Xabarnomalar', icon: Bell },
  theme: { title: 'Ilova rangi', icon: Palette },
};

export function AdminSettings() {
  const nav = useNav();
  const { data } = useApi<Settings>('/admin/settings');
  const [botBusy, setBotBusy] = useState(false);
  const s = data;

  const summary = (k: Section): string => {
    if (!s) return '';
    switch (k) {
      case 'studio':
        return s.studio.address || s.studio.phone ? [s.studio.address, s.studio.phone && fmtPhone(s.studio.phone)].filter(Boolean).join(' · ') : "Manzil va telefonni kiriting";
      case 'schedule': {
        const open = s.schedule.days.filter((d) => !d.off).length;
        return `${open} kun ishlaydi · ${s.schedule.boxes} ta joy`;
      }
      case 'deposit':
        if (!s.deposit.enabled) return "O'chirilgan";
        if (!depositActive(s)) return "⚠️ Karta raqami kiritilmagan";
        return s.deposit.mode === 'custom'
          ? `Mijoz tanlaydi · kamida ${fmtMoney(s.deposit.min)}`
          : s.deposit.mode === 'percent'
            ? `${s.deposit.percent}% oldindan`
            : `${fmtMoney(s.deposit.fixed)} oldindan`;
      case 'cancel':
        return s.cancel.mode === 'refund'
          ? `${s.cancel.hours} soat oldin — qaytariladi`
          : s.cancel.mode === 'transfer'
            ? "Qaytarilmaydi, ko'chirish mumkin"
            : 'Qaytarilmaydi';
      case 'notify':
        return [s.notify.reminders && 'eslatmalar', s.notify.reviewRequest && "baho so'rash"].filter(Boolean).join(', ') || "O'chirilgan";
      case 'theme':
        return ACCENTS[s.theme.accent]?.name || '';
    }
  };

  const setupBot = async () => {
    setBotBusy(true);
    try {
      const r = await api<{ ok: boolean; steps: string[] }>('/admin/bot/setup', { method: 'POST' });
      if (r.ok) toast.success('Bot qayta sozlandi');
      else toast.error(r.steps.join(', '));
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBotBusy(false);
    }
  };

  return (
    <Page title="Sozlamalar">
      {!s ? (
        <Skeleton className="h-80" />
      ) : (
        <div className="space-y-5">
          <Group>
            {(Object.keys(SECTIONS) as Section[]).map((k) => {
              const I = SECTIONS[k].icon;
              return (
                <Row
                  key={k}
                  icon={<I className="size-5" />}
                  title={SECTIONS[k].title}
                  subtitle={summary(k)}
                  onClick={() => nav.push('a-settings-section', { section: k })}
                />
              );
            })}
          </Group>
          <Group>
            <Row
              icon={<Bot className="size-5" />}
              title="Botni qayta sozlash"
              subtitle="Menyu tugmasi, buyruqlar va webhook'ni yangilaydi"
              onClick={botBusy ? undefined : setupBot}
              right={botBusy ? <span className="text-[12px] text-faint">…</span> : undefined}
            />
          </Group>
        </div>
      )}
    </Page>
  );
}

export function AdminSettingsSection({ params }: { params: { section: Section } }) {
  const app = useApp();
  const nav = useNav();
  const { data, mutate } = useApi<Settings>('/admin/settings');
  const [draft, setDraft] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (data && !draft) setDraft(structuredClone(data));
  }, [data, draft]);
  const dirty = useMemo(() => !!draft && !!data && JSON.stringify(draft) !== JSON.stringify(data), [draft, data]);
  const meta = SECTIONS[params.section];

  const save = async () => {
    if (!draft) return;
    setBusy(true);
    try {
      const saved = await api<Settings>('/admin/settings', { method: 'PUT', body: draft });
      await mutate(saved, { revalidate: false });
      setDraft(structuredClone(saved));
      haptic.success();
      toast.success('Saqlandi');
      await app.reload();
      refresh(['/availability']);
      nav.pop();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  useMainButton(draft ? { text: dirty ? 'Saqlash' : "O'zgarish yo'q", disabled: !dirty, loading: busy, onClick: save } : null);

  const up = (fn: (d: Settings) => void) =>
    setDraft((d) => {
      if (!d) return d;
      const n = structuredClone(d);
      fn(n);
      return n;
    });

  return (
    <Page title={meta.title}>
      {!draft ? (
        <Skeleton className="h-80" />
      ) : (
        <>
          {params.section === 'studio' && <StudioForm d={draft} up={up} />}
          {params.section === 'schedule' && <ScheduleForm d={draft} up={up} />}
          {params.section === 'deposit' && <DepositForm d={draft} up={up} isOwner={app.isOwner} />}
          {params.section === 'cancel' && <CancelForm d={draft} up={up} />}
          {params.section === 'notify' && <NotifyForm d={draft} up={up} />}
          {params.section === 'theme' && <ThemeForm d={draft} up={up} />}
        </>
      )}
    </Page>
  );
}

type FormProps = { d: Settings; up: (fn: (d: Settings) => void) => void };

function StudioForm({ d, up }: FormProps) {
  const [uploading, setUploading] = useState(false);
  const st = d.studio;
  const set = (k: keyof Settings['studio'], v: string | null) =>
    up((n) => {
      (n.studio as Record<string, string | null>)[k] = v;
    });
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <div className="w-24 shrink-0">
          <ImageDrop
            url={imgUrl(st.logoImageId)}
            aspect="aspect-square"
            label="Logo"
            loading={uploading}
            onPick={async (f) => {
              setUploading(true);
              try {
                const r = await uploadImage<{ id: string }>('/admin/images', f, undefined, 600);
                set('logoImageId', r.id);
              } catch (e) {
                toast.error(errMsg(e));
              } finally {
                setUploading(false);
              }
            }}
            onRemove={() => set('logoImageId', null)}
          />
        </div>
        <div className="text-[13px] leading-relaxed text-muted">
          Logo kvadrat shaklda bo&apos;lgani ma&apos;qul. Yuklanmasa, oltin «X» belgisi ko&apos;rsatiladi.
          <div className="mt-2">
            <Monogram size={36} logoUrl={imgUrl(st.logoImageId)} />
          </div>
        </div>
      </div>
      <Field label="Studiya nomi">
        <Input value={st.name} onChange={(e) => set('name', e.target.value.slice(0, 60))} />
      </Field>
      <Field label="Shior" hint="Bosh sahifadagi qisqa jumla">
        <Input value={st.tagline} onChange={(e) => set('tagline', e.target.value.slice(0, 100))} />
      </Field>
      <Field label="Studiya haqida">
        <Textarea rows={4} value={st.about} onChange={(e) => set('about', e.target.value.slice(0, 1000))} />
      </Field>
      <Field label="Manzil">
        <Input value={st.address} onChange={(e) => set('address', e.target.value.slice(0, 200))} placeholder="Toshkent, Yunusobod tumani, ..." />
      </Field>
      <Field label="Mo'ljal">
        <Input value={st.landmark} onChange={(e) => set('landmark', e.target.value.slice(0, 200))} placeholder="Masalan: Mega Planet yonida" />
      </Field>
      <Field label="Xarita havolasi" hint="Yandex yoki Google xaritada joyni topib, «Ulashish» havolasini qo'ying">
        <Input value={st.mapUrl} inputMode="url" onChange={(e) => set('mapUrl', e.target.value.trim().slice(0, 500))} placeholder="https://yandex.uz/maps/..." />
      </Field>
      <div className="grid grid-cols-1 gap-4">
        <Field label="Telefon">
          <Input value={st.phone} inputMode="tel" onChange={(e) => set('phone', e.target.value.slice(0, 30))} placeholder="+998 90 123 45 67" />
        </Field>
        <Field label="Qo'shimcha telefon" hint="Ixtiyoriy">
          <Input value={st.phone2} inputMode="tel" onChange={(e) => set('phone2', e.target.value.slice(0, 30))} />
        </Field>
        <Field label="Telegram" hint="@username yoki havola">
          <Input value={st.telegram} onChange={(e) => set('telegram', e.target.value.trim().slice(0, 100))} placeholder="@xusayin_detailing" />
        </Field>
        <Field label="Instagram" hint="@username yoki havola">
          <Input value={st.instagram} onChange={(e) => set('instagram', e.target.value.trim().slice(0, 100))} placeholder="@xusayin.detailing" />
        </Field>
      </div>
    </div>
  );
}

function ScheduleForm({ d, up }: FormProps) {
  const sch = d.schedule;
  const [newDate, setNewDate] = useState('');
  return (
    <div className="space-y-6">
      <div>
        <div className="mb-2 px-1 text-[12.5px] font-bold uppercase tracking-wider text-faint">Hafta kunlari</div>
        <div className="card divide-y divide-line overflow-hidden">
          {sch.days.map((day, i) => {
            const bad = !day.off && day.close <= day.open;
            return (
              <div key={i} className="flex items-center gap-2.5 px-4 py-2.5">
                <Switch checked={!day.off} onChange={(v) => up((n) => void (n.schedule.days[i].off = !v))} />
                <div className={cx('min-w-0 flex-1 truncate text-[14.5px] font-semibold capitalize', day.off && 'text-faint')}>{WEEKDAYS[i]}</div>
                {day.off ? (
                  <div className="shrink-0 text-[13.5px] text-faint">Dam olish</div>
                ) : (
                  <div className="flex shrink-0 items-center gap-1">
                    <TimeBox value={day.open} bad={bad} label={`${WEEKDAYS[i]} ochilish`} onChange={(v) => up((n) => void (n.schedule.days[i].open = v))} />
                    <span className="text-faint">–</span>
                    <TimeBox value={day.close} bad={bad} label={`${WEEKDAYS[i]} yopilish`} onChange={(v) => up((n) => void (n.schedule.days[i].close = v))} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <button
          onClick={() => {
            up((n) => {
              const f = n.schedule.days[0];
              n.schedule.days = n.schedule.days.map((x) => (x.off ? x : { ...x, open: f.open, close: f.close }));
            });
            haptic.success();
          }}
          className="tap mt-2.5 px-1 text-[13px] font-semibold text-accent"
        >
          Dushanba vaqtini barcha ish kunlariga qo&apos;llash
        </button>
      </div>

      <Field label="Bir vaqtda nechta mashina qabul qilinadi" hint="Bokslar (joylar) soni. Shuncha mashina bir vaqtda ishlanishi mumkin">
        <NumberInput value={sch.boxes} min={1} max={50} onChange={(v) => up((n) => void (n.schedule.boxes = v))} suffix="ta" />
      </Field>

      <Field label="Vaqt oralig'i" hint="Mijozga qanday oraliqda vaqt taklif qilinadi">
        <Segmented
          size="sm"
          value={String(sch.slotStep)}
          onChange={(v) => up((n) => void (n.schedule.slotStep = Number(v)))}
          options={['15', '30', '60', '90', '120'].map((v) => ({ value: v, label: Number(v) < 60 ? `${v} daq` : `${Number(v) / 60} soat`.replace('1.5', '1,5') }))}
        />
      </Field>

      <Field label="Eng kamida qancha oldin yozilish mumkin">
        <Segmented
          size="sm"
          value={String(sch.minLeadMin)}
          onChange={(v) => up((n) => void (n.schedule.minLeadMin = Number(v)))}
          options={[
            { value: '0', label: 'Darhol' },
            { value: '60', label: '1 soat' },
            { value: '180', label: '3 soat' },
            { value: '720', label: '12 soat' },
            { value: '1440', label: '1 kun' },
          ]}
        />
      </Field>

      <Field label="Necha kun oldinga yozish mumkin">
        <NumberInput value={sch.horizonDays} min={1} max={120} onChange={(v) => up((n) => void (n.schedule.horizonDays = v))} suffix="kun" />
      </Field>

      <div>
        <div className="mb-2 px-1 text-[12.5px] font-bold uppercase tracking-wider text-faint">Yopiq kunlar (bayram, ta&apos;mir)</div>
        <div className="card overflow-hidden">
          {sch.closedDates
            .filter((x) => x >= todayStr())
            .sort()
            .map((x) => (
              <div key={x} className="flex items-center gap-3 border-b border-line px-4 py-3">
                <CalendarOff className="size-[18px] text-danger" />
                <span className="flex-1 text-[14.5px] font-semibold">{fmtDate(x)}</span>
                <button
                  aria-label="O'chirish"
                  onClick={() => up((n) => void (n.schedule.closedDates = n.schedule.closedDates.filter((y) => y !== x)))}
                  className="tap grid size-8 place-items-center rounded-full text-faint"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          <div className="flex items-center gap-2 p-3">
            <Input type="date" value={newDate} min={todayStr()} onChange={(e) => setNewDate(e.target.value)} className="flex-1" />
            <Button
              variant="secondary"
              disabled={!isValidDateStr(newDate)}
              icon={<Plus className="size-4" />}
              onClick={() => {
                up((n) => {
                  if (!n.schedule.closedDates.includes(newDate)) n.schedule.closedDates.push(newDate);
                });
                setNewDate('');
              }}
            >
              Qo&apos;shish
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 24 soatlik ko'rinish har qanday telefonda bir xil bo'lishi uchun oddiy ro'yxat (15 daqiqa qadam bilan)
const TIMES = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`);

function TimeBox({ value, onChange, bad, label }: { value: string; onChange: (v: string) => void; bad?: boolean; label?: string }) {
  const opts = TIMES.includes(value) ? TIMES : [...TIMES, value].sort();
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cx(
        'h-9 w-[62px] appearance-none rounded-xl bg-surface-2 text-center text-[14px] font-semibold tabular outline-none [text-align-last:center]',
        bad ? 'text-danger ring-1 ring-danger/60' : 'hairline',
      )}
    >
      {opts.map((t) => (
        <option key={t} value={t}>
          {t}
        </option>
      ))}
    </select>
  );
}

function DepositForm({ d, up, isOwner }: FormProps & { isOwner: boolean }) {
  const dp = d.deposit;
  return (
    <div className="space-y-5">
      <div className="card overflow-hidden">
        <SwitchRow
          title="Zakalat talab qilinsin"
          subtitle="Yoqilgan bo'lsa, mijoz vaqtni band qilish uchun oldindan to'lov qiladi"
          checked={dp.enabled}
          onChange={(v) => up((n) => void (n.deposit.enabled = v))}
        />
      </div>
      {dp.enabled && !depositActive(d) && (
        <div className="flex gap-3 rounded-2xl bg-warning/10 px-4 py-3.5 ring-1 ring-warning/25">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warning" />
          <div className="text-[13.5px] leading-relaxed">
            <b>Karta raqami kiritilmagan.</b> Karta kiritilmaguncha mijozlardan zakalat so&apos;ralmaydi — ular to&apos;lovsiz yoziladi va siz yozuvni
            qo&apos;lda tasdiqlaysiz.{!isOwner && ' Kartani faqat studiya egasi kirita oladi.'}
          </div>
        </div>
      )}
      {dp.enabled && (
        <>
          <Field label="Zakalat miqdori">
            <Segmented<DepositMode>
              value={dp.mode}
              onChange={(v) => up((n) => void (n.deposit.mode = v))}
              options={[
                { value: 'custom', label: 'Mijoz tanlaydi' },
                { value: 'percent', label: 'Foiz' },
                { value: 'fixed', label: 'Aniq summa' },
              ]}
            />
          </Field>
          {dp.mode === 'custom' && (
            <Field label="Eng kam summa" hint="Mijoz shundan kam bo'lmagan istalgan summani to'laydi (0 — cheklovsiz)">
              <MoneyInput value={dp.min} onChange={(v) => up((n) => void (n.deposit.min = v))} />
            </Field>
          )}
          {dp.mode === 'percent' && (
            <Field label="Umumiy narxdan foiz">
              <NumberInput value={dp.percent} min={1} max={100} onChange={(v) => up((n) => void (n.deposit.percent = v))} suffix="%" />
            </Field>
          )}
          {dp.mode === 'fixed' && (
            <Field label="Zakalat summasi">
              <MoneyInput value={dp.fixed} onChange={(v) => up((n) => void (n.deposit.fixed = v))} />
            </Field>
          )}
          <Field label="To'lov uchun vaqt" hint="Shu vaqt ichida chek yuborilmasa, band qilingan vaqt bo'shatiladi">
            <Segmented
              size="sm"
              value={String(dp.holdMin)}
              onChange={(v) => up((n) => void (n.deposit.holdMin = Number(v)))}
              options={[
                { value: '15', label: '15 daq' },
                { value: '30', label: '30 daq' },
                { value: '60', label: '1 soat' },
                { value: '180', label: '3 soat' },
              ]}
            />
          </Field>
        </>
      )}
      <div>
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-[12.5px] font-bold uppercase tracking-wider text-faint">Karta rekvizitlari</span>
          {!isOwner && <Badge>Faqat egasi o&apos;zgartiradi</Badge>}
        </div>
        <div className="space-y-4">
          <Field label="Karta raqami">
            <Input
              value={dp.cardNumber}
              disabled={!isOwner}
              inputMode="numeric"
              placeholder="8600 1234 5678 9012"
              onChange={(e) =>
                up((n) => {
                  const dg = e.target.value.replace(/\D/g, '').slice(0, 19);
                  n.deposit.cardNumber = dg.replace(/(.{4})/g, '$1 ').trim();
                })
              }
            />
          </Field>
          <Field label="Karta egasi">
            <Input value={dp.cardHolder} disabled={!isOwner} placeholder="XUSAYIN A." onChange={(e) => up((n) => void (n.deposit.cardHolder = e.target.value.slice(0, 60)))} />
          </Field>
          <Field label="Bank yoki karta turi" hint="Masalan: Uzcard, Humo, Kapitalbank">
            <Input value={dp.bank} disabled={!isOwner} onChange={(e) => up((n) => void (n.deposit.bank = e.target.value.slice(0, 40)))} />
          </Field>
          <Field label="Mijozga izoh" hint="To'lov sahifasida ko'rinadi (ixtiyoriy)">
            <Textarea rows={2} value={dp.note} onChange={(e) => up((n) => void (n.deposit.note = e.target.value.slice(0, 300)))} placeholder="Izohda ismingizni yozing" />
          </Field>
        </div>
      </div>
    </div>
  );
}

function CancelForm({ d, up }: FormProps) {
  const c = d.cancel;
  const modes: { v: CancelMode; t: string; s: string }[] = [
    { v: 'refund', t: 'Muddatidan oldin — qaytariladi', s: "Belgilangan soatdan oldin bekor qilinsa zakalat qaytariladi, kechroq bo'lsa — yo'q" },
    { v: 'transfer', t: "Qaytarilmaydi, ko'chirish mumkin", s: "Mijoz zakalatni yo'qotmasdan boshqa kunga ko'chira oladi" },
    { v: 'no_refund', t: 'Qaytarilmaydi', s: "Zakalat hech qanday holatda qaytarilmaydi" },
  ];
  return (
    <div className="space-y-5">
      <div className="space-y-2.5">
        {modes.map((m) => (
          <button
            key={m.v}
            onClick={() => {
              haptic.select();
              up((n) => void (n.cancel.mode = m.v));
            }}
            className={cx('tap flex w-full items-start gap-3 rounded-[20px] p-4 text-left', c.mode === m.v ? 'bg-accent/8 ring-[1.5px] ring-accent' : 'card')}
          >
            <div className={cx('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full', c.mode === m.v ? 'accent-bg' : 'ring-[1.5px] ring-line-2')}>
              {c.mode === m.v && <Check className="size-3" strokeWidth={3} />}
            </div>
            <div>
              <div className="text-[15px] font-bold">{m.t}</div>
              <div className="mt-0.5 text-[12.5px] leading-snug text-muted">{m.s}</div>
            </div>
          </button>
        ))}
      </div>
      {c.mode !== 'no_refund' && (
        <Field label="Necha soat oldin" hint={c.mode === 'refund' ? 'Shundan oldin bekor qilinsa, zakalat qaytariladi' : "Shundan oldin ko'chirish mumkin"}>
          <NumberInput value={c.hours} min={0} max={336} onChange={(v) => up((n) => void (n.cancel.hours = v))} suffix="soat" />
        </Field>
      )}
      <Field label="O'z matningiz" hint="Bo'sh qolsa, quyidagi matn avtomatik ishlatiladi">
        <Textarea rows={4} value={c.text} onChange={(e) => up((n) => void (n.cancel.text = e.target.value.slice(0, 1000)))} placeholder="Ixtiyoriy" />
      </Field>
      <div className="rounded-[20px] bg-white/4 p-4 hairline">
        <div className="mb-1.5 text-[12px] font-bold uppercase tracking-wider text-faint">Mijoz shunday ko&apos;radi</div>
        <p className="text-[13.5px] leading-relaxed text-text/85">{policyText(d)}</p>
      </div>
    </div>
  );
}

function NotifyForm({ d, up }: FormProps) {
  return (
    <div className="card divide-y divide-line overflow-hidden">
      <SwitchRow
        title="Bir kun oldin eslatma"
        subtitle="Har kuni kechqurun ertangi mijozlarga botda eslatma boradi"
        checked={d.notify.reminders}
        onChange={(v) => up((n) => void (n.notify.reminders = v))}
      />
      <SwitchRow
        title="Ishdan keyin baho so'rash"
        subtitle="«Mashinangiz tayyor» xabari bilan birga baho berish tugmasi"
        checked={d.notify.reviewRequest}
        onChange={(v) => up((n) => void (n.notify.reviewRequest = v))}
      />
    </div>
  );
}

function ThemeForm({ d, up }: FormProps) {
  return (
    <div>
      <div className="grid grid-cols-3 gap-2.5">
        {(Object.keys(ACCENTS) as AccentKey[]).map((k) => {
          const a = ACCENTS[k];
          const on = d.theme.accent === k;
          return (
            <button
              key={k}
              onClick={() => {
                haptic.select();
                up((n) => void (n.theme.accent = k));
              }}
              className={cx('tap card flex flex-col items-center gap-2.5 py-4', on && 'ring-[1.5px] ring-text')}
            >
              <span className="size-11 rounded-full" style={{ background: `linear-gradient(135deg, ${a.accent2}, ${a.accent})` }} />
              <span className="text-[13px] font-semibold">{a.name}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-4 px-1 text-[12.5px] leading-relaxed text-faint">Tanlangan rang tugmalar, belgilar va ta&apos;kidlarda ishlatiladi. Saqlagandan so&apos;ng barcha mijozlarda yangilanadi.</p>
    </div>
  );
}

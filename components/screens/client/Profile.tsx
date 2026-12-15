'use client';
import { Bell, BellRing, LayoutDashboard, MapPin, Navigation, Phone, Smartphone, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ROLE_LABEL, useApp } from '@/components/ctx';
import { Page, useNav } from '@/components/nav';
import { handleOf, igLink, tgLink } from '@/components/shared';
import { Avatar, Badge, Button, Group, Row } from '@/components/ui/base';
import { Field, PhoneInput } from '@/components/ui/form';
import { InstagramIcon, TelegramIcon } from '@/components/ui/icons';
import { CarPhoto } from '@/components/ui/car';
import { Sheet, confirmDialog, toast } from '@/components/ui/overlay';
import { api, errMsg } from '@/lib/client/api';
import { callPhone, haptic, inTelegram, openLink, requestContact, requestWriteAccess, supports } from '@/lib/client/tg';
import { fmtPhone, isValidPhone, normalizePhone } from '@/lib/shared/phone';

export default function ProfileScreen() {
  const app = useApp();
  const nav = useNav();
  const me = app.data.me;
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phone, setPhone] = useState(me.phone);
  const [busy, setBusy] = useState(false);
  const st = app.settings.studio;

  const savePhone = async (p: string) => {
    setBusy(true);
    try {
      await api('/me', { method: 'PATCH', body: { phone: normalizePhone(p) } });
      await app.reload();
      toast.success('Raqam saqlandi');
      setPhoneOpen(false);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const enableNotify = async () => {
    const ok = await requestWriteAccess();
    if (!ok) return toast.info('Ruxsat berilmadi');
    await api('/me/write-access', { method: 'POST', body: { allowed: true } }).catch(() => undefined);
    await app.reload();
    toast.success('Xabarnomalar yoqildi');
  };

  const delCar = async (id: number, model: string) => {
    const r = await confirmDialog({ title: `${model} o'chirilsinmi?`, message: "Saqlangan mashina ro'yxatdan o'chadi.", confirmText: "O'chirish", danger: true });
    if (!r.ok) return;
    try {
      await api(`/me/cars/${id}`, { method: 'DELETE' });
      await app.reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <Page title="Profil" large={false}>
      <div className="flex flex-col items-center pb-6 pt-8 text-center">
        <Avatar name={`${me.firstName} ${me.lastName}`} url={me.photoUrl} size={84} />
        <div className="mt-4 text-[22px] font-extrabold tracking-tight">{`${me.firstName} ${me.lastName}`.trim() || 'Mehmon'}</div>
        {me.username && <div className="mt-0.5 text-[14px] text-muted">@{me.username}</div>}
        {app.isStaff && (
          <Badge tone="accent" className="mt-3">
            {ROLE_LABEL[app.role]}
          </Badge>
        )}
      </div>

      <div className="space-y-5">
        {app.isStaff && (
          <Group>
            <Row icon={<LayoutDashboard className="size-5" />} title="Boshqaruv paneli" subtitle="Yozuvlar, xizmatlar, sozlamalar" onClick={() => nav.setTab('admin')} />
          </Group>
        )}

        <div>
          <div className="mb-2 px-1 text-[12.5px] font-bold uppercase tracking-wider text-faint">Ma&apos;lumotlarim</div>
          <Group>
            <Row
              icon={<Phone className="size-5" />}
              title={me.phone ? fmtPhone(me.phone) : "Raqam qo'shilmagan"}
              subtitle="Telefon raqami"
              onClick={() => {
                setPhone(me.phone);
                setPhoneOpen(true);
              }}
            />
            <Row
              icon={me.canMessage ? <BellRing className="size-5" /> : <Bell className="size-5" />}
              title={me.canMessage ? 'Xabarnomalar yoqilgan' : 'Xabarnomalarni yoqish'}
              subtitle={me.canMessage ? 'Tasdiq va eslatmalar botga keladi' : 'Tasdiq va eslatmalarni botda oling'}
              onClick={me.canMessage ? undefined : enableNotify}
              right={me.canMessage ? <Badge tone="green">Faol</Badge> : undefined}
            />
          </Group>
        </div>

        <div>
          <div className="mb-2 px-1 text-[12.5px] font-bold uppercase tracking-wider text-faint">Mashinalarim</div>
          {app.data.cars.length ? (
            <Group>
              {app.data.cars.map((c) => (
                <Row
                  key={c.id}
                  media={<CarPhoto model={c.model} carClass={c.carClass} className="h-9 w-[72px]" />}
                  title={c.model}
                  subtitle={`${app.settings.carClasses.find((k) => k.key === c.carClass)?.name || ''}${c.plate ? ` · ${c.plate}` : ''}`}
                  right={
                    <button aria-label="O'chirish" onClick={() => delCar(c.id, c.model)} className="tap grid size-9 place-items-center rounded-full text-faint">
                      <Trash2 className="size-[18px]" />
                    </button>
                  }
                />
              ))}
            </Group>
          ) : (
            <div className="card px-4 py-3.5 text-[13.5px] text-muted">Birinchi yozilishda mashinangiz shu yerga saqlanadi.</div>
          )}
        </div>

        {(st.address || st.phone || st.telegram || st.instagram) && (
          <div>
            <div className="mb-2 px-1 text-[12.5px] font-bold uppercase tracking-wider text-faint">Studiya</div>
            <Group>
              {st.address && (
                <Row
                  icon={<MapPin className="size-5" />}
                  title={st.address}
                  subtitle={st.landmark || (st.mapUrl ? "Xaritada ochish" : undefined)}
                  right={st.mapUrl ? <Navigation className="size-4 shrink-0 text-accent" /> : undefined}
                  chevron={false}
                  onClick={st.mapUrl ? () => openLink(st.mapUrl) : undefined}
                />
              )}
              {st.phone && <Row icon={<Phone className="size-5" />} title="Qo'ng'iroq qilish" subtitle={fmtPhone(st.phone)} onClick={() => callPhone(st.phone)} />}
              {st.telegram && <Row icon={<TelegramIcon className="size-5" />} title="Telegram orqali yozish" onClick={() => openLink(tgLink(st.telegram))} />}
              {st.instagram && <Row icon={<InstagramIcon className="size-5" />} title="Instagram" subtitle={handleOf(st.instagram)} onClick={() => openLink(igLink(st.instagram))} />}
            </Group>
          </div>
        )}

        <div className="pt-2 text-center text-[12px] text-faint">
          ID: {me.id} ·{' '}
          <button onClick={() => nav.push('photo-credits', {})} className="tap font-semibold underline decoration-dotted underline-offset-2">
            Rasmlar manbalari
          </button>
        </div>
      </div>

      <Sheet
        open={phoneOpen}
        onClose={() => setPhoneOpen(false)}
        title="Telefon raqami"
        footer={
          <Button className="w-full" loading={busy} disabled={!isValidPhone(phone)} onClick={() => savePhone(phone)}>
            Saqlash
          </Button>
        }
      >
        <Field label="Raqam">
          <PhoneInput value={phone} onChange={setPhone} autoFocus />
        </Field>
        {inTelegram() && supports('6.9') && (
          <Button
            variant="secondary"
            className="mt-3 w-full"
            icon={<Smartphone className="size-[18px] text-accent" />}
            onClick={async () => {
              const p = await requestContact();
              if (p) {
                haptic.success();
                await savePhone(p);
              }
            }}
          >
            Telegram&apos;dagi raqamni yuborish
          </Button>
        )}
      </Sheet>
    </Page>
  );
}


'use client';
import { Copy, Megaphone, Phone, Send, Share2, ShieldCheck, Square, UserPlus, Users, Wrench } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ROLE_LABEL, useApp } from '@/components/ctx';
import { Page, useMainButton, useNav } from '@/components/nav';
import { BookingCard, SearchBox, useDebounced } from '@/components/shared';
import { Avatar, Badge, Button, Empty, Group, IconButton, Row, Skeleton, cx } from '@/components/ui/base';
import { Field, SwitchRow, Textarea } from '@/components/ui/form';
import { ImageDrop } from '@/components/ui/media';
import { Sheet, confirmDialog, toast } from '@/components/ui/overlay';
import { api, errMsg, refresh, uploadImage, useApi } from '@/lib/client/api';
import { callPhone, copyText, haptic, openLink, shareLink } from '@/lib/client/tg';
import { fmtCompact } from '@/lib/shared/money';
import { fmtPhone } from '@/lib/shared/phone';
import { fmtDateShort, localTimeStr } from '@/lib/shared/time';
import type { Booking, Role } from '@/lib/shared/types';

// ===================== Mijozlar =====================

interface ClientRow {
  key: string;
  name: string;
  phone: string;
  userId: number | null;
  username: string;
  reachable: boolean;
  bookings: number;
  visits: number;
  spent: number;
  lastAt: string;
  car: string;
}

export function AdminClients() {
  const nav = useNav();
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim(), 350);
  const { data, isLoading } = useApi<{ items: ClientRow[] }>(`/admin/clients${dq ? `?q=${encodeURIComponent(dq)}` : ''}`);
  const items = data?.items || [];
  return (
    <Page title="Mijozlar" subtitle={data ? `${items.length} ta mijoz` : undefined}>
      <SearchBox value={q} onChange={setQ} placeholder="Ism, telefon yoki mashina" />
      <div className="mt-4">
        {isLoading && !data && <Skeleton className="h-60" />}
        {data && !items.length && <Empty icon={<Users className="size-7" />} title={dq ? 'Topilmadi' : "Hali mijozlar yo'q"} />}
        {items.length > 0 && (
          <Group>
            {items.map((c) => (
              <Row
                key={c.key}
                icon={<Avatar name={c.name} size={40} />}
                title={c.name}
                subtitle={`${fmtPhone(c.phone)} · ${c.visits} ta tashrif${c.spent ? ` · ${fmtCompact(c.spent)}` : ''}`}
                onClick={() => nav.push('a-client', { userId: c.userId, phone: c.phone, name: c.name, username: c.username })}
                className="[&>div:first-child]:bg-transparent"
              />
            ))}
          </Group>
        )}
      </div>
    </Page>
  );
}

export function AdminClient({ params }: { params: { userId: number | null; phone: string; name: string; username?: string } }) {
  const nav = useNav();
  const { data, isLoading } = useApi<{ items: Booking[] }>(
    `/admin/clients/bookings?userId=${params.userId || ''}&phone=${encodeURIComponent(params.phone || '')}`,
  );
  const items = data?.items || [];
  const done = items.filter((b) => b.status === 'done');
  const spent = done.reduce((a, b) => a + b.total, 0);
  const cancelled = items.filter((b) => ['cancelled', 'no_show'].includes(b.status)).length;
  return (
    <Page title={params.name} large={false}>
      <div className="flex flex-col items-center pb-5 pt-6 text-center">
        <Avatar name={params.name} size={72} />
        <div className="mt-3 text-[22px] font-extrabold tracking-tight">{params.name}</div>
        <div className="mt-0.5 text-[14px] text-muted tabular">{fmtPhone(params.phone)}</div>
        <div className="mt-4 flex gap-2">
          <Button size="sm" icon={<Phone className="size-4" />} onClick={() => callPhone(params.phone)}>
            Qo&apos;ng&apos;iroq
          </Button>
          {params.username && (
            <Button size="sm" variant="secondary" icon={<Send className="size-4" />} onClick={() => openLink(`https://t.me/${params.username}`)}>
              Telegram
            </Button>
          )}
          <IconButton label="Nusxalash" onClick={async () => (await copyText(params.phone)) && toast.success('Raqam nusxalandi')}>
            <Copy className="size-4" />
          </IconButton>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <MiniStat label="Tashrif" value={String(done.length)} />
        <MiniStat label="Sarflagan" value={fmtCompact(spent)} />
        <MiniStat label="Bekor" value={String(cancelled)} />
      </div>
      <div className="mb-2 mt-6 px-1 text-[12.5px] font-bold uppercase tracking-wider text-faint">Yozuvlar</div>
      {isLoading && !data && <Skeleton className="h-28" />}
      <div className="space-y-2.5">
        {items.map((b) => (
          <BookingCard key={b.id} b={b} admin onClick={() => nav.push('a-booking', { id: b.id })} />
        ))}
      </div>
    </Page>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card px-3 py-3 text-center">
      <div className="font-display text-[18px] font-semibold tabular">{value}</div>
      <div className="mt-0.5 text-[12px] text-muted">{label}</div>
    </div>
  );
}

// ===================== Xodimlar =====================

interface StaffRow {
  id: number;
  name: string;
  username: string;
  role: Role;
}

export function AdminStaff() {
  const app = useApp();
  const { data, mutate } = useApi<{ items: StaffRow[] }>('/admin/staff');
  const [invite, setInvite] = useState(false);
  const [edit, setEdit] = useState<StaffRow | null>(null);
  const items = data?.items || [];

  const setRole = async (u: StaffRow, role: string) => {
    try {
      await api(`/admin/staff/${u.id}`, { method: 'PATCH', body: { role } });
      toast.success(role === 'client' ? 'Xodim olib tashlandi' : 'Rol yangilandi');
      setEdit(null);
      mutate();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  useMainButton(app.isOwner ? { text: 'Xodim taklif qilish', onClick: () => setInvite(true) } : null);

  return (
    <Page title="Xodimlar" subtitle="Kim ilovani boshqara oladi">
      <div className="card space-y-3 p-4 text-[13.5px] leading-relaxed">
        <div className="flex gap-3">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-accent" />
          <div>
            <b>Administrator</b> — yozuvlar, to&apos;lovlar, xizmatlar, sozlamalar. To&apos;lov kartasini faqat egasi o&apos;zgartiradi.
          </div>
        </div>
        <div className="flex gap-3">
          <Wrench className="mt-0.5 size-5 shrink-0 text-accent" />
          <div>
            <b>Usta</b> — kunlik jadval, ishni boshlash/yakunlash va foto-hisobot.
          </div>
        </div>
      </div>
      <div className="mt-5">
        {!data && <Skeleton className="h-40" />}
        {items.length > 0 && (
          <Group>
            {items.map((u) => (
              <Row
                key={u.id}
                icon={<Avatar name={u.name} size={40} />}
                title={u.name}
                subtitle={u.username ? `@${u.username}` : `ID ${u.id}`}
                right={<Badge tone={u.role === 'owner' ? 'accent' : u.role === 'admin' ? 'blue' : 'gray'}>{ROLE_LABEL[u.role]}</Badge>}
                onClick={app.isOwner && u.role !== 'owner' ? () => setEdit(u) : undefined}
                className="[&>div:first-child]:bg-transparent"
              />
            ))}
          </Group>
        )}
      </div>
      {!app.isOwner && <p className="mt-4 px-1 text-[12.5px] text-faint">Xodim qo&apos;shish va olib tashlash faqat studiya egasi uchun.</p>}

      <InviteSheet open={invite} onClose={() => setInvite(false)} />
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.name}>
        <div className="space-y-2.5 pb-2">
          {(['admin', 'master'] as const).map((r) => (
            <Button key={r} variant={edit?.role === r ? 'primary' : 'secondary'} className="w-full" onClick={() => edit && setRole(edit, r)}>
              {ROLE_LABEL[r]}
            </Button>
          ))}
          <Button variant="danger" className="w-full" onClick={() => edit && setRole(edit, 'client')}>
            Xodimlikdan chiqarish
          </Button>
        </div>
      </Sheet>
    </Page>
  );
}

function InviteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [role, setRole] = useState<'admin' | 'master'>('master');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) setLink('');
  }, [open]);
  const create = async () => {
    setBusy(true);
    try {
      const r = await api<{ link: string }>('/admin/staff/invite', { method: 'POST', body: { role } });
      setLink(r.link);
      haptic.success();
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
      title="Xodim taklif qilish"
      footer={
        link ? (
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" icon={<Copy className="size-4" />} onClick={async () => (await copyText(link)) && toast.success('Havola nusxalandi')}>
              Nusxalash
            </Button>
            <Button icon={<Share2 className="size-4" />} onClick={() => shareLink(link, `Xusayin Detailing: ${ROLE_LABEL[role]} sifatida qo'shilish uchun havola`)}>
              Yuborish
            </Button>
          </div>
        ) : (
          <Button className="w-full" loading={busy} icon={<UserPlus className="size-[18px]" />} onClick={create}>
            Havola yaratish
          </Button>
        )
      }
    >
      {!link ? (
        <div className="space-y-2.5">
          {(['master', 'admin'] as const).map((r) => (
            <button
              key={r}
              onClick={() => {
                haptic.select();
                setRole(r);
              }}
              className={cx('tap flex w-full items-center gap-3 rounded-[18px] p-4 text-left', role === r ? 'bg-accent/8 ring-[1.5px] ring-accent' : 'card')}
            >
              {r === 'admin' ? <ShieldCheck className="size-6 text-accent" /> : <Wrench className="size-6 text-accent" />}
              <div>
                <div className="text-[15px] font-bold">{ROLE_LABEL[r]}</div>
                <div className="text-[12.5px] text-muted">{r === 'admin' ? "Deyarli to'liq boshqaruv" : 'Jadval va ish jarayoni'}</div>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="card break-all p-4 font-mono text-[13px] text-accent">{link}</div>
          <p className="text-[13.5px] leading-relaxed text-muted">
            Havolani xodimga yuboring. U havolani ochib, botda <b className="text-text">«Start»</b> ni bossa, {ROLE_LABEL[role].toLowerCase()} sifatida qo&apos;shiladi.
            Havola 7 kun amal qiladi va bir marta ishlatiladi.
          </p>
        </div>
      )}
    </Sheet>
  );
}

// ===================== Ommaviy xabar =====================

interface BroadcastRow {
  id: number;
  text: string;
  imageUrl: string | null;
  withButton: boolean;
  status: 'sending' | 'done' | 'cancelled';
  total: number;
  sent: number;
  failed: number;
  createdAt: string;
  finishedAt: string | null;
}

export function AdminBroadcast() {
  const { data, mutate } = useApi<{ items: BroadcastRow[]; recipients: number }>('/admin/broadcasts');
  const [text, setText] = useState('');
  const [image, setImage] = useState<{ id: string; url: string } | null>(null);
  const [withButton, setWithButton] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [running, setRunning] = useState<BroadcastRow | null>(null);
  const stop = useRef(false);
  const limit = image ? 1000 : 3800;
  const recipients = data?.recipients ?? 0;

  const loop = async (b: BroadcastRow) => {
    stop.current = false;
    let cur = b;
    setRunning(cur);
    while (cur.status === 'sending' && !stop.current) {
      try {
        cur = await api<BroadcastRow>(`/admin/broadcasts/${cur.id}/step`, { method: 'POST' });
        setRunning(cur);
      } catch (e) {
        toast.error(errMsg(e));
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
    if (cur.status === 'done') {
      haptic.success();
      toast.success(`Yuborildi: ${cur.sent} ta`);
    }
    setRunning(null);
    mutate();
  };

  // Tugallanmagan yuborish bo'lsa — davom ettirish
  useEffect(() => {
    const pending = data?.items.find((b) => b.status === 'sending');
    if (pending && !running) loop(pending);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.items]);

  const test = async () => {
    if (text.trim().length < 2) return toast.error('Xabar matnini yozing');
    setTesting(true);
    try {
      await api('/admin/broadcasts/test', { method: 'POST', body: { text, imageId: image?.id, withButton } });
      toast.success('Sinov xabari sizga botda yuborildi');
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setTesting(false);
    }
  };

  const send = async () => {
    if (text.trim().length < 2) return toast.error('Xabar matnini yozing');
    const r = await confirmDialog({
      title: `${recipients} ta mijozga yuborilsinmi?`,
      message: "Yuborish boshlangach, bu oynani yopmang — jarayon shu yerda ko'rinib turadi.",
      confirmText: 'Yuborish',
    });
    if (!r.ok) return;
    try {
      const b = await api<BroadcastRow>('/admin/broadcasts', { method: 'POST', body: { text, imageId: image?.id, withButton } });
      setText('');
      setImage(null);
      loop(b);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const cancel = async () => {
    if (!running) return;
    stop.current = true;
    await api(`/admin/broadcasts/${running.id}/cancel`, { method: 'POST' }).catch(() => undefined);
    toast.info("Yuborish to'xtatildi");
    refresh('/admin/broadcasts');
  };

  useMainButton(running ? null : { text: recipients ? `Yuborish · ${recipients} kishiga` : "Qabul qiluvchilar yo'q", disabled: !recipients || !text.trim(), onClick: send });

  return (
    <Page title="Xabar yuborish" subtitle={`Bot orqali · ${recipients} ta mijoz xabar olishi mumkin`}>
      {running ? (
        <div className="card p-5">
          <div className="flex items-center gap-3">
            <Megaphone className="size-6 text-accent" />
            <div className="flex-1 text-[16px] font-bold">Yuborilmoqda…</div>
            <span className="text-[14px] font-semibold tabular text-muted">
              {running.sent + running.failed}/{running.total}
            </span>
          </div>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/8">
            <div
              className="h-full rounded-full bg-accent transition-all duration-500"
              style={{ width: `${running.total ? ((running.sent + running.failed) / running.total) * 100 : 0}%` }}
            />
          </div>
          <div className="mt-2 text-[12.5px] text-muted">
            Yetkazildi: {running.sent}
            {running.failed ? ` · yetkazilmadi: ${running.failed}` : ''}
          </div>
          <Button variant="danger" size="sm" className="mt-4" icon={<Square className="size-3.5" />} onClick={cancel}>
            To&apos;xtatish
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <Field label="Xabar matni" hint={`${text.length}/${limit}`}>
            <Textarea rows={6} value={text} onChange={(e) => setText(e.target.value.slice(0, limit))} placeholder="Masalan: Bu hafta keramik qoplamaga 15% chegirma! Joylar cheklangan." />
          </Field>
          <ImageDrop
            url={image?.url}
            aspect="aspect-[16/9]"
            label="Rasm qo'shish (ixtiyoriy)"
            loading={uploading}
            onPick={async (f) => {
              setUploading(true);
              try {
                setImage(await uploadImage<{ id: string; url: string }>('/admin/images', f, undefined, 1600));
              } catch (e) {
                toast.error(errMsg(e));
              } finally {
                setUploading(false);
              }
            }}
            onRemove={() => setImage(null)}
          />
          <div className="card overflow-hidden">
            <SwitchRow title="«Ilovani ochish» tugmasi" subtitle="Xabar ostida yozilish tugmasi bo'ladi" checked={withButton} onChange={setWithButton} />
          </div>
          <Button variant="secondary" className="w-full" loading={testing} icon={<Send className="size-4" />} onClick={test}>
            Avval o&apos;zimga sinab ko&apos;rish
          </Button>
          <p className="px-1 text-[12.5px] leading-relaxed text-faint">
            Xabar faqat botni ishga tushirgan va xabar olishga rozi bo&apos;lgan mijozlarga boradi. Juda tez-tez yubormang — mijozlar botni bloklashi mumkin.
          </p>
        </div>
      )}

      {!!data?.items.length && (
        <div className="mt-8">
          <div className="mb-2 px-1 text-[12.5px] font-bold uppercase tracking-wider text-faint">Oldingi xabarlar</div>
          <div className="space-y-2.5">
            {data.items.map((b) => (
              <div key={b.id} className="card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] text-faint">
                    {fmtDateShort(b.createdAt)}, {localTimeStr(b.createdAt)}
                  </span>
                  <Badge tone={b.status === 'done' ? 'green' : b.status === 'sending' ? 'blue' : 'gray'}>
                    {b.status === 'done' ? `${b.sent}/${b.total} yetkazildi` : b.status === 'sending' ? 'Yuborilmoqda' : "To'xtatilgan"}
                  </Badge>
                </div>
                <p className="mt-2 line-clamp-3 whitespace-pre-line text-[14px] leading-relaxed text-text/90">{b.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </Page>
  );
}


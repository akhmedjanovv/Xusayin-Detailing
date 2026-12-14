'use client';
import { ArrowDown, ArrowUp, EyeOff, Images, MessageSquareQuote, Sparkles, Star, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '@/components/ctx';
import { Page, useMainButton, useNav } from '@/components/nav';
import { type PortfolioView, imgUrl, useDayLen } from '@/components/shared';
import { Badge, Button, Empty, Skeleton, cx } from '@/components/ui/base';
import { Field, Input, MoneyInput, NumberInput, Stars, Switch, SwitchRow, Textarea } from '@/components/ui/form';
import { CategoryIcon } from '@/components/ui/icons';
import { ImageDrop } from '@/components/ui/media';
import { Sheet, confirmDialog, toast } from '@/components/ui/overlay';
import { api, errMsg, refresh, uploadImage, useApi } from '@/lib/client/api';
import { haptic } from '@/lib/client/tg';
import { fmtMoney, fmtNum, fmtRating } from '@/lib/shared/money';
import { fmtDate, fmtDuration } from '@/lib/shared/time';
import type { CarClassKey, Prices, Review, Service } from '@/lib/shared/types';
import { ServiceThumb } from '../client/Home';

// ===================== Xizmatlar ro'yxati =====================

export function AdminServices() {
  const app = useApp();
  const nav = useNav();
  const dayLen = useDayLen();
  const { data, mutate, isLoading } = useApi<{ items: Service[] }>('/admin/services');
  const [order, setOrder] = useState<Service[] | null>(null);
  const items = order || data?.items || [];

  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    haptic.select();
    setOrder(next);
  };

  const saveOrder = async () => {
    if (!order) return;
    try {
      await api('/admin/services/reorder', { method: 'POST', body: { ids: order.map((s) => s.id) } });
      toast.success('Tartib saqlandi');
      await mutate();
      refresh('/bootstrap');
      setOrder(null);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  useMainButton(order ? { text: 'Tartibni saqlash', onClick: saveOrder } : { text: "Yangi xizmat qo'shish", tone: 'neutral', onClick: () => nav.push('a-service', {}) });

  return (
    <Page
      title="Xizmat va narxlar"
      subtitle={`${items.length} ta xizmat`}
      right={
        items.length > 1 ? (
          <Button size="sm" variant={order ? 'primary' : 'secondary'} onClick={() => (order ? setOrder(null) : setOrder(items))}>
            {order ? 'Bekor' : 'Tartib'}
          </Button>
        ) : undefined
      }
    >
      {isLoading && !data && (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      )}
      {data && !items.length && <Empty icon={<Sparkles className="size-7" />} title="Xizmatlar yo'q" text="Birinchi xizmatni qo'shing." />}
      <div className="space-y-2.5">
        {items.map((s, i) => {
          const vals = Object.values(s.prices).filter((v) => v > 0);
          const min = vals.length ? Math.min(...vals) : 0;
          const max = vals.length ? Math.max(...vals) : 0;
          const cat = app.settings.categories.find((c) => c.key === s.category);
          return (
            <div key={s.id} className={cx('card flex items-center gap-3 p-3', !s.active && 'opacity-60')}>
              <button className="tap flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => !order && nav.push('a-service', { id: s.id })}>
                <ServiceThumb s={s} size={52} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[15px] font-bold">{s.name}</span>
                    {s.popular && <Star className="size-3.5 shrink-0 fill-accent text-accent" />}
                    {!s.active && <EyeOff className="size-3.5 shrink-0 text-faint" />}
                  </div>
                  <div className="mt-0.5 truncate text-[12.5px] text-muted">
                    {cat?.name || s.category} · {fmtDuration(s.durationMin, dayLen)}
                  </div>
                  <div className="mt-0.5 text-[13px] font-semibold tabular">
                    {min === max ? fmtMoney(min) : `${fmtNum(min)} – ${fmtMoney(max)}`}
                  </div>
                </div>
              </button>
              {order && (
                <div className="flex flex-col gap-1">
                  <button aria-label="Yuqoriga" disabled={i === 0} onClick={() => move(i, -1)} className="tap grid size-8 place-items-center rounded-lg bg-surface-3 disabled:opacity-30">
                    <ArrowUp className="size-4" />
                  </button>
                  <button
                    aria-label="Pastga"
                    disabled={i === items.length - 1}
                    onClick={() => move(i, 1)}
                    className="tap grid size-8 place-items-center rounded-lg bg-surface-3 disabled:opacity-30"
                  >
                    <ArrowDown className="size-4" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Page>
  );
}

// ===================== Xizmatni tahrirlash =====================

const EMPTY_PRICES: Prices = { sedan: 0, crossover: 0, suv: 0, minivan: 0 };

export function AdminServiceEdit({ params }: { params: { id?: number } }) {
  const app = useApp();
  const nav = useNav();
  const dayLen = useDayLen();
  const { data } = useApi<{ items: Service[] }>('/admin/services');
  const cur = params.id ? data?.items.find((s) => s.id === params.id) : undefined;
  const [loaded, setLoaded] = useState(!params.id);
  const [name, setName] = useState('');
  const [category, setCategory] = useState(app.settings.categories[0]?.key || 'extra');
  const [short, setShort] = useState('');
  const [description, setDescription] = useState('');
  const [hours, setHours] = useState(1);
  const [mins, setMins] = useState(0);
  const [prices, setPrices] = useState<Prices>(EMPTY_PRICES);
  const [imageId, setImageId] = useState<string | null>(null);
  const [popular, setPopular] = useState(false);
  const [active, setActive] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loaded || !cur) return;
    setName(cur.name);
    setCategory(cur.category);
    setShort(cur.short);
    setDescription(cur.description);
    setHours(Math.floor(cur.durationMin / 60));
    setMins(cur.durationMin % 60);
    setPrices(cur.prices);
    setImageId(cur.imageId);
    setPopular(cur.popular);
    setActive(cur.active);
    setLoaded(true);
  }, [cur, loaded]);

  const duration = hours * 60 + mins;

  const save = async () => {
    if (!name.trim()) return toast.error('Xizmat nomini kiriting');
    if (duration < 10) return toast.error('Davomiylikni kiriting');
    if (!Object.values(prices).some((v) => v > 0)) return toast.error('Kamida bitta narxni kiriting');
    setBusy(true);
    try {
      const body = { name: name.trim(), category, short: short.trim(), description: description.trim(), durationMin: duration, prices, imageId, popular, active };
      if (params.id) await api(`/admin/services/${params.id}`, { method: 'PATCH', body });
      else await api('/admin/services', { method: 'POST', body });
      haptic.success();
      toast.success('Saqlandi');
      refresh(['/admin/services', '/bootstrap']);
      nav.pop();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!params.id) return;
    const r = await confirmDialog({
      title: "Xizmat o'chirilsinmi?",
      message: "Avvalgi yozuvlar saqlanib qoladi. Vaqtincha yashirish uchun «Mijozlarga ko'rinsin» ni o'chirib qo'ying.",
      confirmText: "O'chirish",
      danger: true,
    });
    if (!r.ok) return;
    try {
      await api(`/admin/services/${params.id}`, { method: 'DELETE' });
      toast.success("O'chirildi");
      refresh(['/admin/services', '/bootstrap']);
      nav.pop();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  useMainButton(loaded ? { text: 'Saqlash', loading: busy, onClick: save } : null);

  if (!loaded) {
    return (
      <Page title="Xizmat">
        <Skeleton className="h-48" />
      </Page>
    );
  }

  return (
    <Page title={params.id ? 'Xizmatni tahrirlash' : 'Yangi xizmat'}>
      <div className="space-y-5">
        <ImageDrop
          url={imgUrl(imageId)}
          aspect="aspect-[16/9]"
          label="Rasm qo'shish"
          hint="Ixtiyoriy. Rasm bo'lmasa, chiroyli belgi ko'rsatiladi"
          loading={uploading}
          onPick={async (f) => {
            setUploading(true);
            try {
              const r = await uploadImage<{ id: string }>('/admin/images', f, undefined, 1400);
              setImageId(r.id);
            } catch (e) {
              toast.error(errMsg(e));
            } finally {
              setUploading(false);
            }
          }}
          onRemove={() => setImageId(null)}
        />
        <Field label="Nomi">
          <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 100))} placeholder="Masalan: Keramik qoplama" />
        </Field>
        <Field label="Bo'lim">
          <div className="flex flex-wrap gap-2">
            {app.settings.categories.map((c) => (
              <button
                key={c.key}
                onClick={() => {
                  haptic.select();
                  setCategory(c.key);
                }}
                className={cx(
                  'tap inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-semibold',
                  category === c.key ? 'accent-bg' : 'bg-surface-2 text-muted hairline',
                )}
              >
                <CategoryIcon name={c.icon} className="size-4" />
                {c.name}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Qisqa tavsif" hint="Ro'yxatda ko'rinadi (1–2 qator)">
          <Input value={short} onChange={(e) => setShort(e.target.value.slice(0, 200))} placeholder="Yaltiroqlikni tiklash, chiziqlarni yo'qotish" />
        </Field>
        <Field label="Batafsil" hint="Nimalar kiradi, kafolat va h.k.">
          <Textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value.slice(0, 3000))} />
        </Field>
        <Field label="Davomiyligi" hint={`Jami: ${fmtDuration(duration, dayLen)}. Bir necha kunlik ishlar ish vaqtiga qarab keyingi kunlarga o'tadi.`}>
          <div className="grid grid-cols-2 gap-2.5">
            <NumberInput key={`h${loaded}`} value={hours} onChange={setHours} min={0} max={336} suffix="soat" />
            <NumberInput key={`m${loaded}`} value={mins} onChange={setMins} min={0} max={59} suffix="daqiqa" />
          </div>
        </Field>
        <Field label="Narxlar (mashina turiga qarab)">
          <div className="card divide-y divide-line overflow-hidden">
            {app.settings.carClasses.map((c, i) => (
              <div key={c.key} className="flex items-center gap-3 py-1.5 pl-4 pr-1.5">
                <div className="w-24 shrink-0 text-[14px] font-semibold">{c.name}</div>
                <div className="min-w-0 flex-1">
                  <MoneyInput value={prices[c.key as CarClassKey]} onChange={(v) => setPrices((p) => ({ ...p, [c.key]: v }))} />
                </div>
                {i === 0 && prices.sedan > 0 && (
                  <button
                    onClick={() => setPrices({ sedan: prices.sedan, crossover: prices.sedan, suv: prices.sedan, minivan: prices.sedan })}
                    className="tap shrink-0 px-2 text-[11.5px] font-semibold text-accent"
                  >
                    Barchasiga
                  </button>
                )}
              </div>
            ))}
          </div>
        </Field>
        <div className="card divide-y divide-line overflow-hidden">
          <SwitchRow title="Mijozlarga ko'rinsin" subtitle="O'chirsangiz, xizmat vaqtincha yashiriladi" checked={active} onChange={setActive} />
          <SwitchRow title="Ommabop" subtitle="Bosh sahifada ko'rsatiladi" checked={popular} onChange={setPopular} />
        </div>
        {params.id && (
          <Button variant="ghost" className="w-full text-danger" icon={<Trash2 className="size-[18px]" />} onClick={remove}>
            Xizmatni o&apos;chirish
          </Button>
        )}
      </div>
    </Page>
  );
}

// ===================== Portfolio =====================

export function AdminPortfolio() {
  const { data, mutate, isLoading } = useApi<{ items: PortfolioView[] }>('/admin/portfolio');
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState<PortfolioView | null>(null);
  const items = data?.items || [];

  const move = async (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    await mutate({ items: next }, { revalidate: false });
    await api('/admin/portfolio/reorder', { method: 'POST', body: { ids: next.map((p) => p.id) } }).catch((e) => toast.error(errMsg(e)));
    refresh('/portfolio');
  };

  useMainButton({ text: "Ish qo'shish", onClick: () => setAdding(true) });

  return (
    <Page title="Portfolio" subtitle="«Oldin / Keyin» suratlari mijozlarni ishontiradi">
      {isLoading && !data && (
        <div className="grid grid-cols-2 gap-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[4/5]" />
          ))}
        </div>
      )}
      {data && !items.length && (
        <Empty
          icon={<Images className="size-7" />}
          title="Hali ishlar yo'q"
          text="Eng yaxshi ishlaringizning «oldin / keyin» suratlarini qo'shing — mijozlar ularni ilovada ko'radi. Pastdagi tugmani bosing."
        />
      )}
      <div className="grid grid-cols-2 gap-2.5">
        {items.map((p, i) => (
          <div key={p.id} className="relative">
            <button onClick={() => setEdit(p)} className="tap relative block aspect-[4/5] w-full overflow-hidden rounded-[20px] hairline">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.afterUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
              {p.beforeUrl && <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white">O/K</span>}
              <div className="absolute inset-x-2.5 bottom-2.5 text-left text-[12.5px] font-semibold leading-snug text-white">{p.title || 'Nomsiz'}</div>
            </button>
            <div className="absolute right-2 top-2 flex gap-1">
              <button aria-label="Oldinga" disabled={i === 0} onClick={() => move(i, -1)} className="tap grid size-7 place-items-center rounded-full bg-black/60 text-white disabled:opacity-30">
                <ArrowUp className="size-3.5" />
              </button>
              <button
                aria-label="Orqaga"
                disabled={i === items.length - 1}
                onClick={() => move(i, 1)}
                className="tap grid size-7 place-items-center rounded-full bg-black/60 text-white disabled:opacity-30"
              >
                <ArrowDown className="size-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
      <PortfolioAdd
        open={adding}
        onClose={() => setAdding(false)}
        onDone={() => {
          mutate();
          refresh('/portfolio');
        }}
      />
      <PortfolioEdit
        item={edit}
        onClose={() => setEdit(null)}
        onDone={() => {
          mutate();
          refresh('/portfolio');
        }}
      />
    </Page>
  );
}

function CategoryChips({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const app = useApp();
  return (
    <div className="flex flex-wrap gap-2">
      {app.settings.categories.map((c) => (
        <button
          key={c.key}
          onClick={() => {
            haptic.select();
            onChange(value === c.key ? '' : c.key);
          }}
          className={cx('tap h-9 rounded-full px-3.5 text-[13px] font-semibold', value === c.key ? 'accent-bg' : 'bg-surface-2 text-muted hairline')}
        >
          {c.name}
        </button>
      ))}
    </div>
  );
}

function PortfolioAdd({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [before, setBefore] = useState<{ id: string; url: string } | null>(null);
  const [after, setAfter] = useState<{ id: string; url: string } | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [up, setUp] = useState<'before' | 'after' | null>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (which: 'before' | 'after', f: File) => {
    setUp(which);
    try {
      const r = await uploadImage<{ id: string; url: string }>('/admin/images', f, undefined, 1600);
      (which === 'before' ? setBefore : setAfter)(r);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setUp(null);
    }
  };

  const save = async () => {
    if (!after) return toast.error('«Keyin» rasmini yuklang');
    setBusy(true);
    try {
      await api('/admin/portfolio', { method: 'POST', body: { title: title.trim(), category, beforeImageId: before?.id || '', afterImageId: after.id } });
      toast.success("Qo'shildi");
      onDone();
      onClose();
      setBefore(null);
      setAfter(null);
      setTitle('');
      setCategory('');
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
      title="Yangi ish"
      footer={
        <Button className="w-full" loading={busy} disabled={!after || !!up} onClick={save}>
          Saqlash
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <div className="mb-1.5 px-1 text-[12.5px] font-semibold text-muted">Oldin (ixtiyoriy)</div>
            <ImageDrop url={before?.url} aspect="aspect-[4/5]" label="Oldin" loading={up === 'before'} onPick={(f) => pick('before', f)} onRemove={() => setBefore(null)} />
          </div>
          <div>
            <div className="mb-1.5 px-1 text-[12.5px] font-semibold text-muted">Keyin</div>
            <ImageDrop url={after?.url} aspect="aspect-[4/5]" label="Keyin" loading={up === 'after'} onPick={(f) => pick('after', f)} onRemove={() => setAfter(null)} />
          </div>
        </div>
        <Field label="Sarlavha">
          <Input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} placeholder="Malibu 2 · keramika 9H" />
        </Field>
        <Field label="Bo'lim">
          <CategoryChips value={category} onChange={setCategory} />
        </Field>
      </div>
    </Sheet>
  );
}

function PortfolioEdit({ item, onClose, onDone }: { item: PortfolioView | null; onClose: () => void; onDone: () => void }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (item) {
      setTitle(item.title);
      setCategory(item.category);
    }
  }, [item]);
  const save = async () => {
    if (!item) return;
    setBusy(true);
    try {
      await api(`/admin/portfolio/${item.id}`, { method: 'PATCH', body: { title: title.trim(), category } });
      onDone();
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!item) return;
    const r = await confirmDialog({ title: "Ish o'chirilsinmi?", confirmText: "O'chirish", danger: true });
    if (!r.ok) return;
    try {
      await api(`/admin/portfolio/${item.id}`, { method: 'DELETE' });
      onDone();
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <Sheet
      open={!!item}
      onClose={onClose}
      title="Ishni tahrirlash"
      footer={
        <div className="grid grid-cols-[auto_1fr] gap-2.5">
          <Button variant="danger" onClick={remove} aria-label="O'chirish">
            <Trash2 className="size-[18px]" />
          </Button>
          <Button loading={busy} onClick={save}>
            Saqlash
          </Button>
        </div>
      }
    >
      {item && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            {item.beforeUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.beforeUrl} alt="" className="aspect-[4/5] w-full rounded-2xl object-cover" />
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.afterUrl} alt="" className={cx('aspect-[4/5] w-full rounded-2xl object-cover', !item.beforeUrl && 'col-span-2 aspect-[16/10]')} />
          </div>
          <Field label="Sarlavha">
            <Input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} />
          </Field>
          <Field label="Bo'lim">
            <CategoryChips value={category} onChange={setCategory} />
          </Field>
        </div>
      )}
    </Sheet>
  );
}

// ===================== Sharhlar =====================

export function AdminReviews() {
  const { data, mutate, isLoading } = useApi<{ items: Review[]; summary: { avg: number; count: number } }>('/admin/reviews');
  const items = data?.items || [];

  const patch = async (id: number, body: Record<string, unknown>, ok?: string) => {
    try {
      await api(`/admin/reviews/${id}`, { method: 'PATCH', body });
      if (ok) toast.success(ok);
      await mutate();
      refresh(['/reviews', '/bootstrap']);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const reply = async (r: Review) => {
    const res = await confirmDialog({
      title: 'Sharhga javob',
      message: "Javobingiz ilovada sharh ostida ko'rinadi.",
      confirmText: 'Saqlash',
      input: { placeholder: 'Rahmat! Sizni yana kutamiz', initial: r.reply },
    });
    if (res.ok) patch(r.id, { reply: res.value }, 'Javob saqlandi');
  };

  return (
    <Page title="Sharhlar" subtitle={data ? `O'rtacha ${fmtRating(data.summary.avg)} · ${data.summary.count} ta ko'rinadigan` : undefined}>
      {isLoading && !data && <Skeleton className="h-32" />}
      {data && !items.length && <Empty icon={<MessageSquareQuote className="size-7" />} title="Hali sharhlar yo'q" text="Mijozlar xizmatdan so'ng baho qoldirishadi." />}
      <div className="space-y-2.5">
        {items.map((r) => (
          <div key={r.id} className={cx('card p-4', !r.visible && 'opacity-60')}>
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[15px] font-bold">{r.authorName}</span>
                  {!r.visible && <Badge>Yashirin</Badge>}
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <Stars value={r.rating} size={13} />
                  <span className="text-[12px] text-faint">{fmtDate(r.createdAt, false)}</span>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Switch checked={r.visible} onChange={(v) => patch(r.id, { visible: v }, v ? "Ko'rinadigan qilindi" : 'Yashirildi')} />
                <span className="text-[10.5px] text-faint">{r.visible ? "Ko'rinadi" : 'Yashirin'}</span>
              </div>
            </div>
            {r.text && <p className="mt-2.5 text-[14px] leading-relaxed text-text/90">{r.text}</p>}
            {r.services && <div className="mt-1.5 text-[12px] text-faint">{r.services}</div>}
            {r.reply ? (
              <button onClick={() => reply(r)} className="tap mt-3 block w-full rounded-xl bg-accent/8 px-3 py-2.5 text-left text-[13px] leading-relaxed">
                <b className="text-accent">Javobingiz:</b> {r.reply}
              </button>
            ) : (
              <button onClick={() => reply(r)} className="tap mt-3 text-[13px] font-semibold text-accent">
                Javob yozish
              </button>
            )}
          </div>
        ))}
      </div>
    </Page>
  );
}


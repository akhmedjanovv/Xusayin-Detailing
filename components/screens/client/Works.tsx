'use client';
import { motion } from 'motion/react';
import { CalendarPlus, Images, MessageSquareQuote, Star } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '@/components/ctx';
import { Page, useNav } from '@/components/nav';
import type { PortfolioView, ReviewsResp } from '@/components/shared';
import { Badge, Button, Empty, Skeleton, cx } from '@/components/ui/base';
import { Segmented, Stars } from '@/components/ui/form';
import { BeforeAfter } from '@/components/ui/media';
import { Sheet } from '@/components/ui/overlay';
import { useApi } from '@/lib/client/api';
import { haptic } from '@/lib/client/tg';
import { fmtDate } from '@/lib/shared/time';
import type { Review } from '@/lib/shared/types';
import { fmtRating } from '@/lib/shared/money';

export default function Works() {
  const [seg, setSeg] = useState<'works' | 'reviews'>('works');
  const app = useApp();
  return (
    <Page title="Bizning ishlar" subtitle={app.data.rating.count ? `★ ${fmtRating(app.data.rating.avg)} · ${app.data.rating.count} ta sharh` : undefined}>
      <Segmented
        value={seg}
        onChange={setSeg}
        options={[
          { value: 'works', label: 'Portfolio' },
          { value: 'reviews', label: 'Sharhlar' },
        ]}
      />
      <div className="mt-4">{seg === 'works' ? <PortfolioGrid /> : <ReviewsBlock />}</div>
    </Page>
  );
}

function PortfolioGrid() {
  const app = useApp();
  const nav = useNav();
  const { data, isLoading } = useApi<{ items: PortfolioView[] }>('/portfolio');
  const [cat, setCat] = useState('all');
  const [open, setOpen] = useState<PortfolioView | null>(null);
  const items = data?.items || [];
  const cats = app.settings.categories.filter((c) => items.some((p) => p.category === c.key));
  const list = cat === 'all' ? items : items.filter((p) => p.category === cat);

  if (isLoading && !data) {
    return (
      <div className="grid grid-cols-2 gap-2.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="aspect-[4/5] rounded-[22px]" />
        ))}
      </div>
    );
  }
  if (!items.length) {
    return (
      <Empty
        icon={<Images className="size-7" />}
        title="Tez orada"
        text="Bu yerda ishlarimizning «oldin/keyin» suratlari paydo bo'ladi."
        action={
          <Button icon={<CalendarPlus className="size-[18px]" />} onClick={() => nav.push('book', {})}>
            Yozilish
          </Button>
        }
      />
    );
  }
  return (
    <>
      {cats.length > 1 && (
        <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
          {[{ key: 'all', name: 'Barchasi' }, ...cats].map((c) => (
            <button
              key={c.key}
              onClick={() => {
                haptic.select();
                setCat(c.key);
              }}
              className={cx(
                'tap h-9 shrink-0 rounded-full px-3.5 text-[13.5px] font-semibold',
                cat === c.key ? 'bg-text text-bg' : 'bg-surface-2 text-muted hairline',
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        {list.map((p, i) => (
          <motion.button
            key={p.id}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: Math.min(i, 8) * 0.035 }}
            onClick={() => {
              haptic.light();
              setOpen(p);
            }}
            className={cx('tap relative overflow-hidden rounded-[22px] hairline', i % 5 === 0 ? 'col-span-2 aspect-[16/10]' : 'aspect-[4/5]')}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.afterUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/5 to-transparent" />
            {p.beforeUrl && (
              <span className="absolute left-2.5 top-2.5 rounded-full bg-black/55 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur">
                Oldin / Keyin
              </span>
            )}
            <div className="absolute inset-x-3 bottom-3 text-left text-[13.5px] font-semibold leading-snug text-white">{p.title}</div>
          </motion.button>
        ))}
      </div>
      <PortfolioSheet item={open} onClose={() => setOpen(null)} />
    </>
  );
}

export function PortfolioSheet({ item, onClose }: { item: PortfolioView | null; onClose: () => void }) {
  const app = useApp();
  const nav = useNav();
  const [last, setLast] = useState<PortfolioView | null>(item);
  if (item && item !== last) setLast(item);
  const p = item || last;
  const cat = app.settings.categories.find((c) => c.key === p?.category);
  return (
    <Sheet
      open={!!item}
      onClose={onClose}
      title={p?.title || 'Ish'}
      footer={
        <Button
          className="w-full"
          icon={<CalendarPlus className="size-[18px]" />}
          onClick={() => {
            onClose();
            const ids = app.services.filter((s) => s.category === p?.category).slice(0, 1).map((s) => s.id);
            nav.push('book', { serviceIds: ids });
          }}
        >
          Shunday natija istayman
        </Button>
      }
    >
      {p && (
        <div>
          <div className="aspect-[4/5] w-full">
            <BeforeAfter before={p.beforeUrl} after={p.afterUrl} />
          </div>
          <div className="mt-3 flex items-center gap-2">
            {cat && <Badge tone="accent">{cat.name}</Badge>}
            {p.beforeUrl && <span className="text-[12.5px] text-faint">Solishtirish uchun chiziqni suring</span>}
          </div>
        </div>
      )}
    </Sheet>
  );
}

function ReviewsBlock() {
  const { data, isLoading } = useApi<ReviewsResp>('/reviews');
  if (isLoading && !data) {
    return (
      <div className="space-y-2.5">
        <Skeleton className="h-36" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
    );
  }
  if (!data?.items.length) {
    return <Empty icon={<MessageSquareQuote className="size-7" />} title="Hali sharhlar yo'q" text="Xizmatdan so'ng birinchi bo'lib baho qoldiring!" />;
  }
  return (
    <div className="space-y-2.5">
      <RatingSummary data={data} />
      {data.items.map((r) => (
        <ReviewCard key={r.id} r={r} />
      ))}
    </div>
  );
}

function RatingSummary({ data }: { data: ReviewsResp }) {
  const max = Math.max(1, ...data.dist);
  return (
    <div className="card flex items-center gap-5 p-5">
      <div className="text-center">
        <div className="font-display text-[42px] font-semibold leading-none tabular accent-text">{fmtRating(data.summary.avg)}</div>
        <Stars value={data.summary.avg} size={14} className="mt-2 justify-center" />
        <div className="mt-1.5 text-[12px] text-muted">{data.summary.count} ta sharh</div>
      </div>
      <div className="flex-1 space-y-1.5">
        {[5, 4, 3, 2, 1].map((n) => (
          <div key={n} className="flex items-center gap-2">
            <span className="flex w-6 items-center gap-0.5 text-[12px] font-semibold text-muted">
              {n}
              <Star className="size-3 fill-current" />
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/6">
              <motion.div
                className="h-full rounded-full bg-accent"
                initial={{ width: 0 }}
                animate={{ width: `${(data.dist[n - 1] / max) * 100}%` }}
                transition={{ duration: 0.6, delay: (5 - n) * 0.05 }}
              />
            </div>
            <span className="w-6 text-right text-[12px] tabular text-faint">{data.dist[n - 1]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReviewCard({ r }: { r: Review }) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-3">
        <div className="grid size-10 place-items-center rounded-full bg-surface-3 text-[14px] font-bold text-accent">{(r.authorName || '?')[0]?.toUpperCase()}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14.5px] font-bold">{r.authorName}</div>
          <div className="text-[12px] text-faint">{fmtDate(r.createdAt, false)}</div>
        </div>
        <Stars value={r.rating} size={14} />
      </div>
      {r.text && <p className="mt-3 text-[14px] leading-relaxed text-text/90">{r.text}</p>}
      {r.services && <div className="mt-2 text-[12px] text-faint">{r.services}</div>}
      {r.reply && (
        <div className="mt-3 rounded-xl bg-accent/8 px-3 py-2.5 text-[13px] leading-relaxed">
          <b className="text-accent">Studiya javobi:</b> {r.reply}
        </div>
      )}
    </div>
  );
}

export function ReviewsScreen() {
  return (
    <Page title="Mijozlar fikri">
      <ReviewsBlock />
    </Page>
  );
}

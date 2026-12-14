'use client';
import { motion } from 'motion/react';
import {
  CalendarPlus, ChevronRight, Clock, CreditCard, MapPin, Navigation, Phone, Star,
} from 'lucide-react';
import { useState } from 'react';
import { useApp } from '@/components/ctx';
import { useNav } from '@/components/nav';
import {
  type PortfolioView, type ReviewsResp, StatusBadge, handleOf, hoursSummary, igLink, imgUrl, openState, priceOf, tgLink, useCountdown, useDayLen,
} from '@/components/shared';
import { Avatar, Button, Card, SectionTitle, cx } from '@/components/ui/base';
import { Stars } from '@/components/ui/form';
import { CategoryIcon, InstagramIcon, Monogram, TelegramIcon } from '@/components/ui/icons';
import { useApi } from '@/lib/client/api';
import { callPhone, openLink } from '@/lib/client/tg';
import { fmtMoney, fmtRating } from '@/lib/shared/money';
import { fmtPhone } from '@/lib/shared/phone';
import { fmtDateShort, fmtDuration, fmtWhen } from '@/lib/shared/time';
import type { Booking, Service } from '@/lib/shared/types';
import { PortfolioSheet } from './Works';

export default function Home() {
  const app = useApp();
  const nav = useNav();
  const s = app.settings;
  const st = s.studio;
  const open = openState(s);
  const ab = app.data.activeBooking;
  const { data: pf } = useApi<{ items: PortfolioView[] }>('/portfolio');
  const { data: rv } = useApi<ReviewsResp>('/reviews');
  const [viewer, setViewer] = useState<PortfolioView | null>(null);
  const popular = (app.services.filter((x) => x.popular).length ? app.services.filter((x) => x.popular) : app.services).slice(0, 8);
  const cats = s.categories.filter((c) => app.services.some((x) => x.category === c.key));
  const rating = app.data.rating;
  const words = st.name.trim().split(/\s+/);
  const first = words[0] || '';
  const rest = words.slice(1).join(' ');
  const hours = hoursSummary(s);

  const goCat = (key: string) => {
    app.setCategory(key);
    nav.setTab('services');
  };

  return (
    <div className="screen-scroll h-full">
      {/* ---------- Hero ---------- */}
      <section className="relative overflow-hidden px-5 pb-7 pt-4">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(90% 70% at 100% 0%, color-mix(in oklab, var(--accent) 22%, transparent), transparent 62%), radial-gradient(60% 50% at 0% 100%, color-mix(in oklab, var(--accent) 8%, transparent), transparent 70%)',
          }}
        />
        <svg className="pointer-events-none absolute -right-24 top-16 h-[260px] w-[520px] opacity-[0.22]" viewBox="0 0 520 260" fill="none">
          <defs>
            <linearGradient id="hero-line" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="var(--accent)" stopOpacity="0" />
              <stop offset="0.5" stopColor="var(--accent-2)" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M10 190 C 120 60, 300 40, 510 120" stroke="url(#hero-line)" strokeWidth="1.5" />
          <path d="M30 215 C 150 95, 320 80, 510 150" stroke="url(#hero-line)" strokeWidth="1" />
          <path d="M60 240 C 180 130, 340 120, 510 180" stroke="url(#hero-line)" strokeWidth="0.8" />
        </svg>
        <div className="grain pointer-events-none absolute inset-0 opacity-70" />

        <div className="relative flex items-center justify-between">
          <div className="flex min-w-0 items-center gap-2.5">
            <Monogram size={40} logoUrl={imgUrl(st.logoImageId)} />
            <div className="min-w-0">
              <div className="truncate text-[14px] font-bold">{st.name}</div>
              <div className="flex items-center gap-1.5 text-[12px] text-muted">
                <span className={cx('size-1.5 rounded-full', open.open ? 'bg-success pulse-dot text-success' : 'bg-danger')} />
                {open.text}
              </div>
            </div>
          </div>
          <button onClick={() => nav.push('profile')} className="tap rounded-full" aria-label="Profil">
            <Avatar name={`${app.data.me.firstName} ${app.data.me.lastName}`} url={app.data.me.photoUrl} size={40} />
          </button>
        </div>

        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1] }} className="relative mt-9">
          <div className="text-[11.5px] font-bold uppercase tracking-[0.32em] text-accent">Detailing studiya</div>
          <h1 className="mt-3 font-display text-[36px] font-semibold uppercase leading-[1.02] tracking-tight">
            {first}
            {rest && (
              <>
                <br />
                <span className="accent-text">{rest}</span>
              </>
            )}
          </h1>
          {st.tagline && <p className="mt-3.5 max-w-[310px] text-[15px] leading-relaxed text-muted">{st.tagline}</p>}

          {rating.count > 0 && (
            <button onClick={() => nav.push('reviews')} className="tap mt-4 inline-flex items-center gap-2 rounded-full bg-white/5 py-1.5 pl-2.5 pr-3 hairline">
              <Star className="size-4 fill-accent text-accent" />
              <span className="text-[14px] font-bold tabular">{fmtRating(rating.avg)}</span>
              <span className="text-[13px] text-muted">· {rating.count} ta sharh</span>
            </button>
          )}

          <div className="mt-6 flex gap-2.5">
            <Button size="lg" className="sheen flex-1" icon={<CalendarPlus className="size-5" />} onClick={() => nav.push('book', {})}>
              Onlayn yozilish
            </Button>
            {st.phone && (
              <button
                aria-label="Qo'ng'iroq qilish"
                onClick={() => callPhone(st.phone)}
                className="tap grid size-14 shrink-0 place-items-center rounded-2xl bg-surface-2 text-accent hairline"
              >
                <Phone className="size-5" />
              </button>
            )}
          </div>
        </motion.div>
      </section>

      <div className="space-y-8 px-4 pb-10">
        {ab && <ActiveBooking b={ab} />}

        {/* ---------- Kategoriyalar ---------- */}
        {cats.length > 1 && (
          <section>
            <SectionTitle action="Barchasi" onAction={() => goCat('all')}>
              Xizmat turlari
            </SectionTitle>
            <div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4">
              {cats.map((c, i) => (
                <motion.button
                  key={c.key}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.04 * i }}
                  onClick={() => goCat(c.key)}
                  className="tap flex w-[78px] shrink-0 flex-col items-center gap-2"
                >
                  <div className="grid size-[62px] place-items-center rounded-[22px] card text-accent">
                    <CategoryIcon name={c.icon} className="size-[26px]" />
                  </div>
                  <span className="text-center text-[12px] font-semibold leading-tight text-muted">{c.name}</span>
                </motion.button>
              ))}
            </div>
          </section>
        )}

        {/* ---------- Ommabop ---------- */}
        {popular.length > 0 && (
          <section>
            <SectionTitle action="Narxlar" onAction={() => goCat('all')}>
              Ommabop xizmatlar
            </SectionTitle>
            <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
              {popular.map((x) => (
                <ServiceTile key={x.id} s={x} onClick={() => nav.push('service', { id: x.id })} />
              ))}
            </div>
          </section>
        )}

        {/* ---------- Portfolio ---------- */}
        {!!pf?.items.length && (
          <section>
            <SectionTitle action="Barchasi" onAction={() => nav.setTab('works')}>
              Bizning ishlar
            </SectionTitle>
            <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4">
              {pf.items.slice(0, 8).map((p) => (
                <button key={p.id} onClick={() => setViewer(p)} className="tap relative aspect-[4/5] w-[44%] max-w-[200px] shrink-0 snap-start overflow-hidden rounded-[22px] hairline">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.afterUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                  {p.beforeUrl && (
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-black/55 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur">
                      Oldin / Keyin
                    </span>
                  )}
                  <div className="absolute inset-x-3 bottom-3 text-left text-[13px] font-semibold leading-snug text-white">{p.title}</div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ---------- Sharhlar ---------- */}
        {!!rv?.items.length && (
          <section>
            <SectionTitle action="Barchasi" onAction={() => nav.push('reviews')}>
              Mijozlar fikri
            </SectionTitle>
            <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4">
              {rv.items.slice(0, 6).map((r) => (
                <div key={r.id} className="card flex w-[82%] max-w-[320px] shrink-0 snap-start flex-col p-4">
                  <div className="flex items-center justify-between">
                    <Stars value={r.rating} size={14} />
                    <span className="text-[12px] text-faint">{fmtDateShort(r.createdAt)}</span>
                  </div>
                  <p className="mt-2.5 line-clamp-4 flex-1 text-[14px] leading-relaxed text-text/90">{r.text || 'Ajoyib xizmat!'}</p>
                  <div className="mt-3 text-[13px] font-semibold text-muted">— {r.authorName}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ---------- Biz haqimizda ---------- */}
        <section>
          <SectionTitle>Aloqa va manzil</SectionTitle>
          <div className="card overflow-hidden">
            {st.about && <p className="border-b border-line p-4 text-[14px] leading-relaxed text-muted">{st.about}</p>}
            {st.address && (
              <ContactRow
                icon={<MapPin className="size-[18px]" />}
                title={st.address}
                sub={st.landmark ? `Mo'ljal: ${st.landmark}` : undefined}
                action={st.mapUrl ? <Navigation className="size-4 text-accent" /> : undefined}
                onClick={st.mapUrl ? () => openLink(st.mapUrl) : undefined}
              />
            )}
            {[st.phone, st.phone2].filter(Boolean).map((p) => (
              <ContactRow key={p} icon={<Phone className="size-[18px]" />} title={fmtPhone(p)} sub="Qo'ng'iroq qilish" onClick={() => callPhone(p)} />
            ))}
            {st.telegram && (
              <ContactRow icon={<TelegramIcon className="size-[18px]" />} title={handleOf(st.telegram)} sub="Telegram" onClick={() => openLink(tgLink(st.telegram))} />
            )}
            {st.instagram && (
              <ContactRow icon={<InstagramIcon className="size-[18px]" />} title={handleOf(st.instagram)} sub="Instagram" onClick={() => openLink(igLink(st.instagram))} />
            )}
            <div className="flex gap-3 px-4 py-3.5">
              <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-3 text-accent">
                <Clock className="size-[18px]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold">Ish vaqti</div>
                <div className="mt-1 space-y-0.5">
                  {hours.map((h) => (
                    <div key={h.label} className="flex justify-between text-[13px]">
                      <span className="text-muted">{h.label}</span>
                      <span className="font-semibold tabular">{h.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="pt-2 text-center text-[12px] text-faint">
          © {new Date().getFullYear()} {st.name}
        </div>
      </div>

      <PortfolioSheet item={viewer} onClose={() => setViewer(null)} />
    </div>
  );
}

function ContactRow({ icon, title, sub, onClick, action }: { icon: React.ReactNode; title: string; sub?: string; onClick?: () => void; action?: React.ReactNode }) {
  const inner = (
    <>
      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-3 text-accent">{icon}</div>
      <div className="min-w-0 flex-1 text-left">
        <div className="text-[15px] font-semibold leading-snug">{title}</div>
        {sub && <div className="mt-0.5 text-[12.5px] text-muted">{sub}</div>}
      </div>
      {action || (onClick && <ChevronRight className="size-4 text-faint" />)}
    </>
  );
  return onClick ? (
    <button onClick={onClick} className="tap flex w-full items-center gap-3 border-b border-line px-4 py-3.5">
      {inner}
    </button>
  ) : (
    <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">{inner}</div>
  );
}

export function ServiceThumb({ s, size = 56, className }: { s: Service; size?: number; className?: string }) {
  const app = useApp();
  const cat = app.settings.categories.find((c) => c.key === s.category);
  const url = imgUrl(s.imageId);
  return (
    <div
      className={cx('relative grid shrink-0 place-items-center overflow-hidden rounded-[18px] bg-surface-3 text-accent', className)}
      style={{ width: size, height: size }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          <div
            className="absolute inset-0"
            style={{ background: 'radial-gradient(100% 100% at 0% 0%, color-mix(in oklab, var(--accent) 22%, transparent), transparent 70%)' }}
          />
          <CategoryIcon name={cat?.icon || 'sparkles'} className="relative" />
        </>
      )}
    </div>
  );
}

function ServiceTile({ s, onClick }: { s: Service; onClick: () => void }) {
  const app = useApp();
  const dayLen = useDayLen();
  const cls = app.settings.carClasses.find((c) => c.key === app.carClass);
  return (
    <Card onClick={onClick} className="flex w-[232px] shrink-0 snap-start flex-col p-4">
      <ServiceThumb s={s} size={46} className="[&_svg]:size-[22px]" />
      <div className="mt-3.5 line-clamp-1 text-[15.5px] font-bold">{s.name}</div>
      <div className="mt-1 line-clamp-2 min-h-[36px] text-[12.5px] leading-snug text-muted">{s.short}</div>
      <div className="mt-3.5 flex items-end justify-between gap-2 border-t border-line pt-3">
        <div className="flex items-center gap-1 text-[12px] text-faint">
          <Clock className="size-3.5" />
          {fmtDuration(s.durationMin, dayLen)}
        </div>
        <div className="text-right">
          <div className="text-[15px] font-bold tabular">{fmtMoney(priceOf(s, app.carClass))}</div>
          <div className="text-[10.5px] text-faint">{cls?.name}</div>
        </div>
      </div>
    </Card>
  );
}

function ActiveBooking({ b }: { b: Booking }) {
  const nav = useNav();
  const cd = useCountdown(b.status === 'awaiting_payment' ? b.holdExpiresAt : null);
  const pay = b.status === 'awaiting_payment';
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Card onClick={() => nav.push(pay ? 'pay' : 'booking', { id: b.id })} className={cx('relative overflow-hidden p-4', pay && 'ring-1 ring-warning/40')}>
        <div
          className="pointer-events-none absolute inset-0 opacity-80"
          style={{ background: 'radial-gradient(80% 120% at 100% 0%, color-mix(in oklab, var(--accent) 14%, transparent), transparent 60%)' }}
        />
        <div className="relative flex items-center justify-between">
          <div className="text-[12px] font-bold uppercase tracking-wider text-faint">Sizning yozuvingiz</div>
          <StatusBadge status={b.status} />
        </div>
        <div className="relative mt-2.5 font-display text-[21px] font-semibold tracking-tight">{fmtWhen(b.startAt)}</div>
        <div className="relative mt-1 line-clamp-1 text-[13.5px] text-muted">
          {b.carModel} · {b.items.map((i) => i.name).join(', ')}
        </div>
        {pay ? (
          <div className="relative mt-3.5 flex items-center justify-between gap-3 rounded-2xl bg-warning/10 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-warning">
              <CreditCard className="size-4" />
              {cd.expired ? 'Band qilish muddati tugadi' : `Zakalatni to'lang · ${cd.text}`}
            </div>
            <ChevronRight className="size-4 text-warning" />
          </div>
        ) : (
          <div className="relative mt-3 flex items-center gap-1 text-[13px] font-semibold text-accent">
            Batafsil <ChevronRight className="size-4" />
          </div>
        )}
      </Card>
    </motion.div>
  );
}

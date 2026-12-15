'use client';
import { motion } from 'motion/react';
import { Check, Clock, Info, Sparkles } from 'lucide-react';
import { useApp } from '@/components/ctx';
import { Page, useMainButton, useNav } from '@/components/nav';
import { imgUrl, priceOf, useDayLen } from '@/components/shared';
import { Badge, Card, Empty, cx } from '@/components/ui/base';
import { Segmented } from '@/components/ui/form';
import { CategoryIcon } from '@/components/ui/icons';
import { CarPhoto } from '@/components/ui/car';
import { haptic } from '@/lib/client/tg';
import { fmtMoney } from '@/lib/shared/money';
import { fmtDuration } from '@/lib/shared/time';
import type { CarClassKey } from '@/lib/shared/types';
import { ServiceThumb } from './Home';

export function ClassTabs() {
  const app = useApp();
  return (
    <Segmented<CarClassKey>
      size="sm"
      value={app.carClass}
      onChange={app.setCarClass}
      options={app.settings.carClasses.map((c) => ({ value: c.key, label: c.name.replace(' / ', '/') }))}
    />
  );
}

export default function Services() {
  const app = useApp();
  const nav = useNav();
  const dayLen = useDayLen();
  const cats = app.settings.categories.filter((c) => app.services.some((s) => s.category === c.key));
  const cat = cats.some((c) => c.key === app.category) ? app.category : 'all';
  const groups = (cat === 'all' ? cats : cats.filter((c) => c.key === cat)).map((c) => ({
    cat: c,
    items: app.services.filter((s) => s.category === c.key),
  }));
  const orphan = app.services.filter((s) => !cats.some((c) => c.key === s.category));
  if (cat === 'all' && orphan.length) groups.push({ cat: { key: 'other', name: 'Boshqa', icon: 'sparkles' }, items: orphan });

  return (
    <Page title="Xizmatlar" subtitle="Narx mashinangiz turiga qarab hisoblanadi">
      <div className="sticky top-12 z-20 -mx-4 mb-2 bg-bg/92 px-4 pb-3 pt-1 backdrop-blur-xl">
        <ClassTabs />
        {cats.length > 1 && (
          <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
            <CatChip active={cat === 'all'} onClick={() => app.setCategory('all')}>
              Barchasi
            </CatChip>
            {cats.map((c) => (
              <CatChip key={c.key} active={cat === c.key} onClick={() => app.setCategory(c.key)} icon={<CategoryIcon name={c.icon} className="size-4" />}>
                {c.name}
              </CatChip>
            ))}
          </div>
        )}
      </div>

      {!app.services.length && <Empty icon={<Sparkles className="size-7" />} title="Xizmatlar hali qo'shilmagan" text="Tez orada bu yerda narxlar paydo bo'ladi." />}

      <div className="space-y-7">
        {groups.map((g) => (
          <section key={g.cat.key}>
            {cat === 'all' && (
              <div className="mb-3 flex items-center gap-2 px-1">
                <CategoryIcon name={g.cat.icon} className="size-[18px] text-accent" />
                <h2 className="text-[16px] font-bold tracking-tight">{g.cat.name}</h2>
                <span className="text-[13px] text-faint">{g.items.length}</span>
              </div>
            )}
            <div className="space-y-2.5">
              {g.items.map((s, i) => (
                <motion.div key={s.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 6) * 0.03 }}>
                  <Card onClick={() => nav.push('service', { id: s.id })} className="flex gap-3.5 p-3.5">
                    <ServiceThumb s={s} size={60} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-[15px] font-bold leading-snug">{s.name}</div>
                        {s.popular && (
                          <Badge tone="accent" className="shrink-0">
                            Top
                          </Badge>
                        )}
                      </div>
                      {s.short && <div className="mt-1 line-clamp-2 text-[13px] leading-snug text-muted">{s.short}</div>}
                      <div className="mt-2.5 flex items-center justify-between">
                        <span className="flex items-center gap-1 text-[12.5px] text-faint">
                          <Clock className="size-3.5" />
                          {fmtDuration(s.durationMin, dayLen)}
                        </span>
                        <span className="text-[15.5px] font-bold tabular">{fmtMoney(priceOf(s, app.carClass))}</span>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              ))}
            </div>
          </section>
        ))}
      </div>
      {app.services.length > 0 && (
        <div className="mt-6 flex gap-2.5 px-1 text-[12.5px] leading-relaxed text-faint">
          <Info className="mt-0.5 size-4 shrink-0" />
          Yakuniy narx mashina holatini ko&apos;rgandan so&apos;ng aniqlashtirilishi mumkin.
        </div>
      )}
    </Page>
  );
}

function CatChip({ active, onClick, children, icon }: { active: boolean; onClick: () => void; children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <button
      onClick={() => {
        haptic.select();
        onClick();
      }}
      className={cx(
        'tap inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-semibold transition-colors',
        active ? 'bg-text text-bg' : 'bg-surface-2 text-muted hairline',
      )}
    >
      {icon}
      {children}
    </button>
  );
}

export function ServiceScreen({ params }: { params: { id: number } }) {
  const app = useApp();
  const nav = useNav();
  const dayLen = useDayLen();
  const s = app.services.find((x) => x.id === params.id);
  const price = s ? priceOf(s, app.carClass) : 0;
  useMainButton(s ? { text: `Yozilish · ${fmtMoney(price)}`, onClick: () => nav.push('book', { serviceIds: [s.id] }) } : null);
  if (!s) return <Page title="Xizmat"><Empty icon={<Sparkles className="size-7" />} title="Xizmat topilmadi" /></Page>;
  const cat = app.settings.categories.find((c) => c.key === s.category);
  const url = imgUrl(s.imageId);
  return (
    <Page
      title={s.name}
      large={false}
      hero={
        <div className="relative -mt-12 h-[250px] overflow-hidden">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div className="absolute inset-0 grid place-items-center bg-surface">
              <div
                className="absolute inset-0"
                style={{ background: 'radial-gradient(70% 90% at 70% 10%, color-mix(in oklab, var(--accent) 26%, transparent), transparent 70%)' }}
              />
              <div className="grain absolute inset-0" />
              <CategoryIcon name={cat?.icon || 'sparkles'} className="relative size-20 text-accent/90" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/10 to-transparent" />
        </div>
      }
    >
      <div className="relative -mt-10">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {cat && <Badge tone="accent">{cat.name}</Badge>}
          {s.popular && <Badge tone="gray">Ommabop</Badge>}
        </div>
        <h1 className="text-[27px] font-extrabold leading-tight tracking-tight">{s.name}</h1>
        {s.short && <p className="mt-2 text-[15px] leading-relaxed text-muted">{s.short}</p>}
        <div className="mt-4 flex gap-2.5">
          <div className="card flex-1 px-4 py-3">
            <div className="text-[12px] text-faint">Davomiyligi</div>
            <div className="mt-0.5 text-[16px] font-bold">{fmtDuration(s.durationMin, dayLen)}</div>
          </div>
          <div className="card flex-1 px-4 py-3">
            <div className="text-[12px] text-faint">Narxi</div>
            <div className="mt-0.5 text-[16px] font-bold tabular accent-text">{fmtMoney(price)}</div>
          </div>
        </div>

        <h2 className="mb-3 mt-7 px-1 text-[16px] font-bold">Mashina turiga qarab narx</h2>
        <div className="card divide-y divide-line overflow-hidden">
          {app.settings.carClasses.map((c) => {
            const on = c.key === app.carClass;
            return (
              <button
                key={c.key}
                onClick={() => {
                  haptic.select();
                  app.setCarClass(c.key);
                }}
                className={cx('tap flex w-full items-center gap-3 px-4 py-3 text-left transition-colors', on && 'bg-accent/8')}
              >
                <CarPhoto carClass={c.key} className={cx('h-7 w-14 transition-opacity', !on && 'opacity-70')} />
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold">{c.name}</div>
                  <div className="truncate text-[12px] text-faint">{c.hint}</div>
                </div>
                <div className={cx('text-[15px] font-bold tabular', on ? 'text-accent' : '')}>{fmtMoney(priceOf(s, c.key))}</div>
                <div className={cx('grid size-5 shrink-0 place-items-center rounded-full', on ? 'accent-bg' : 'ring-1 ring-line-2')}>
                  {on && <Check className="size-3" strokeWidth={3} />}
                </div>
              </button>
            );
          })}
        </div>

        {s.description && (
          <>
            <h2 className="mb-2 mt-7 px-1 text-[16px] font-bold">Xizmat haqida</h2>
            <div className="card whitespace-pre-line p-4 text-[14.5px] leading-relaxed text-text/85">{s.description}</div>
          </>
        )}
      </div>
    </Page>
  );
}

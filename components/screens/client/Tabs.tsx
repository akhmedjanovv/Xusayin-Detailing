'use client';
import dynamic from 'next/dynamic';
import { motion } from 'motion/react';
import { CalendarCheck2, House, Images, LayoutDashboard, Sparkles, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '@/components/ctx';
import { useNav } from '@/components/nav';
import { Skeleton, cx } from '@/components/ui/base';
import { useApi } from '@/lib/client/api';
import { haptic } from '@/lib/client/tg';
import Home from './Home';
import Services from './Services';
import Works from './Works';
import MyBookings from './Bookings';

function TabLoading() {
  return (
    <div className="space-y-3 p-4 pt-6">
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-28" />
      <Skeleton className="h-28" />
      <Skeleton className="h-28" />
    </div>
  );
}

const AdminHome = dynamic(() => import('../admin/Dashboard'), { ssr: false, loading: () => <TabLoading /> });

interface TabDef {
  key: string;
  label: string;
  icon: LucideIcon;
  el: () => ReactNode;
  badge?: number | boolean;
}

export default function Tabs() {
  const app = useApp();
  const nav = useNav();
  const { data: dash } = useApi<{ payments: number; pending: number; refunds: number }>(app.isStaff ? '/admin/dashboard' : null, {
    refreshInterval: 30_000,
  });
  const ab = app.data.activeBooking;
  const tabs: TabDef[] = [
    { key: 'home', label: 'Asosiy', icon: House, el: () => <Home /> },
    { key: 'services', label: 'Xizmatlar', icon: Sparkles, el: () => <Services /> },
    { key: 'works', label: 'Ishlar', icon: Images, el: () => <Works /> },
    {
      key: 'bookings',
      label: 'Yozuvlarim',
      icon: CalendarCheck2,
      el: () => <MyBookings />,
      badge: ab?.status === 'awaiting_payment',
    },
  ];
  if (app.isStaff) {
    const n = app.isAdmin ? (dash?.payments || 0) + (dash?.pending || 0) + (dash?.refunds || 0) : 0;
    tabs.push({ key: 'admin', label: 'Boshqaruv', icon: LayoutDashboard, el: () => <AdminHome />, badge: n });
  }
  const active = tabs.some((t) => t.key === nav.tab) ? nav.tab : 'home';
  const [mounted, setMounted] = useState<string[]>([active]);
  const wrap = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    setMounted((m) => (m.includes(active) ? m : [...m, active]));
  }, [active]);

  const select = (k: string) => {
    if (k === active) {
      wrap.current[k]?.querySelector('.screen-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    haptic.select();
    nav.setTab(k);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="relative min-h-0 flex-1">
        {tabs.map((t) =>
          mounted.includes(t.key) || t.key === active ? (
            <div
              key={t.key}
              ref={(el) => {
                wrap.current[t.key] = el;
              }}
              className={cx('absolute inset-0', t.key !== active && 'invisible pointer-events-none')}
              aria-hidden={t.key !== active}
            >
              {t.el()}
            </div>
          ) : null,
        )}
      </div>
      <nav className="glass relative z-30 shrink-0 border-t border-line pb-safe" style={{ paddingBottom: 'max(calc(var(--safe-bottom) + 4px), 8px)' }}>
        <div className="mx-auto flex max-w-[520px] px-1.5 pt-1.5">
          {tabs.map((t) => {
            const on = t.key === active;
            const I = t.icon;
            return (
              <button key={t.key} onClick={() => select(t.key)} className="tap relative flex flex-1 flex-col items-center gap-1 pb-0.5 pt-1.5">
                {on && (
                  <motion.span
                    layoutId="tab-pill"
                    className="absolute top-0.5 h-8 w-14 rounded-full bg-accent/12"
                    transition={{ type: 'spring', damping: 30, stiffness: 420 }}
                  />
                )}
                <span className="relative">
                  <I className={cx('relative size-[22px] transition-colors', on ? 'text-accent' : 'text-faint')} strokeWidth={on ? 2.2 : 1.8} />
                  {typeof t.badge === 'number' && t.badge > 0 ? (
                    <span className="absolute -right-2.5 -top-1 grid min-w-[17px] place-items-center rounded-full bg-danger px-1 text-[10px] font-bold leading-[17px] text-white ring-2 ring-bg">
                      {t.badge > 9 ? '9+' : t.badge}
                    </span>
                  ) : t.badge === true ? (
                    <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-danger ring-2 ring-bg" />
                  ) : null}
                </span>
                <span className={cx('relative text-[10.5px] font-semibold transition-colors', on ? 'text-text' : 'text-faint')}>{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

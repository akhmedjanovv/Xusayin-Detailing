'use client';
import { motion } from 'motion/react';
import { RefreshCw, Send, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, api, authHeader, useApi } from '@/lib/client/api';
import { initTelegram, openLink, startParam } from '@/lib/client/tg';
import { ACCENTS } from '@/lib/shared/defaults';
import type { AccentKey, Bootstrap, CarClassKey } from '@/lib/shared/types';
import { AppContext, type AppCtx } from './ctx';
import { Navigator } from './nav';
import { SCREENS } from './screens';
import { Button } from './ui/base';
import { Monogram } from './ui/icons';
import { ConfirmHost, ToastHost } from './ui/overlay';

const BG = '#08080a';

function applyAccent(key: AccentKey | string | undefined) {
  const a = ACCENTS[(key as AccentKey) || 'gold'] || ACCENTS.gold;
  const r = document.documentElement.style;
  r.setProperty('--accent', a.accent);
  r.setProperty('--accent-2', a.accent2);
  r.setProperty('--accent-ink', a.ink);
  r.setProperty('--chart-1', a.chart);
  return { accent: a.accent, ink: a.ink };
}

type Mode = 'boot' | 'app' | 'outside';

export default function App() {
  const [mode, setMode] = useState<Mode>('boot');
  useEffect(() => {
    initTelegram(BG);
    setMode(authHeader() ? 'app' : 'outside');
  }, []);
  if (mode === 'boot') return <Splash />;
  if (mode === 'outside') return <Outside />;
  return <Main />;
}

function Main() {
  const { data, error, mutate, isLoading } = useApi<Bootstrap>('/bootstrap', { revalidateOnFocus: true, focusThrottleInterval: 15_000 });
  const [carClass, setCarClassState] = useState<CarClassKey>('sedan');
  const [category, setCategory] = useState('all');
  const [colors, setColors] = useState({ accent: ACCENTS.gold.accent, ink: ACCENTS.gold.ink });

  useEffect(() => {
    if (!data) return;
    setColors(applyAccent(data.settings.theme.accent));
  }, [data?.settings.theme.accent, data]);

  useEffect(() => {
    if (!data) return;
    const saved = localStorage.getItem('xd_class') as CarClassKey | null;
    const valid = data.settings.carClasses.map((c) => c.key);
    if (saved && valid.includes(saved)) setCarClassState(saved);
    else if (data.cars[0]) setCarClassState(data.cars[0].carClass);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!data]);

  const setCarClass = useCallback((c: CarClassKey) => {
    setCarClassState(c);
    try {
      localStorage.setItem('xd_class', c);
    } catch {}
  }, []);

  const ctx = useMemo<AppCtx | null>(() => {
    if (!data) return null;
    const role = data.me.role;
    return {
      data,
      settings: data.settings,
      services: data.services,
      role,
      isStaff: role !== 'client',
      isAdmin: role === 'admin' || role === 'owner',
      isOwner: role === 'owner',
      carClass,
      setCarClass,
      category,
      setCategory,
      reload: () => mutate(),
      colors,
    };
  }, [data, carClass, setCarClass, category, mutate, colors]);

  const initial = useMemo(() => (data ? deepLink(data) : null), [!!data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error && !data) return <ErrorScreen error={error} retry={() => mutate()} />;
  if (!ctx || !initial || isLoading) return <Splash />;

  return (
    <AppContext.Provider value={ctx}>
      <div className="fixed inset-x-0 top-0 mx-auto max-w-[560px] overflow-hidden min-[561px]:border-x min-[561px]:border-line" style={{ height: 'var(--app-height)' }}>
        <Navigator screens={SCREENS} initialStack={initial.stack} initialTab={initial.tab} colors={colors} />
      </div>
      <ToastHost />
      <ConfirmHost />
    </AppContext.Provider>
  );
}

/** Botdagi tugmalar orqali ochilganda kerakli ekranga o'tish */
function deepLink(data: Bootstrap): { tab: string; stack: { name: string; params?: Record<string, unknown> }[] } {
  const qs = new URLSearchParams(window.location.search);
  let open = qs.get('open') || '';
  let id = Number(qs.get('id')) || 0;
  const sp = startParam();
  if (!open && sp) {
    const m = /^([a-z-]+?)(?:[_-](\d+))?$/.exec(sp);
    if (m) {
      open = m[1];
      id = Number(m[2]) || 0;
    }
  }
  const staff = data.me.role !== 'client';
  const root = { name: 'tabs' };
  switch (open) {
    case 'admin':
      return { tab: staff ? 'admin' : 'home', stack: [root] };
    case 'admin-booking':
      return staff && id ? { tab: 'admin', stack: [root, { name: 'a-booking', params: { id } }] } : { tab: 'home', stack: [root] };
    case 'booking':
      return id ? { tab: 'bookings', stack: [root, { name: 'booking', params: { id } }] } : { tab: 'bookings', stack: [root] };
    case 'pay':
      return id ? { tab: 'bookings', stack: [root, { name: 'pay', params: { id } }] } : { tab: 'bookings', stack: [root] };
    case 'review':
      return id
        ? { tab: 'bookings', stack: [root, { name: 'booking', params: { id } }, { name: 'review', params: { id } }] }
        : { tab: 'bookings', stack: [root] };
    case 'bookings':
      return { tab: 'bookings', stack: [root] };
    case 'book':
      return { tab: 'home', stack: [root, { name: 'book', params: {} }] };
    default:
      return { tab: 'home', stack: [root] };
  }
}

function Splash() {
  return (
    <div className="fixed inset-0 grid place-items-center bg-bg" style={{ height: 'var(--app-height)' }}>
      <div
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{ background: 'radial-gradient(60% 40% at 50% 38%, color-mix(in oklab, var(--accent) 16%, transparent), transparent 70%)' }}
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative flex flex-col items-center"
      >
        <div className="sheen rounded-[30%]">
          <Monogram size={76} />
        </div>
        <div className="mt-5 font-display text-[15px] font-semibold uppercase tracking-[0.28em] text-text/90">Xusayin</div>
        <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.42em] text-muted">Detailing</div>
        <div className="mt-8 h-[3px] w-24 overflow-hidden rounded-full bg-white/8">
          <motion.div
            className="h-full w-1/2 rounded-full bg-accent"
            animate={{ x: ['-100%', '200%'] }}
            transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
          />
        </div>
      </motion.div>
    </div>
  );
}

function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  const e = error instanceof ApiError ? error : null;
  let title = "Ulanib bo'lmadi";
  let text = e?.message || "Qayta urinib ko'ring.";
  if (e?.status === 401) {
    title = 'Kirish muddati tugadi';
    text = "Ilovani yoping va bot orqali qayta oching.";
  } else if (e?.code === 'db_not_configured') {
    title = 'Ilova sozlanmoqda';
    text = "Ma'lumotlar bazasi hali ulanmagan. Birozdan so'ng qayta urinib ko'ring.";
  } else if (e?.code === 'network') {
    title = "Internet aloqasi yo'q";
  }
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-bg px-8 text-center" style={{ height: 'var(--app-height)' }}>
      <div className="mb-5 grid size-16 place-items-center rounded-3xl bg-surface-2 text-accent hairline">
        <WifiOff className="size-7" />
      </div>
      <div className="text-[19px] font-bold">{title}</div>
      <p className="mt-2 max-w-[300px] text-[14.5px] leading-relaxed text-muted">{text}</p>
      <Button className="mt-6" icon={<RefreshCw className="size-4" />} onClick={retry}>
        Qayta urinish
      </Button>
    </div>
  );
}

/** Ilova brauzerda (Telegram'dan tashqarida) ochilganda */
function Outside() {
  const [info, setInfo] = useState<{ name: string; tagline: string; accent: string; botUsername: string } | null>(null);
  useEffect(() => {
    api<{ name: string; tagline: string; accent: string; botUsername: string }>('/public/info')
      .then((d) => {
        applyAccent(d.accent);
        setInfo(d);
      })
      .catch(() => setInfo({ name: 'Xusayin Detailing', tagline: '', accent: 'gold', botUsername: '' }));
  }, []);
  const bot = info?.botUsername;
  return (
    <div className="fixed inset-0 overflow-hidden bg-bg">
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(70% 45% at 50% 30%, color-mix(in oklab, var(--accent) 18%, transparent), transparent 70%)' }}
      />
      <div className="grain pointer-events-none absolute inset-0" />
      <div className="relative mx-auto flex h-full max-w-[420px] flex-col items-center justify-center px-8 text-center">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center">
          <div className="sheen rounded-[30%]">
            <Monogram size={88} />
          </div>
          <h1 className="mt-7 font-display text-[26px] font-semibold leading-tight tracking-tight">{info?.name || 'Xusayin Detailing'}</h1>
          {info?.tagline && <p className="mt-2 text-[15px] text-muted">{info.tagline}</p>}
          <p className="mt-6 text-[14.5px] leading-relaxed text-muted">
            Onlayn yozilish Telegram ilovasi orqali ishlaydi. Quyidagi tugmani bosing — bot ochiladi, keyin «Yozilish» tugmasini bosing.
          </p>
          {bot ? (
            <Button size="lg" className="sheen mt-7 w-full" icon={<Send className="size-5" />} onClick={() => openLink(`https://t.me/${bot}`)}>
              Telegram&apos;da ochish
            </Button>
          ) : (
            <div className="mt-7 text-[13px] text-faint">Bot hali ulanmagan</div>
          )}
        </motion.div>
      </div>
    </div>
  );
}

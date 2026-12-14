'use client';
import { AnimatePresence, motion } from 'motion/react';
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode,
} from 'react';
import { applyBackButton, applyMainButton, hasNativeMainButton, haptic, type MainButtonState } from '@/lib/client/tg';
import { overlayStore, useOverlayCount } from './ui/overlay';
import { cx } from './ui/base';
import { LoaderCircle } from 'lucide-react';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Screen = ComponentType<{ params: any }>;

interface Entry {
  key: string;
  name: string;
  params: any;
}

interface NavApi {
  push: (name: string, params?: any) => void;
  pop: (n?: number) => void;
  replace: (name: string, params?: any) => void;
  popToRoot: () => void;
  /** Ildiz ekrandan keyin yangi ekranlar to'plami (masalan, yozilgandan so'ng) */
  reset: (tab: string, entries: { name: string; params?: any }[]) => void;
  tab: string;
  setTab: (t: string) => void;
  depth: number;
}

const NavCtx = createContext<NavApi | null>(null);
const ScreenCtx = createContext<{ key: string; isTop: boolean }>({ key: 'root', isTop: true });
const RegCtx = createContext<{
  setMB: (key: string, st: MainButtonState | null) => void;
  setBack: (key: string, fn: (() => boolean) | null) => void;
  hasMB: (key: string) => boolean;
} | null>(null);

export function useNav(): NavApi {
  const v = useContext(NavCtx);
  if (!v) throw new Error("Navigator yo'q");
  return v;
}

export function useScreen() {
  return useContext(ScreenCtx);
}

/** Pastdagi asosiy tugma (Telegram MainButton yoki brauzerda zaxira tugma) */
export function useMainButton(st: MainButtonState | null) {
  const { key } = useScreen();
  const reg = useContext(RegCtx);
  const ref = useRef(st);
  ref.current = st;
  const visible = st ? st.visible !== false : false;
  useEffect(() => {
    if (!reg) return;
    reg.setMB(
      key,
      st
        ? {
            text: st.text,
            disabled: st.disabled,
            loading: st.loading,
            visible: st.visible,
            tone: st.tone,
            onClick: () => ref.current?.onClick(),
          }
        : null,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reg, key, st?.text, st?.disabled, st?.loading, visible, st?.tone, !!st]);
  useEffect(() => () => reg?.setMB(key, null), [reg, key]);
}

/** «Orqaga» bosilganda ekran o'zi hal qilsin (masalan, ustanovka bosqichlari) */
export function useBackHandler(fn: () => boolean) {
  const { key } = useScreen();
  const reg = useContext(RegCtx);
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    reg?.setBack(key, () => ref.current());
    return () => reg?.setBack(key, null);
  }, [reg, key]);
}

export function useHasMainButton() {
  const { key } = useScreen();
  const reg = useContext(RegCtx);
  return reg?.hasMB(key) ?? false;
}

let keySeq = 0;

export function Navigator({
  screens,
  initialStack,
  initialTab,
  colors,
}: {
  screens: Record<string, Screen>;
  initialStack: { name: string; params?: any }[];
  initialTab: string;
  colors: { accent: string; ink: string };
}) {
  const [stack, setStack] = useState<Entry[]>(() =>
    initialStack.map((e) => ({ key: `${e.name}-${++keySeq}`, name: e.name, params: e.params || {} })),
  );
  const [tab, setTabState] = useState(initialTab);
  const [mb, setMbState] = useState<Record<string, MainButtonState | null>>({});
  const backs = useRef(new Map<string, () => boolean>());
  const overlayCount = useOverlayCount();
  const top = stack[stack.length - 1];
  const topKey = useRef(top.key);
  topKey.current = top.key;
  const native = useMemo(() => hasNativeMainButton(), []);

  const push = useCallback((name: string, params: any = {}) => {
    haptic.light();
    setStack((s) => [...s, { key: `${name}-${++keySeq}`, name, params }]);
  }, []);
  const pop = useCallback((n = 1) => setStack((s) => (s.length > 1 ? s.slice(0, Math.max(1, s.length - n)) : s)), []);
  const replace = useCallback(
    (name: string, params: any = {}) => setStack((s) => [...s.slice(0, -1), { key: `${name}-${++keySeq}`, name, params }]),
    [],
  );
  const popToRoot = useCallback(() => setStack((s) => s.slice(0, 1)), []);
  const reset = useCallback((t: string, entries: { name: string; params?: any }[]) => {
    setTabState(t);
    setStack((s) => [s[0], ...entries.map((e) => ({ key: `${e.name}-${++keySeq}`, name: e.name, params: e.params || {} }))]);
  }, []);
  const setTab = useCallback((t: string) => {
    setTabState(t);
    setStack((s) => s.slice(0, 1));
  }, []);

  const goBack = useCallback(() => {
    if (overlayStore.closeTop()) return;
    const h = backs.current.get(topKey.current);
    if (h && h()) return;
    setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  }, []);

  const reg = useMemo(
    () => ({
      setMB: (key: string, st: MainButtonState | null) =>
        setMbState((m) => {
          if (!st && !(key in m)) return m;
          const next = { ...m };
          if (st) next[key] = st;
          else delete next[key];
          return next;
        }),
      setBack: (key: string, fn: (() => boolean) | null) => {
        if (fn) backs.current.set(key, fn);
        else backs.current.delete(key);
      },
      hasMB: (key: string) => !!mbRef.current[key] && mbRef.current[key]?.visible !== false,
    }),
    [],
  );
  const mbRef = useRef(mb);
  mbRef.current = mb;

  useEffect(() => {
    applyBackButton(stack.length > 1 || overlayCount > 0, goBack);
  }, [stack.length, overlayCount, goBack]);

  const topMb = overlayCount > 0 ? null : (mb[top.key] ?? null);
  useEffect(() => {
    applyMainButton(topMb, colors);
  }, [topMb, colors]);

  // Brauzer «orqaga» tugmasi (Android tizim tugmasi ham)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') goBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goBack]);

  const api = useMemo<NavApi>(
    () => ({ push, pop, replace, popToRoot, reset, tab, setTab, depth: stack.length }),
    [push, pop, replace, popToRoot, reset, tab, setTab, stack.length],
  );

  return (
    <NavCtx.Provider value={api}>
      <RegCtx.Provider value={reg}>
        <div className="relative h-full w-full overflow-hidden bg-bg">
          <AnimatePresence initial={false}>
            {stack.map((e, i) => {
              const isTop = i === stack.length - 1;
              const C = screens[e.name];
              if (!C) return null;
              return (
                <motion.div
                  key={e.key}
                  className="absolute inset-0 bg-bg"
                  style={{ zIndex: i + 1, boxShadow: i > 0 ? '-24px 0 48px rgba(0,0,0,0.5)' : undefined }}
                  initial={i === 0 ? false : { x: '100%' }}
                  animate={{ x: isTop ? '0%' : '-26%' }}
                  exit={{ x: '100%', transition: { type: 'spring', damping: 40, stiffness: 420 } }}
                  transition={{ type: 'spring', damping: 38, stiffness: 360, mass: 0.85 }}
                  aria-hidden={!isTop}
                >
                  <ScreenCtx.Provider value={{ key: e.key, isTop }}>
                    <C params={e.params} />
                  </ScreenCtx.Provider>
                  <motion.div
                    className="pointer-events-none absolute inset-0 bg-black"
                    initial={false}
                    animate={{ opacity: isTop ? 0 : 0.45 }}
                    transition={{ duration: 0.3 }}
                  />
                </motion.div>
              );
            })}
          </AnimatePresence>
          {!native && topMb && topMb.visible !== false && <FallbackMainButton st={topMb} />}
        </div>
      </RegCtx.Provider>
    </NavCtx.Provider>
  );
}

function FallbackMainButton({ st }: { st: MainButtonState }) {
  const bg =
    st.tone === 'danger' ? 'bg-danger text-white' : st.tone === 'neutral' ? 'bg-surface-3 text-text hairline' : 'accent-bg sheen';
  return (
    <div className="glass absolute inset-x-0 bottom-0 z-40 border-t border-line px-4 pt-3 pb-safe">
      <button
        disabled={st.disabled || st.loading}
        onClick={() => {
          haptic.light();
          st.onClick();
        }}
        className={cx('tap flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-bold disabled:opacity-40', bg)}
      >
        {st.loading && <LoaderCircle className="size-5 spin" />}
        {st.text}
      </button>
    </div>
  );
}

/** Ekran qobig'i: sarlavha + aylantiriladigan kontent */
export function Page({
  title,
  subtitle,
  right,
  children,
  className,
  bare,
  hero,
  large = true,
  scrollKey,
}: {
  large?: boolean;
  scrollKey?: string | number;
  title?: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  bare?: boolean;
  hero?: ReactNode;
}) {
  const [scrolled, setScrolled] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollKey !== undefined) scrollRef.current?.scrollTo({ top: 0 });
  }, [scrollKey]);
  const hasMB = useHasMainButton();
  const native = useMemo(() => hasNativeMainButton(), []);
  return (
    <div
      ref={scrollRef}
      className="screen-scroll relative h-full"
      onScroll={(e) => {
        const s = (e.currentTarget as HTMLDivElement).scrollTop > 36;
        if (s !== scrolled) setScrolled(s);
      }}
    >
      {title && (
        <div
          className={cx(
            'sticky top-0 z-30 flex h-12 items-center justify-center px-14 transition-all duration-300',
            scrolled ? 'glass border-b border-line opacity-100' : 'pointer-events-none opacity-0',
          )}
        >
          <div className="truncate text-[15px] font-bold">{title}</div>
        </div>
      )}
      {hero}
      <div className={cx(!bare && 'px-4', title && !hero && '-mt-12', className)} style={{ paddingBottom: hasMB && !native ? 110 : 32 }}>
        {title && large && (
          <div className="flex items-end justify-between gap-3 px-1 pt-4 pb-4">
            <div className="min-w-0">
              <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{title}</h1>
              {subtitle && <div className="mt-1 text-[14px] text-muted">{subtitle}</div>}
            </div>
            {right}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

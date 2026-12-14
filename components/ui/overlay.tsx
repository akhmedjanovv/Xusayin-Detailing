'use client';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { haptic } from '@/lib/client/tg';
import { Button, cx } from './base';
import { Textarea } from './form';

// ---------- Ochiq oynalar ro'yxati (Telegram «Orqaga» tugmasi uchun) ----------
type Closer = { id: number; close: () => void };
let overlays: Closer[] = [];
let overlayId = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const overlayStore = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  get: () => overlays.length,
  closeTop(): boolean {
    const top = overlays[overlays.length - 1];
    if (!top) return false;
    top.close();
    return true;
  },
};

function useOverlayRegistration(open: boolean, onClose: () => void) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!open) return;
    const id = ++overlayId;
    overlays = [...overlays, { id, close: () => ref.current() }];
    emit();
    return () => {
      overlays = overlays.filter((o) => o.id !== id);
      emit();
    };
  }, [open]);
}

export function useOverlayCount() {
  return useSyncExternalStore(overlayStore.subscribe, overlayStore.get, () => 0);
}

function Portal({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? createPortal(children, document.body) : null;
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  useOverlayRegistration(open, onClose);
  const controls = useDragControls();
  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50" style={{ height: 'var(--app-height)' }}>
            <motion.div
              className="absolute inset-0 bg-black/65 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
            />
            <motion.div
              role="dialog"
              className={cx(
                'absolute inset-x-0 bottom-0 mx-auto flex max-h-[90%] max-w-[560px] flex-col rounded-t-[28px] bg-[#111115] shadow-[0_-20px_60px_rgba(0,0,0,0.6)] ring-1 ring-white/8',
                className,
              )}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 34, stiffness: 380, mass: 0.9 }}
              drag="y"
              dragListener={false}
              dragControls={controls}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.7 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 110 || info.velocity.y > 700) onClose();
              }}
            >
              <div className="shrink-0 cursor-grab touch-none px-5 pb-2 pt-2.5" onPointerDown={(e) => controls.start(e)}>
                <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-white/15" />
                {title && (
                  <div className="flex items-start justify-between gap-3">
                    <div className="pt-1 text-[19px] font-bold leading-tight tracking-tight">{title}</div>
                    <button
                      aria-label="Yopish"
                      onClick={onClose}
                      className="tap -mr-1 grid size-9 shrink-0 place-items-center rounded-full bg-white/6 text-muted"
                    >
                      <X className="size-[18px]" />
                    </button>
                  </div>
                )}
              </div>
              <div className="screen-scroll min-h-0 flex-1 px-5 pb-4">{children}</div>
              {footer && <div className="shrink-0 border-t border-line px-5 pt-3 pb-safe">{footer}</div>}
              {!footer && <div className="pb-safe" />}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </Portal>
  );
}

// ---------- Tasdiqlash oynasi ----------
interface ConfirmOpts {
  title: string;
  message?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  input?: { placeholder: string; required?: boolean; initial?: string };
}
type ConfirmResult = { ok: boolean; value: string };
let confirmSetter: ((s: (ConfirmOpts & { resolve: (r: ConfirmResult) => void }) | null) => void) | null = null;

export function confirmDialog(opts: ConfirmOpts): Promise<ConfirmResult> {
  return new Promise((resolve) => {
    if (!confirmSetter) return resolve({ ok: window.confirm(opts.title), value: '' });
    haptic.warning();
    confirmSetter({ ...opts, resolve });
  });
}

export function ConfirmHost() {
  const [st, setSt] = useState<(ConfirmOpts & { resolve: (r: ConfirmResult) => void }) | null>(null);
  const [value, setValue] = useState('');
  useEffect(() => {
    confirmSetter = (s) => {
      setValue(s?.input?.initial || '');
      setSt(s);
    };
    return () => {
      confirmSetter = null;
    };
  }, []);
  const finish = (ok: boolean) => {
    st?.resolve({ ok, value: value.trim() });
    setSt(null);
  };
  const needValue = !!st?.input?.required && !value.trim();
  return (
    <Sheet
      open={!!st}
      onClose={() => finish(false)}
      title={st?.title}
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={() => finish(false)}>
            {st?.cancelText || 'Ortga'}
          </Button>
          <Button variant={st?.danger ? 'danger' : 'primary'} disabled={needValue} onClick={() => finish(true)}>
            {st?.confirmText || 'Tasdiqlash'}
          </Button>
        </div>
      }
    >
      {st?.message && <div className="pb-2 text-[15px] leading-relaxed text-muted">{st.message}</div>}
      {st?.input && <Textarea className="mt-3" placeholder={st.input.placeholder} value={value} onChange={(e) => setValue(e.target.value)} />}
    </Sheet>
  );
}

// ---------- Bildirishnomalar (toast) ----------
type ToastT = { id: number; text: string; kind: 'success' | 'error' | 'info' };
let toastPush: ((t: ToastT) => void) | null = null;
let toastId = 0;

export const toast = {
  success: (text: string) => {
    haptic.success();
    toastPush?.({ id: ++toastId, text, kind: 'success' });
  },
  error: (text: string) => {
    haptic.error();
    toastPush?.({ id: ++toastId, text, kind: 'error' });
  },
  info: (text: string) => toastPush?.({ id: ++toastId, text, kind: 'info' }),
};

export function ToastHost() {
  const [list, setList] = useState<ToastT[]>([]);
  useEffect(() => {
    toastPush = (t) => {
      setList((l) => [...l.slice(-2), t]);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), t.kind === 'error' ? 4200 : 2600);
    };
    return () => {
      toastPush = null;
    };
  }, []);
  return (
    <Portal>
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {list.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.96 }}
              transition={{ type: 'spring', damping: 26, stiffness: 380 }}
              className="pointer-events-auto flex max-w-[420px] items-center gap-2.5 rounded-2xl bg-[#1c1c22]/95 px-4 py-3 text-[14px] font-semibold shadow-[0_12px_40px_rgba(0,0,0,0.55)] ring-1 ring-white/10 backdrop-blur-xl"
            >
              {t.kind === 'success' ? (
                <CircleCheck className="size-5 shrink-0 text-success" />
              ) : t.kind === 'error' ? (
                <CircleAlert className="size-5 shrink-0 text-danger" />
              ) : (
                <Info className="size-5 shrink-0 text-info" />
              )}
              <span className="leading-snug">{t.text}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Portal>
  );
}

// ---------- To'liq ekran rasm ----------
export function Lightbox({ src, onClose }: { src: string | null; onClose: () => void }) {
  useOverlayRegistration(!!src, onClose);
  return (
    <Portal>
      <AnimatePresence>
        {src && (
          <motion.div
            className="fixed inset-0 z-[55] grid place-items-center bg-black/95 p-3"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <motion.img src={src} alt="" className="max-h-full max-w-full rounded-2xl object-contain" initial={{ scale: 0.94 }} animate={{ scale: 1 }} exit={{ scale: 0.94 }} />
            <button aria-label="Yopish" className="tap absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-white/10 text-white">
              <X className="size-5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
}

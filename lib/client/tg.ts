'use client';
// Telegram WebApp bilan xavfsiz ishlash (Telegram'dan tashqarida ham xato bermaydi)

/* eslint-disable @typescript-eslint/no-explicit-any */
type WebApp = any;

export function tg(): WebApp | null {
  if (typeof window === 'undefined') return null;
  const w = (window as any).Telegram?.WebApp;
  return w && w.initData !== undefined ? w : null;
}

export function inTelegram(): boolean {
  const w = tg();
  return !!w && !!w.initData;
}

export function supports(version: string): boolean {
  const w = tg();
  try {
    return !!w && w.isVersionAtLeast(version);
  } catch {
    return false;
  }
}

function safe<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}

export const haptic = {
  light: () => safe(() => supports('6.1') && tg()?.HapticFeedback.impactOccurred('light')),
  medium: () => safe(() => supports('6.1') && tg()?.HapticFeedback.impactOccurred('medium')),
  select: () => safe(() => supports('6.1') && tg()?.HapticFeedback.selectionChanged()),
  success: () => safe(() => supports('6.1') && tg()?.HapticFeedback.notificationOccurred('success')),
  error: () => safe(() => supports('6.1') && tg()?.HapticFeedback.notificationOccurred('error')),
  warning: () => safe(() => supports('6.1') && tg()?.HapticFeedback.notificationOccurred('warning')),
};

export function initTelegram(bg: string) {
  const w = tg();
  if (!w) return;
  safe(() => w.ready());
  safe(() => w.expand());
  if (supports('6.1')) {
    safe(() => w.setHeaderColor(bg));
    safe(() => w.setBackgroundColor(bg));
  }
  if (supports('7.10')) safe(() => w.setBottomBarColor(bg));
  if (supports('7.7')) safe(() => w.disableVerticalSwipes());
}

export function openLink(url: string) {
  if (!url) return;
  const w = tg();
  if (/^https?:\/\/t\.me\//i.test(url) && w && supports('6.1')) {
    safe(() => w.openTelegramLink(url));
    return;
  }
  if (w?.openLink && /^https?:/i.test(url)) {
    safe(() => w.openLink(url));
    return;
  }
  window.open(url, '_blank', 'noopener');
}

export function callPhone(phone: string) {
  const digits = phone.replace(/[^\d+]/g, '');
  window.location.href = `tel:${digits}`;
}

export function closeApp() {
  safe(() => tg()?.close());
}

export function requestContact(): Promise<string | null> {
  return new Promise((resolve) => {
    const w = tg();
    if (!w || !supports('6.9')) return resolve(null);
    try {
      w.requestContact((ok: boolean, res: any) => {
        if (!ok) return resolve(null);
        const p = res?.responseUnsafe?.contact?.phone_number;
        resolve(p ? String(p) : null);
      });
    } catch {
      resolve(null);
    }
  });
}

export function requestWriteAccess(): Promise<boolean> {
  return new Promise((resolve) => {
    const w = tg();
    if (!w || !supports('6.9')) return resolve(false);
    try {
      w.requestWriteAccess((ok: boolean) => resolve(!!ok));
    } catch {
      resolve(false);
    }
  });
}

export function enableClosingConfirmation(on: boolean) {
  const w = tg();
  if (!w || !supports('6.2')) return;
  safe(() => (on ? w.enableClosingConfirmation() : w.disableClosingConfirmation()));
}

export function startParam(): string {
  return tg()?.initDataUnsafe?.start_param || '';
}

export function tgUser(): { id: number; first_name?: string; last_name?: string; photo_url?: string } | null {
  return tg()?.initDataUnsafe?.user || null;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

export function shareLink(url: string, text: string) {
  const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  openLink(share);
}

// --- Asosiy tugma (MainButton) ---
export interface MainButtonState {
  text: string;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  visible?: boolean;
  tone?: 'accent' | 'danger' | 'neutral';
}

let currentHandler: (() => void) | null = null;
let bound = false;

export function applyMainButton(state: MainButtonState | null, colors: { accent: string; ink: string }) {
  const w = tg();
  if (!w?.MainButton) return;
  const mb = w.MainButton;
  if (!bound) {
    safe(() =>
      mb.onClick(() => {
        haptic.light();
        currentHandler?.();
      }),
    );
    bound = true;
  }
  if (!state || state.visible === false) {
    currentHandler = null;
    safe(() => mb.hideProgress());
    safe(() => mb.hide());
    return;
  }
  currentHandler = state.disabled || state.loading ? null : state.onClick;
  const color = state.tone === 'danger' ? '#E5484D' : state.tone === 'neutral' ? '#24242B' : colors.accent;
  const textColor = state.tone === 'accent' || !state.tone ? colors.ink : '#FFFFFF';
  safe(() =>
    mb.setParams({
      text: state.text.slice(0, 64),
      color: state.disabled ? '#2A2A31' : color,
      text_color: state.disabled ? '#77777F' : textColor,
      is_active: !state.disabled,
      is_visible: true,
      ...(supports('7.10') ? { has_shine_effect: !state.disabled && (!state.tone || state.tone === 'accent') } : {}),
    }),
  );
  if (state.loading) safe(() => mb.showProgress(false));
  else safe(() => mb.hideProgress());
}

export function hasNativeMainButton(): boolean {
  return inTelegram() && !!tg()?.MainButton;
}

// --- Orqaga tugmasi ---
let backHandler: (() => void) | null = null;
let backBound = false;

export function applyBackButton(visible: boolean, onBack: () => void) {
  const w = tg();
  if (!w?.BackButton || !supports('6.1')) return;
  backHandler = onBack;
  if (!backBound) {
    safe(() => w.BackButton.onClick(() => backHandler?.()));
    backBound = true;
  }
  safe(() => (visible ? w.BackButton.show() : w.BackButton.hide()));
}

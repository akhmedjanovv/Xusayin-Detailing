'use client';
import { ChevronRight, LoaderCircle } from 'lucide-react';
import type { ReactNode, ButtonHTMLAttributes } from 'react';
import { haptic } from '@/lib/client/tg';
import type { Tone } from '@/lib/shared/status';

export function cx(...a: unknown[]): string {
  return a.filter((x) => typeof x === 'string' && x).join(' ');
}

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  className,
  children,
  onClick,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: ReactNode;
}) {
  const styles: Record<BtnVariant, string> = {
    primary: 'accent-bg shadow-[0_8px_24px_-12px_var(--accent)]',
    secondary: 'bg-surface-2 text-text hairline',
    ghost: 'bg-transparent text-text',
    danger: 'bg-danger/12 text-danger hairline',
    outline: 'bg-transparent text-text ring-1 ring-line-2',
  };
  const sizes = { sm: 'h-9 px-3.5 text-[13px] rounded-xl gap-1.5', md: 'h-12 px-5 text-[15px] rounded-2xl gap-2', lg: 'h-14 px-6 text-base rounded-2xl gap-2' };
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      onClick={(e) => {
        haptic.light();
        onClick?.(e);
      }}
      className={cx(
        'tap inline-flex items-center justify-center font-semibold whitespace-nowrap select-none disabled:opacity-45 disabled:active:scale-100',
        styles[variant],
        sizes[size],
        className,
      )}
    >
      {loading ? <LoaderCircle className="size-5 spin" /> : icon}
      {children}
    </button>
  );
}

export function IconButton({
  children,
  onClick,
  className,
  label,
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  label: string;
}) {
  return (
    <button
      aria-label={label}
      onClick={() => {
        haptic.light();
        onClick?.();
      }}
      className={cx('tap grid size-10 place-items-center rounded-full bg-surface-2 hairline text-text', className)}
    >
      {children}
    </button>
  );
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  if (onClick) {
    return (
      <button
        onClick={() => {
          haptic.light();
          onClick();
        }}
        className={cx('card tap block w-full text-left', className)}
      >
        {children}
      </button>
    );
  }
  return <div className={cx('card', className)}>{children}</div>;
}

const TONES: Record<Tone, string> = {
  amber: 'bg-warning/12 text-warning',
  blue: 'bg-info/12 text-info',
  green: 'bg-success/12 text-success',
  accent: 'bg-accent/14 text-accent',
  teal: 'bg-[#2dd4bf]/12 text-[#5eead4]',
  red: 'bg-danger/12 text-danger',
  gray: 'bg-white/6 text-muted',
};

export function Badge({ tone = 'gray', children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold leading-none', TONES[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current pulse-dot" />}
      {children}
    </span>
  );
}

export function Chip({
  active,
  children,
  onClick,
  className,
  icon,
}: {
  active?: boolean;
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  icon?: ReactNode;
}) {
  return (
    <button
      onClick={() => {
        haptic.select();
        onClick?.();
      }}
      className={cx(
        'tap inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-semibold transition-colors',
        active ? 'accent-bg' : 'bg-surface-2 text-muted hairline',
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

export function SectionTitle({ children, action, onAction, className }: { children: ReactNode; action?: string; onAction?: () => void; className?: string }) {
  return (
    <div className={cx('mb-3 flex items-end justify-between px-1', className)}>
      <h2 className="text-[17px] font-bold tracking-tight">{children}</h2>
      {action && (
        <button
          onClick={() => {
            haptic.light();
            onAction?.();
          }}
          className="tap flex items-center gap-0.5 text-[13.5px] font-semibold text-accent"
        >
          {action}
          <ChevronRight className="size-4" />
        </button>
      )}
    </div>
  );
}

export function Row({
  icon,
  media,
  title,
  subtitle,
  right,
  onClick,
  chevron = !!onClick,
  className,
  danger,
}: {
  icon?: ReactNode;
  /** Belgi o'rniga kengroq tasvir (masalan, mashina rasmi) — fonsiz */
  media?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
  chevron?: boolean;
  className?: string;
  danger?: boolean;
}) {
  const inner = (
    <>
      {media}
      {icon && !media && (
        <div className={cx('grid size-10 shrink-0 place-items-center rounded-xl', danger ? 'bg-danger/12 text-danger' : 'bg-surface-3 text-accent')}>
          {icon}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className={cx('truncate text-[15px] font-semibold', danger && 'text-danger')}>{title}</div>
        {subtitle && <div className="mt-0.5 line-clamp-2 text-[13px] text-muted">{subtitle}</div>}
      </div>
      {right}
      {chevron && <ChevronRight className="size-4 shrink-0 text-faint" />}
    </>
  );
  const cls = cx('flex w-full items-center gap-3 px-4 py-3 text-left', className);
  if (onClick)
    return (
      <button
        className={cx(cls, 'tap')}
        onClick={() => {
          haptic.light();
          onClick();
        }}
      >
        {inner}
      </button>
    );
  return <div className={cls}>{inner}</div>;
}

export function Group({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('card divide-y divide-line overflow-hidden', className)}>{children}</div>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton rounded-2xl', className)} />;
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cx('spin text-accent', className || 'size-6')} />;
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-8 py-14 text-center">
      <div className="mb-4 grid size-16 place-items-center rounded-3xl bg-surface-2 text-accent hairline">{icon}</div>
      <div className="text-[17px] font-bold">{title}</div>
      {text && <p className="mt-1.5 max-w-[280px] text-[14px] leading-relaxed text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Avatar({ name, url, size = 40 }: { name: string; url?: string; size?: number }) {
  const initials = (name || '?')
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className="shrink-0 rounded-full object-cover hairline" style={{ width: size, height: size }} />;
  }
  return (
    <div
      className="grid shrink-0 place-items-center rounded-full bg-surface-3 font-bold text-accent hairline"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials}
    </div>
  );
}

export function Stat({ label, value, hint, accent }: { label: string; value: ReactNode; hint?: ReactNode; accent?: boolean }) {
  return (
    <div className="card p-4">
      <div className="text-[12.5px] font-medium text-muted">{label}</div>
      <div className={cx('mt-1.5 font-display text-[20px] font-semibold tracking-tight tabular', accent && 'accent-text')}>{value}</div>
      {hint && <div className="mt-1 text-[12px] text-faint">{hint}</div>}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cx('h-px bg-line', className)} />;
}

export function KV({ k, v, strong }: { k: ReactNode; v: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <span className="text-[14px] text-muted">{k}</span>
      <span className={cx('text-right text-[14px]', strong ? 'font-bold' : 'font-semibold')}>{v}</span>
    </div>
  );
}

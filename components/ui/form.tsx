'use client';
import { Star } from 'lucide-react';
import { useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { haptic } from '@/lib/client/tg';
import { fmtNum, parseAmount } from '@/lib/shared/money';
import { maskLocal } from '@/lib/shared/phone';
import { cx } from './base';

export function Field({ label, hint, error, children, className }: { label?: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      {label && <div className="mb-2 px-1 text-[13px] font-semibold text-muted">{label}</div>}
      {children}
      {error ? (
        <div className="mt-1.5 px-1 text-[12.5px] font-medium text-danger">{error}</div>
      ) : hint ? (
        <div className="mt-1.5 px-1 text-[12.5px] text-faint">{hint}</div>
      ) : null}
    </label>
  );
}

const inputCls =
  'w-full rounded-2xl bg-surface-2 px-4 text-[15.5px] font-medium outline-none hairline transition-shadow placeholder:font-normal focus:shadow-[inset_0_0_0_1.5px_var(--accent)]';

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cx(inputCls, 'h-13', className)} style={{ height: 52, ...(rest.style || {}) }} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cx(inputCls, 'min-h-[96px] resize-none py-3.5 leading-relaxed', className)} />;
}

/** +998 dan keyingi qismni kiritish */
export function PhoneInput({ value, onChange, autoFocus }: { value: string; onChange: (full: string) => void; autoFocus?: boolean }) {
  const local = value.replace(/\D/g, '').replace(/^998/, '');
  return (
    <div className={cx(inputCls, 'flex items-center gap-2')} style={{ height: 52 }}>
      <span className="font-semibold text-muted">+998</span>
      <input
        inputMode="tel"
        autoComplete="tel"
        autoFocus={autoFocus}
        placeholder="90 123 45 67"
        value={maskLocal(local)}
        onChange={(e) => {
          const d = e.target.value.replace(/\D/g, '').slice(0, 9);
          onChange(d ? `+998${d}` : '');
        }}
        className="h-full min-w-0 flex-1 bg-transparent text-[15.5px] font-semibold tracking-wide outline-none"
      />
    </div>
  );
}

export function MoneyInput({
  value,
  onChange,
  placeholder = '0',
  suffix = "so'm",
  big,
}: {
  value: number;
  onChange: (v: number) => void;
  placeholder?: string;
  suffix?: string;
  big?: boolean;
}) {
  return (
    <div className={cx(inputCls, 'flex items-center gap-2')} style={{ height: big ? 64 : 52 }}>
      <input
        inputMode="numeric"
        placeholder={placeholder}
        value={value ? fmtNum(value) : ''}
        onChange={(e) => onChange(parseAmount(e.target.value))}
        className={cx('h-full min-w-0 flex-1 bg-transparent font-semibold tabular outline-none', big ? 'font-display text-[24px]' : 'text-[15.5px]')}
      />
      <span className="text-[14px] font-semibold text-muted">{suffix}</span>
    </div>
  );
}

export function NumberInput({ value, onChange, min = 0, max = 9999, suffix }: { value: number; onChange: (v: number) => void; min?: number; max?: number; suffix?: string }) {
  const [raw, setRaw] = useState(String(value));
  return (
    <div className={cx(inputCls, 'flex items-center gap-2')} style={{ height: 52 }}>
      <input
        inputMode="numeric"
        value={raw}
        onChange={(e) => {
          const d = e.target.value.replace(/\D/g, '').slice(0, 6);
          setRaw(d);
          if (d) onChange(Math.min(max, Math.max(min, Number(d))));
        }}
        onBlur={() => setRaw(String(value))}
        className="h-full min-w-0 flex-1 bg-transparent text-[15.5px] font-semibold tabular outline-none"
      />
      {suffix && <span className="text-[14px] font-medium text-muted">{suffix}</span>}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
  size = 'md',
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  className?: string;
  size?: 'sm' | 'md';
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className={cx('relative grid rounded-2xl bg-surface-2 p-1 hairline', className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      <div
        className="absolute bottom-1 top-1 rounded-xl bg-surface-3 shadow-[0_2px_10px_rgba(0,0,0,0.35),inset_0_0_0_1px_rgba(255,255,255,0.08)] transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
        style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${idx * 100}%)`, left: 4 }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => {
            if (o.value !== value) haptic.select();
            onChange(o.value);
          }}
          className={cx(
            'relative z-10 truncate px-2 font-semibold transition-colors',
            size === 'sm' ? 'h-8 text-[12.5px]' : 'h-10 text-[13.5px]',
            o.value === value ? 'text-text' : 'text-muted',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => {
        haptic.select();
        onChange(!checked);
      }}
      className={cx('relative h-[30px] w-[50px] shrink-0 rounded-full transition-colors disabled:opacity-40', checked ? 'bg-accent' : 'bg-surface-3 hairline')}
    >
      <span
        className="absolute left-0 top-[3px] size-6 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.4)] transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
        style={{ transform: `translateX(${checked ? 23 : 3}px)` }}
      />
    </button>
  );
}

export function SwitchRow({ title, subtitle, checked, onChange }: { title: string; subtitle?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-semibold">{title}</div>
        {subtitle && <div className="mt-0.5 text-[12.5px] leading-snug text-muted">{subtitle}</div>}
      </div>
      <Switch checked={checked} onChange={onChange} />
    </div>
  );
}

export function Stars({ value, size = 16, className }: { value: number; size?: number; className?: string }) {
  return (
    <div className={cx('flex items-center gap-0.5', className)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          style={{ width: size, height: size }}
          className={i <= Math.round(value) ? 'fill-accent text-accent' : 'fill-white/10 text-transparent'}
        />
      ))}
    </div>
  );
}

export function StarsInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-center gap-2">
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          onClick={() => {
            haptic.select();
            onChange(i);
          }}
          className="tap p-1"
          aria-label={`${i} yulduz`}
        >
          <Star className={cx('size-10 transition-all duration-200', i <= value ? 'scale-105 fill-accent text-accent drop-shadow-[0_0_12px_var(--accent)]' : 'fill-white/8 text-white/15')} />
        </button>
      ))}
    </div>
  );
}

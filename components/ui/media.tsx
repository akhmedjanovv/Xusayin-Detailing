'use client';
import { ImagePlus, LoaderCircle, MoveHorizontal, X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { haptic } from '@/lib/client/tg';
import { cx } from './base';

/** «Oldin / Keyin» solishtirish slayderi */
export function BeforeAfter({ before, after, className, rounded = true }: { before: string | null; after: string; className?: string; rounded?: boolean }) {
  const [pos, setPos] = useState(50);
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const move = (clientX: number) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)));
  };
  if (!before) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={after} alt="" className={cx('h-full w-full object-cover', rounded && 'rounded-3xl', className)} draggable={false} />
    );
  }
  return (
    <div
      ref={ref}
      className={cx('relative h-full w-full touch-none select-none overflow-hidden', rounded && 'rounded-3xl', className)}
      onPointerDown={(e) => {
        dragging.current = true;
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        move(e.clientX);
        haptic.select();
      }}
      onPointerMove={(e) => dragging.current && move(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={after} alt="Keyin" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={before} alt="Oldin" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
      </div>
      <div className="pointer-events-none absolute inset-y-0" style={{ left: `${pos}%` }}>
        <div className="absolute inset-y-0 -ml-px w-0.5 bg-white/90 shadow-[0_0_12px_rgba(0,0,0,0.5)]" />
        <div className="absolute top-1/2 -ml-5 -mt-5 grid size-10 place-items-center rounded-full bg-white text-black shadow-xl">
          <MoveHorizontal className="size-5" />
        </div>
      </div>
      <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur">
        Oldin
      </span>
      <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur">
        Keyin
      </span>
    </div>
  );
}

/** Rasm tanlash maydoni */
export function ImageDrop({
  url,
  onPick,
  onRemove,
  loading,
  label = 'Rasm yuklash',
  hint,
  aspect = 'aspect-[4/3]',
  children,
}: {
  url?: string | null;
  onPick: (file: File) => void;
  onRemove?: () => void;
  loading?: boolean;
  label?: string;
  hint?: string;
  aspect?: string;
  children?: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className={cx('relative overflow-hidden rounded-3xl', aspect)}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPick(f);
          e.target.value = '';
        }}
      />
      {url ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 flex justify-end gap-2 bg-gradient-to-t from-black/70 to-transparent p-3">
            <button
              onClick={() => inputRef.current?.click()}
              className="tap rounded-full bg-white/15 px-3.5 py-2 text-[13px] font-semibold text-white backdrop-blur"
            >
              Almashtirish
            </button>
            {onRemove && (
              <button onClick={onRemove} aria-label="O'chirish" className="tap grid size-9 place-items-center rounded-full bg-black/50 text-white backdrop-blur">
                <X className="size-4" />
              </button>
            )}
          </div>
        </>
      ) : (
        <button
          onClick={() => {
            haptic.light();
            inputRef.current?.click();
          }}
          className="tap flex h-full w-full flex-col items-center justify-center gap-2 rounded-3xl border-[1.5px] border-dashed border-white/15 bg-surface-2 text-center"
        >
          <div className="grid size-12 place-items-center rounded-2xl bg-accent/12 text-accent">
            <ImagePlus className="size-6" />
          </div>
          <div className="text-[15px] font-semibold">{label}</div>
          {hint && <div className="max-w-[240px] text-[12.5px] text-muted">{hint}</div>}
          {children}
        </button>
      )}
      {loading && (
        <div className="absolute inset-0 grid place-items-center bg-black/55 backdrop-blur-sm">
          <LoaderCircle className="size-8 spin text-accent" />
        </div>
      )}
    </div>
  );
}

export function PickButton({ onPick, multiple, children, className }: { onPick: (files: File[]) => void; multiple?: boolean; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length) onPick(files);
          e.target.value = '';
        }}
      />
      <button
        onClick={() => {
          haptic.light();
          ref.current?.click();
        }}
        className={className}
      >
        {children}
      </button>
    </>
  );
}

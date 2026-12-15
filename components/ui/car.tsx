'use client';
// Haqiqiy mashina rasmi (fonsiz, public/cars/*.webp). Rasm yo'q bo'lsa — siluet.
import { useState } from 'react';
import { carPhotoSrc, normalizeClass } from '@/lib/shared/cars';
import { cx } from './base';
import { CarSilhouette } from './icons';

export function CarPhoto({
  model,
  carClass,
  className,
  eager,
}: {
  model?: string | null;
  carClass?: string | null;
  /** O'lcham: kenglik va balandlik (rasm 2:1 nisbatda) */
  className?: string;
  eager?: boolean;
}) {
  const src = carPhotoSrc(model, carClass);
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) {
    return <CarSilhouette kind={normalizeClass(carClass) || 'sedan'} className={cx('shrink-0 text-accent', className)} />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      aria-hidden
      draggable={false}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(src)}
      className={cx('shrink-0 select-none object-contain drop-shadow-[0_5px_6px_rgba(0,0,0,0.55)]', className)}
    />
  );
}

'use client';
import {
  Armchair, Car, Droplets, Layers, Shield, Sparkles, Sun, Wrench, type LucideIcon,
} from 'lucide-react';

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  droplets: Droplets,
  sparkles: Sparkles,
  shield: Shield,
  armchair: Armchair,
  layers: Layers,
  sun: Sun,
  wrench: Wrench,
  car: Car,
};

export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const I = CATEGORY_ICONS[name] || Sparkles;
  return <I className={className} strokeWidth={1.8} />;
}

export function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

export function TelegramIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M21.5 4.3 18.4 19.2c-.2 1-.8 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.2.2-.5.5-1 .5l.3-4.7 8.6-7.8c.4-.3-.1-.5-.6-.2L6.6 13.2 2 11.8c-1-.3-1-1 .2-1.5l18-6.9c.8-.3 1.6.2 1.3 1Z" />
    </svg>
  );
}

/** Studiya logotipi (rasm yuklanmagan bo'lsa — monogramma) */
export function Monogram({ size = 40, logoUrl }: { size?: number; logoUrl?: string | null }) {
  if (logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logoUrl} alt="" width={size} height={size} className="rounded-[30%] object-cover hairline" style={{ width: size, height: size }} />;
  }
  return (
    <div
      className="relative grid place-items-center rounded-[30%] bg-[#0f0f12] hairline overflow-hidden"
      style={{ width: size, height: size }}
    >
      <div className="absolute inset-0 opacity-60" style={{ background: 'radial-gradient(120% 80% at 30% 0%, color-mix(in oklab, var(--accent) 35%, transparent), transparent 60%)' }} />
      <svg viewBox="0 0 64 64" style={{ width: size * 0.62, height: size * 0.62 }} className="relative">
        <defs>
          <linearGradient id="mono-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--accent-2)" />
            <stop offset="0.6" stopColor="var(--accent)" />
            <stop offset="1" stopColor="color-mix(in oklab, var(--accent) 70%, black)" />
          </linearGradient>
        </defs>
        <path d="M14 10h11l7 11.6L39 10h11L37.6 32 50 54H39l-7-11.6L25 54H14l12.4-22z" fill="url(#mono-g)" />
      </svg>
    </div>
  );
}

/** Mashina turi siluetlari (yon tomondan) */
const SILHOUETTES: Record<string, string> = {
  sedan: 'M3 21.5 4.5 16.6c.4-1.2 1.4-2 2.7-2.2l9.6-1.6 7.6-5.6c1-.7 2.1-1.1 3.3-1.1h11.6c1.3 0 2.5.5 3.4 1.4l5.2 5.3 9 1.6c1.6.3 2.8 1.6 2.9 3.2l.2 3.9H3Z',
  crossover: 'M3 21.5 3.8 15c.2-1.3 1.2-2.3 2.5-2.5l9.3-1.4 6.8-6.3c.9-.8 2-1.3 3.2-1.3h17c1.2 0 2.3.5 3.1 1.3l6.1 6.3 7.4 1.4c1.5.3 2.6 1.5 2.7 3l.3 6H3Z',
  suv: 'M3 21.5V13c0-1.4 1-2.6 2.4-2.9l8.1-1.4 4.6-5.9c.6-.8 1.5-1.3 2.5-1.3h28.3c1 0 1.9.4 2.5 1.2l5.1 6 5.5 1c1.5.3 2.5 1.6 2.5 3.1v8.7H3Z',
  minivan: 'M3 21.5v-6.9c0-1.1.6-2.1 1.6-2.6l8.3-4.3 6.4-4.6c.6-.4 1.3-.6 2-.6H58c1.6 0 3 1.1 3.3 2.7l1.5 7.6.2 8.7H3Z',
};

export function CarSilhouette({ kind, className }: { kind: string; className?: string }) {
  const d = SILHOUETTES[kind] || SILHOUETTES.sedan;
  return (
    <svg viewBox="0 0 66 28" className={className} fill="none">
      <path d={d} fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="16" cy="21.5" r="4.6" fill="#0b0b0e" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="51" cy="21.5" r="4.6" fill="#0b0b0e" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="16" cy="21.5" r="1.4" fill="currentColor" />
      <circle cx="51" cy="21.5" r="1.4" fill="currentColor" />
    </svg>
  );
}

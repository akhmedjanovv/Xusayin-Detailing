import type { BookingStatus, DepositStatus } from './types';

export type Tone = 'amber' | 'blue' | 'green' | 'accent' | 'teal' | 'red' | 'gray';

export const STATUS: Record<BookingStatus, { label: string; tone: Tone; short: string }> = {
  awaiting_payment: { label: "To'lov kutilmoqda", short: "To'lov kutilmoqda", tone: 'amber' },
  payment_review: { label: "To'lov tekshirilmoqda", short: 'Tekshirilmoqda', tone: 'blue' },
  pending: { label: 'Tasdiq kutilmoqda', short: 'Kutilmoqda', tone: 'amber' },
  confirmed: { label: 'Tasdiqlandi', short: 'Tasdiqlandi', tone: 'green' },
  in_progress: { label: 'Jarayonda', short: 'Jarayonda', tone: 'accent' },
  done: { label: 'Tayyor', short: 'Tayyor', tone: 'teal' },
  cancelled: { label: 'Bekor qilindi', short: 'Bekor', tone: 'red' },
  expired: { label: "Muddati o'tdi", short: "Muddati o'tdi", tone: 'gray' },
  no_show: { label: 'Kelmadi', short: 'Kelmadi', tone: 'gray' },
};

export const DEPOSIT_STATUS: Record<DepositStatus, { label: string; tone: Tone }> = {
  none: { label: "Zakalat yo'q", tone: 'gray' },
  pending: { label: "To'lanmagan", tone: 'amber' },
  submitted: { label: 'Chek yuborildi', tone: 'blue' },
  confirmed: { label: "To'landi", tone: 'green' },
  rejected: { label: 'Rad etildi', tone: 'red' },
  refund_due: { label: 'Qaytarilishi kerak', tone: 'amber' },
  refunded: { label: 'Qaytarildi', tone: 'gray' },
  kept: { label: 'Ushlab qolindi', tone: 'gray' },
};

/** Faol (vaqtni band qiluvchi) holatlar */
export const ACTIVE_STATUSES: BookingStatus[] = [
  'awaiting_payment',
  'payment_review',
  'pending',
  'confirmed',
  'in_progress',
];

export const UPCOMING_STATUSES: BookingStatus[] = ['awaiting_payment', 'payment_review', 'pending', 'confirmed', 'in_progress'];

export function isActive(s: BookingStatus) {
  return ACTIVE_STATUSES.includes(s);
}

// Bekor qilish va ko'chirish qoidalari (admin paneldan o'zgaradi)
import type { Booking, Settings } from './types';
import { HOUR } from './time';
import { fmtMoney } from './money';

const CANCELLABLE = ['awaiting_payment', 'payment_review', 'pending', 'confirmed'];
const RESCHEDULABLE = ['payment_review', 'pending', 'confirmed'];

export function policyText(s: Settings): string {
  if (s.cancel.text?.trim()) return s.cancel.text.trim();
  const h = s.cancel.hours;
  switch (s.cancel.mode) {
    case 'refund':
      return `Yozuv vaqtidan kamida ${h} soat oldin bekor qilsangiz, zakalat to'liq qaytariladi. Kechroq bekor qilinsa yoki kelmasangiz, zakalat qaytarilmaydi. ${h} soatdan oldin boshqa kunga ko'chirish ham mumkin.`;
    case 'transfer':
      return `Zakalat qaytarilmaydi, ammo yozuv vaqtidan kamida ${h} soat oldin uni boshqa kunga ko'chirishingiz mumkin — zakalat yangi vaqtga o'tadi.`;
    case 'no_refund':
      return `Zakalat qaytarilmaydi. Yozuvni o'zgartirish uchun studiya bilan bog'laning.`;
  }
}

export interface CancelInfo {
  canCancel: boolean;
  canReschedule: boolean;
  depositBack: boolean;
  hasDeposit: boolean;
  hoursLeft: number;
  message: string;
}

export function cancelInfo(s: Settings, b: Booking, now: number = Date.now()): CancelInfo {
  const hoursLeft = (new Date(b.startAt).getTime() - now) / HOUR;
  const future = hoursLeft > 0;
  const paid = b.depositStatus === 'confirmed' || b.depositStatus === 'submitted';
  const hasDeposit = paid && b.depositAmount > 0;
  const enough = hoursLeft >= s.cancel.hours;
  const canCancel = future && CANCELLABLE.includes(b.status);
  const canReschedule = future && RESCHEDULABLE.includes(b.status) && enough && s.cancel.mode !== 'no_refund';
  let depositBack = false;
  if (hasDeposit && s.cancel.mode === 'refund' && enough) depositBack = true;

  let message: string;
  if (!hasDeposit) message = 'Yozuv bekor qilinadi.';
  else if (depositBack) message = `Zakalat (${fmtMoney(b.depositAmount)}) to'liq qaytariladi.`;
  else if (s.cancel.mode === 'refund')
    message = `Yozuvgacha ${s.cancel.hours} soatdan kam vaqt qoldi, shuning uchun zakalat (${fmtMoney(b.depositAmount)}) qaytarilmaydi.`;
  else message = `Qoidaga ko'ra zakalat (${fmtMoney(b.depositAmount)}) qaytarilmaydi.`;
  if (hasDeposit && !depositBack && canReschedule) message += " Uning o'rniga boshqa kunga ko'chirishingiz mumkin.";

  return { canCancel, canReschedule, depositBack, hasDeposit, hoursLeft, message };
}

/** Zakalat haqiqatda so'raladimi: yoqilgan va to'lov uchun karta raqami kiritilgan bo'lishi kerak */
export function depositActive(s: Settings): boolean {
  return s.deposit.enabled && s.deposit.cardNumber.replace(/\D/g, '').length >= 12;
}

/** Zakalat miqdori chegaralari */
export function depositBounds(s: Settings, total: number): { min: number; max: number; fixed: number | null } {
  const d = s.deposit;
  if (!depositActive(s) || total <= 0) return { min: 0, max: 0, fixed: 0 };
  if (d.mode === 'fixed') {
    const v = Math.min(d.fixed, total);
    return { min: v, max: v, fixed: v };
  }
  if (d.mode === 'percent') {
    const v = Math.min(total, Math.max(1000, Math.round((total * d.percent) / 100 / 1000) * 1000));
    return { min: v, max: v, fixed: v };
  }
  return { min: Math.min(d.min, total), max: total, fixed: null };
}

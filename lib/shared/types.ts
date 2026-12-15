// Ilova bo'ylab umumiy turlar (server va mijoz uchun)

export type CarClassKey = 'sedan' | 'crossover' | 'suv' | 'minivan';
export type Prices = Record<CarClassKey, number>;

export type Role = 'client' | 'master' | 'admin' | 'owner';

export type BookingStatus =
  | 'awaiting_payment' // joy band qilindi, zakalat kutilmoqda
  | 'payment_review' // chek yuborildi, tekshirilmoqda
  | 'pending' // zakalatsiz, tasdiq kutilmoqda
  | 'confirmed'
  | 'in_progress'
  | 'done'
  | 'cancelled'
  | 'expired'
  | 'no_show';

export type DepositStatus =
  | 'none'
  | 'pending'
  | 'submitted'
  | 'confirmed'
  | 'rejected'
  | 'refund_due'
  | 'refunded'
  | 'kept';

export interface DaySchedule {
  open: string; // "09:00"
  close: string; // "20:00"
  off: boolean;
}

export interface CarClassDef {
  key: CarClassKey;
  name: string;
  hint: string;
}

export interface CategoryDef {
  key: string;
  name: string;
  icon: string;
}

export type DepositMode = 'custom' | 'percent' | 'fixed';
export type CancelMode = 'refund' | 'transfer' | 'no_refund';
export type AccentKey = 'gold' | 'red' | 'blue' | 'emerald' | 'violet' | 'silver';

export interface Settings {
  studio: {
    name: string;
    tagline: string;
    about: string;
    address: string;
    landmark: string;
    mapUrl: string;
    phone: string;
    phone2: string;
    telegram: string;
    instagram: string;
    logoImageId: string | null;
  };
  theme: { accent: AccentKey };
  schedule: {
    days: DaySchedule[]; // 0 = dushanba ... 6 = yakshanba
    slotStep: number;
    boxes: number;
    horizonDays: number;
    minLeadMin: number;
    closedDates: string[];
  };
  deposit: {
    enabled: boolean;
    mode: DepositMode;
    min: number;
    percent: number;
    fixed: number;
    cardNumber: string;
    cardHolder: string;
    bank: string;
    holdMin: number;
    note: string;
  };
  cancel: {
    mode: CancelMode;
    hours: number;
    text: string;
  };
  notify: {
    reminders: boolean;
    reviewRequest: boolean;
  };
  carClasses: CarClassDef[];
  categories: CategoryDef[];
}

export interface Service {
  id: number;
  category: string;
  name: string;
  short: string;
  description: string;
  durationMin: number;
  prices: Prices;
  imageId: string | null;
  popular: boolean;
  active: boolean;
  sort: number;
}

export interface BookingItem {
  serviceId: number;
  name: string;
  price: number;
  durationMin: number;
}

export type Block = [number, number];

export interface Booking {
  id: number;
  userId: number | null;
  clientName: string;
  clientPhone: string;
  carModel: string;
  carClass: CarClassKey;
  carPlate: string;
  carColor: string;
  items: BookingItem[];
  total: number;
  durationMin: number;
  startAt: string;
  endAt: string;
  blocks: Block[];
  status: BookingStatus;
  depositAmount: number;
  depositStatus: DepositStatus;
  receiptImageId: string | null;
  receiptUrl?: string | null;
  depositNote: string;
  holdExpiresAt: string | null;
  comment: string;
  adminNote: string;
  cancelReason: string;
  cancelledBy: string;
  source: 'app' | 'admin';
  createdAt: string;
  updatedAt: string;
  photos?: { id: string; url: string }[];
  review?: Review | null;
}

export interface Car {
  id: number;
  model: string;
  carClass: CarClassKey;
  plate: string;
  color: string;
}

export interface PortfolioItem {
  id: number;
  title: string;
  category: string;
  beforeImageId: string | null;
  afterImageId: string;
  sort: number;
}

export interface Review {
  id: number;
  bookingId: number | null;
  authorName: string;
  rating: number;
  text: string;
  reply: string;
  visible: boolean;
  createdAt: string;
  services?: string;
}

export interface Me {
  id: number;
  firstName: string;
  lastName: string;
  username: string;
  photoUrl: string;
  phone: string;
  role: Role;
  canMessage: boolean;
}

export interface Bootstrap {
  me: Me;
  settings: Settings;
  services: Service[];
  rating: { avg: number; count: number };
  botUsername: string;
  cars: Car[];
  activeBooking: Booking | null;
  serverTime: string;
}

export interface DayAvailability {
  date: string;
  closed: boolean;
  slots: { time: string; endAt: string }[];
}

// ---------- Kirim-chiqim ----------

export type FinKind = 'income' | 'expense';

export interface FinCategory {
  id: number;
  kind: FinKind;
  name: string;
  icon: string;
  sort: number;
  archived: boolean;
  count: number;
}

/** Ro'yxatdagi bitta amaliyot: qo'lda kiritilgan yoki xizmatdan avtomatik */
export interface FinRow {
  key: string;
  source: 'entry' | 'service' | 'deposit';
  kind: FinKind;
  amount: number;
  day: string;
  at: string;
  title: string;
  subtitle: string;
  icon: string;
  entryId?: number;
  categoryId?: number | null;
  note?: string;
  bookingId?: number;
}

export interface FinTotals {
  income: number;
  expense: number;
  net: number;
}

export interface FinReport {
  unit: 'month' | 'year';
  at: string;
  from: string;
  to: string;
  compare: { from: string; to: string; partial: boolean };
  totals: FinTotals & { services: number; servicesCount: number; deposits: number; other: number };
  prev: FinTotals;
  allTime: FinTotals;
  buckets: { key: string; income: number; expense: number }[];
  expenseByCategory: { id: number | null; name: string; icon: string; amount: number; count: number }[];
  incomeBySource: { key: string; name: string; icon: string; amount: number; count: number }[];
  rows: FinRow[];
  truncated: boolean;
}

'use client';
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import type { Screen } from '../nav';
import { Skeleton } from '../ui/base';
import Tabs from './client/Tabs';
import { ServiceScreen } from './client/Services';
import BookScreen from './client/Book';
import PayScreen from './client/Pay';
import { BookingScreen, RescheduleScreen, ReviewScreen } from './client/Bookings';
import ProfileScreen from './client/Profile';
import { ReviewsScreen } from './client/Works';

function ScreenLoading() {
  return (
    <div className="space-y-3 p-4 pt-8">
      <Skeleton className="h-9 w-52" />
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function lazy(loader: () => Promise<ComponentType<any>>): Screen {
  return dynamic(loader, { ssr: false, loading: () => <ScreenLoading /> }) as Screen;
}

const adminBookings = () => import('./admin/Bookings');
const adminCatalog = () => import('./admin/Catalog');
const adminPeople = () => import('./admin/People');
const adminSettings = () => import('./admin/Settings');
const adminFinance = () => import('./admin/Finance');

export const SCREENS: Record<string, Screen> = {
  tabs: Tabs as Screen,
  service: ServiceScreen,
  book: BookScreen,
  pay: PayScreen,
  booking: BookingScreen,
  reschedule: RescheduleScreen,
  review: ReviewScreen,
  reviews: ReviewsScreen as Screen,
  profile: ProfileScreen as Screen,
  'photo-credits': lazy(() => import('./client/PhotoCredits').then((m) => m.default)),

  'a-bookings': lazy(() => adminBookings().then((m) => m.AdminBookings)),
  'a-booking': lazy(() => adminBookings().then((m) => m.AdminBooking)),
  'a-new-booking': lazy(() => adminBookings().then((m) => m.AdminNewBooking)),
  'a-services': lazy(() => adminCatalog().then((m) => m.AdminServices)),
  'a-service': lazy(() => adminCatalog().then((m) => m.AdminServiceEdit)),
  'a-portfolio': lazy(() => adminCatalog().then((m) => m.AdminPortfolio)),
  'a-reviews': lazy(() => adminCatalog().then((m) => m.AdminReviews)),
  'a-clients': lazy(() => adminPeople().then((m) => m.AdminClients)),
  'a-client': lazy(() => adminPeople().then((m) => m.AdminClient)),
  'a-staff': lazy(() => adminPeople().then((m) => m.AdminStaff)),
  'a-broadcast': lazy(() => adminPeople().then((m) => m.AdminBroadcast)),
  'a-settings': lazy(() => adminSettings().then((m) => m.AdminSettings)),
  'a-settings-section': lazy(() => adminSettings().then((m) => m.AdminSettingsSection)),
  'a-stats': lazy(() => import('./admin/Stats').then((m) => m.AdminStats)),
  'a-finance': lazy(() => adminFinance().then((m) => m.AdminFinance)),
  'a-finance-cats': lazy(() => adminFinance().then((m) => m.AdminFinanceCategories)),
};

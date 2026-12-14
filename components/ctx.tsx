'use client';
import { createContext, useContext } from 'react';
import type { Bootstrap, CarClassKey, Role, Service, Settings } from '@/lib/shared/types';

export interface AppCtx {
  data: Bootstrap;
  settings: Settings;
  services: Service[];
  role: Role;
  isStaff: boolean;
  isAdmin: boolean;
  isOwner: boolean;
  carClass: CarClassKey;
  setCarClass: (c: CarClassKey) => void;
  category: string;
  setCategory: (c: string) => void;
  reload: () => Promise<unknown>;
  colors: { accent: string; ink: string };
}

export const AppContext = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const v = useContext(AppContext);
  if (!v) throw new Error("Ilova konteksti yo'q");
  return v;
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Egasi',
  admin: 'Administrator',
  master: 'Usta',
  client: 'Mijoz',
};

"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import { dictFor, type Dict } from "@/i18n/dict";

export type Me = {
  user: { id: string; email: string; name: string | null; role: "owner" | "tech" | "super_admin"; businessId: string | null };
  business: null | {
    id: string; name: string; trade: string; country: string; currency: string; locale: "en" | "ar"; taxRate: number; defaultMarginPct: number;
    laborRate: number; depositPct: number; quoteValidDays: number; phone: string | null; email: string | null; address: string | null;
    licenseNo: string | null; terms: string | null; bankDetails: string | null; paymentProvider: string; stripeConnected: boolean;
    stripeChargesEnabled: boolean; tapConnected: boolean; timezone: string; followupsEnabled: boolean; followupChannels: string[];
    quoteFollowupDays: number[]; invoiceReminderDays: number[];
    subscription: { plan: string; status: string; trialEndsAt: string | null; currentPeriodEnd: string | null; locked: boolean; managedByPaddle: boolean };
  };
};

type Ctx = { locale: Locale; t: Dict; me: Me | null; reload: () => void };
const C = createContext<Ctx | null>(null);

export function AppProvider({ locale, me, reload, children }: { locale: Locale; me: Me | null; reload: () => void; children: ReactNode }) {
  return <C.Provider value={{ locale, t: dictFor(locale), me, reload }}>{children}</C.Provider>;
}

export function useAppCtx() {
  const v = useContext(C);
  if (!v) throw new Error("useAppCtx outside AppProvider");
  return v;
}

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Building2, ClipboardList, CreditCard, FileText, Gift, Hammer, Headset, HandCoins, Home, LogOut, Mic, Package, Settings, Users, Wallet } from "lucide-react";
import { get, post } from "@/lib/api";
import { cn } from "@/lib/cn";
import { fill } from "@/i18n/dict";
import { AppProvider, type Me } from "@/components/app-context";
import { Skeleton, buttonClass } from "@/components/ui";
import { useLocaleDict } from "@/components/use-locale";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { locale, t } = useLocaleDict();
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [daysLeft, setDaysLeft] = useState<number | null>(null);

  const load = useCallback(async () => {
    const r = await get<Me>("me");
    if (!r.ok) return router.replace(`/${locale}/login`);
    if (!r.data.business && r.data.user.role !== "super_admin") return router.replace(`/${locale}/onboarding`);
    setMe(r.data);
    if (!r.data.business && r.data.user.role === "super_admin" && window.location.pathname === `/${locale}/dashboard`) router.replace(`/${locale}/dashboard/admin/referrals`);
    const s = r.data.business?.subscription;
    setDaysLeft(s?.status === "trialing" && s.trialEndsAt ? Math.max(0, Math.ceil((new Date(s.trialEndsAt).getTime() - Date.now()) / 86_400_000)) : null);
  }, [locale, router]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request
  useEffect(() => { load(); }, [load]);

  const n = t.app.nav;
  const base = `/${locale}/dashboard`;
  const owner = me?.user.role === "owner";
  const a = t.admin.nav;
  type Item = { href: string; label: string; icon: typeof Home; exact?: boolean };
  const adminItems: Item[] = me?.user.role === "super_admin" ? [
    { href: `${base}/admin/referrals`, label: a.referrals, icon: Gift },
    { href: `${base}/admin/call-centers`, label: a.callCenters, icon: Headset },
    { href: `${base}/admin/payouts`, label: a.payouts, icon: HandCoins },
    { href: `${base}/admin/businesses`, label: a.businesses, icon: Building2 },
  ] : [];
  const items: Item[] = !me?.business ? adminItems : [
    { href: base, label: n.home, icon: Home, exact: true },
    { href: `${base}/quotes/new`, label: n.newQuote, icon: Mic, exact: true },
    { href: `${base}/quotes`, label: n.quotes, icon: ClipboardList },
    { href: `${base}/jobs`, label: n.jobs, icon: Hammer },
    { href: `${base}/invoices`, label: n.invoices, icon: FileText },
    { href: `${base}/clients`, label: n.clients, icon: Users },
    { href: `${base}/price-book`, label: n.priceBook, icon: Package },
    { href: `${base}/payments`, label: n.payments, icon: Wallet },
    ...(owner ? [{ href: `${base}/settings`, label: n.settings, icon: Settings }, { href: `${base}/billing`, label: n.billing, icon: CreditCard }] : []),
    { href: `${base}/referrals`, label: n.refer, icon: Gift },
    ...adminItems,
  ];
  const active = (h: string, exact?: boolean) => (exact ? pathname === h : pathname === h || (pathname.startsWith(h + "/") && !pathname.startsWith(`${base}/quotes/new`)));
  const sub = me?.business?.subscription;

  async function signOut() {
    await post("auth/logout");
    router.push(`/${locale}/login`);
  }

  return (
    <AppProvider locale={locale} me={me} reload={load}>
      <div className="flex min-h-screen flex-col bg-ivory lg:flex-row">
        <aside className="shrink-0 bg-primary-dark text-white lg:sticky lg:top-0 lg:h-screen lg:w-60">
          <div className="flex items-center justify-between gap-2 px-4 py-4 lg:flex-col lg:items-start">
            <Link href={base} className="flex items-center gap-2 text-lg font-bold">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent"><ClipboardList aria-hidden="true" className="h-4 w-4" /></span>{t.meta.name}
            </Link>
            {me?.business ? <p className="truncate text-xs text-white/60 lg:mt-1">{me.business.name} · {t.trades[me.business.trade as keyof typeof t.trades]}</p> : null}
          </div>
          {/* Small screens: a scrolling row, not a pop-up drawer, so nothing can be left covering the page. */}
          <nav aria-label="App" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible">
            {items.map((it) => (
              <Link key={it.href} href={it.href} aria-current={active(it.href, it.exact) ? "page" : undefined}
                className={cn("flex min-h-10 shrink-0 items-center gap-3 rounded-xl px-3 text-sm font-medium",
                  active(it.href, it.exact) ? "bg-white text-primary-dark" : "text-white/80 hover:bg-white/10 hover:text-white")}>
                <it.icon aria-hidden="true" className="h-4.5 w-4.5" />{it.label}
              </Link>
            ))}
            <button type="button" onClick={signOut} className="flex min-h-10 shrink-0 items-center gap-3 rounded-xl px-3 text-sm font-medium text-white/70 hover:bg-white/10 lg:mt-4">
              <LogOut aria-hidden="true" className="h-4.5 w-4.5 rtl:-scale-x-100" />{n.signOut}
            </button>
          </nav>
        </aside>
        <main id="main" className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-6xl flex-col gap-6">
            {sub?.locked ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning">
                <span className="font-medium">{t.app.locked}</span>
                {owner ? <Link href={`${base}/billing`} className={buttonClass("accent", "sm")}>{t.app.choosePlan}</Link> : null}
              </div>
            ) : daysLeft !== null ? <p className="text-xs text-muted">{fill(t.app.trialLeft, { days: daysLeft })}</p> : null}
            {me ? children : <Skeleton className="h-96 w-full" />}
          </div>
        </main>
      </div>
    </AppProvider>
  );
}

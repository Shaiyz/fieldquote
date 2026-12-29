"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Copy, PlayCircle } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { dictFor, fill } from "@/i18n/dict";
import { date, money } from "@/lib/format";
import { pub } from "@/components/public-kit";
import { Badge, Card, Notice, Skeleton, buttonClass, useToast } from "@/components/ui";
import type { Balance, Payout, ReferredBusiness, Referrer } from "@/lib/types";

type Data = { callCenter: { name: string; commissionPct: number; months: number; holdDays: number }; balance: Balance; agents: Referrer[];
  businesses: Omit<ReferredBusiness, "id">[]; payouts: Payout[] };

/** Read-only dashboard for a call center: its agents, their links, referred companies and money. Opened from a private link. */
export default function PartnerPortal() {
  const { token } = useParams<{ token: string }>();
  const toast = useToast();
  const [locale, setLocale] = useState<Locale>("en");
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState(false);
  const t = dictFor(locale);
  const p = t.partner;
  useEffect(() => { pub<Data>(`partners/${token}`).then((r) => (r.ok ? setD(r.data) : setErr(true))); }, [token]);
  useEffect(() => { document.documentElement.lang = locale; document.documentElement.dir = locale === "ar" ? "rtl" : "ltr"; }, [locale]);
  if (!d) return <main className="mx-auto max-w-4xl p-4">{err ? <Notice tone="error">404</Notice> : <Skeleton className="h-96 w-full" />}</main>;
  const m = (v: number) => money(v, "USD", locale);
  return (
    <>
      <header className="bg-primary-dark text-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-4">
          <p className="text-lg font-bold">{fill(p.title, { name: d.callCenter.name })}</p>
          <div className="flex gap-2">
            <Link href={`/${locale}/demo`} target="_blank" className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-sm"><PlayCircle className="h-4 w-4" />{t.demo.open}</Link>
            <button type="button" className="rounded-full bg-white/10 px-3 py-2 text-sm" onClick={() => setLocale(locale === "ar" ? "en" : "ar")}>{locale === "ar" ? "English" : "العربية"}</button>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-6">
        <p className="text-sm text-muted">{fill(p.intro, { pct: d.callCenter.commissionPct, months: d.callCenter.months })} {fill(t.refer.holdNote, { days: d.callCenter.holdDays })}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {([[t.refer.available, d.balance.available], [t.refer.held, d.balance.held], [t.refer.paid, d.balance.paid], [t.refer.earned, d.balance.earned]] as const).map(([k, v]) => (
            <Card key={k} className="p-4"><p className="text-xs text-muted">{k}</p><p dir="ltr" className="mt-1 text-xl font-bold text-ink">{m(v)}</p></Card>))}
        </div>
        <Card className="p-5">
          <h2 className="font-semibold text-ink">{p.agents}</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {d.agents.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span><b>{a.name}</b> <span dir="ltr" className="font-mono text-xs text-muted">{a.code}</span>
                  <span className="block text-xs text-muted">{p.referred}: {a.referred ?? 0} · {p.paying}: {a.paying ?? 0} · {p.earned}: {m(a.earned ?? 0)}</span></span>
                <span className="flex items-center gap-2"><Badge>{a.effective.pct}%</Badge>
                  <button type="button" className={buttonClass("secondary", "sm")} onClick={async () => { await navigator.clipboard.writeText(a.link!); toast(t.common.copied, "success"); }}>
                    <Copy className="h-4 w-4" />{p.link}</button></span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold text-ink">{p.companies}</h2>
          {d.businesses.length === 0 ? <p className="mt-2 text-sm text-muted">{t.refer.noneReferred}</p> : (
            <ul className="mt-3 divide-y divide-line text-sm">{d.businesses.map((b, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-2.5"><span><b>{b.name}</b> <span className="text-muted">· {b.referrer} · {date(b.referredAt, locale)}</span></span>
                <span className="flex items-center gap-2"><Badge tone={b.status === "active" ? "success" : "neutral"}>{b.plan} · {b.status}</Badge><b dir="ltr">{m(b.earned)}</b></span></li>))}</ul>
          )}
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold text-ink">{p.payouts}</h2>
          {d.payouts.length === 0 ? <p className="mt-2 text-sm text-muted">{t.admin.noPayouts}</p> : (
            <ul className="mt-3 divide-y divide-line text-sm">{d.payouts.map((x) => <li key={x.id} className="flex justify-between gap-2 py-2.5">
              <span>{date(x.paidAt, locale)} · {t.admin.methods[x.method]}{x.reference ? ` · ${x.reference}` : ""}</span><b dir="ltr">{m(x.amount)}</b></li>)}</ul>
          )}
        </Card>
        <p className="py-6 text-center text-xs text-muted">{t.pub.poweredBy}</p>
      </main>
    </>
  );
}

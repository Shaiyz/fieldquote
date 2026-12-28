"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { get, post } from "@/lib/api";
import { cn } from "@/lib/cn";
import { date } from "@/lib/format";
import { fill } from "@/i18n/dict";
import { loadPaddle } from "@/lib/paddle";
import { useAppCtx } from "@/components/app-context";
import { Badge, Card, Notice, PageHeader, Skeleton, buttonClass, useToast } from "@/components/ui";

type B = { subscription: { plan: string; status: string; trialEndsAt: string | null; currentPeriodEnd: string | null; locked: boolean; managedByPaddle: boolean };
  plans: { code: string; name: string; monthly: number; yearly: number; seats: number }[];
  paddle: { enabled: boolean; environment: string; clientToken: string | null } };

export default function Billing() {
  const { t, locale, reload } = useAppCtx();
  const bt = t.billing;
  const toast = useToast();
  const [b, setB] = useState<B | null>(null);
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  const load = () => get<B>("billing").then((r) => r.ok && setB(r.data));
  useEffect(() => { load(); }, []);
  if (!b) return <Skeleton className="h-96 w-full" />;
  const s = b.subscription;
  const names = Object.fromEntries(t.landing.plans.map((p) => [p.code, p.name]));

  async function choose(plan: string) {
    const r = await post<{ transactionId?: string; changed?: boolean }>("billing/checkout", { plan, cycle });
    if (!r.ok) return toast(r.code === "billing_not_configured" ? bt.soon : t.common.failed, "error");
    if (r.data.changed) { toast(bt.changed, "success"); setTimeout(() => { load(); reload(); }, 3000); return; }
    const P = await loadPaddle(b!.paddle.environment as "sandbox" | "production", b!.paddle.clientToken!, (name) => {
      if (name === "checkout.completed") { toast(bt.thanks, "success"); [3000, 8000].forEach((ms) => setTimeout(() => { load(); reload(); }, ms)); }
    });
    P.Checkout.open({ transactionId: r.data.transactionId!, settings: { displayMode: "overlay", variant: "one-page", locale,
      allowedPaymentMethods: ["card", "apple_pay", "google_pay"] } });
  }

  return (
    <>
      <PageHeader title={bt.title} />
      <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div><p className="text-xs text-muted">{bt.current}</p><p className="text-xl font-bold">{names[s.plan] ?? s.plan} <Badge tone={s.locked ? "error" : "success"}>{s.status}</Badge></p>
          {s.status === "trialing" && s.trialEndsAt ? <p className="text-sm text-muted">{fill(bt.trial, { date: date(s.trialEndsAt, locale) })}</p> : null}</div>
        {s.managedByPaddle ? <button type="button" className={buttonClass("secondary")} onClick={async () => { const r = await post<{ url: string }>("billing/portal"); if (r.ok) window.open(r.data.url, "_blank", "noopener"); }}>{bt.manage}</button> : null}
      </Card>
      {!b.paddle.enabled ? <Notice tone="warning">{bt.soon}</Notice> : null}
      <div className="flex gap-2">{(["monthly", "yearly"] as const).map((c) => <button key={c} type="button" aria-pressed={cycle === c} onClick={() => setCycle(c)} className={buttonClass(cycle === c ? "primary" : "secondary", "sm")}>{bt[c]}</button>)}</div>
      <div className="grid gap-4 md:grid-cols-3">
        {b.plans.map((p) => (
          <Card key={p.code} className={cn("flex flex-col gap-4 p-6", p.code === "team" && "border-primary ring-1 ring-primary")}>
            <div><h2 className="text-lg font-bold">{names[p.code]}</h2>
              <p className="mt-2 text-3xl font-bold" dir="ltr">${cycle === "monthly" ? p.monthly : p.yearly}<span className="text-sm font-normal text-muted"> {cycle === "monthly" ? t.landing.perMonth : `/ ${bt.yearly}`}</span></p>
              <p className="text-sm text-primary">{t.landing.plans.find((x) => x.code === p.code)?.seats}</p></div>
            <ul className="flex flex-col gap-1.5 text-sm">{t.landing.features.slice(0, 5).map((f) => <li key={f.title} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-success" />{f.title}</li>)}</ul>
            <button type="button" disabled={!b.paddle.enabled || (s.plan === p.code && !s.locked && s.status === "active")} onClick={() => choose(p.code)}
              className={buttonClass(p.code === "team" ? "accent" : "secondary", "md", "mt-auto")}>{fill(bt.choose, { plan: names[p.code] })}</button>
          </Card>
        ))}
      </div>
    </>
  );
}

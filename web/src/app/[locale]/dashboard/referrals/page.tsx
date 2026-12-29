"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Copy, MessageCircle, PlayCircle } from "lucide-react";
import { get, post } from "@/lib/api";
import { date, money } from "@/lib/format";
import { fill } from "@/i18n/dict";
import { useAppCtx } from "@/components/app-context";
import { Badge, Card, Field, Notice, PageHeader, Skeleton, Textarea, buttonClass, useToast } from "@/components/ui";
import type { Commission, Payout, ReferredBusiness, Referrer } from "@/lib/types";

type Data = { enabled: boolean; holdDays: number; referrer: Referrer & { link: string; code: string }; businesses: ReferredBusiness[]; commissions: Commission[]; payouts: Payout[] };
const TONE = { available: "success", held: "warning", paid: "info", void: "neutral" } as const;

export default function Referrals() {
  const { t, locale } = useAppCtx();
  const r = t.refer;
  const toast = useToast();
  const [d, setD] = useState<Data | null>(null);
  const [details, setDetails] = useState("");
  const load = useCallback(async () => {
    const x = await get<Data>("referrals/me");
    if (x.ok) { setD(x.data); setDetails(x.data.referrer.payoutDetails ?? ""); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request
  useEffect(() => { load(); }, [load]);
  if (!d) return <Skeleton className="h-96 w-full" />;
  const ref = d.referrer;
  const bal = ref.balance!;
  const m = (v: number) => money(v, "USD", locale);
  const share = `https://wa.me/?text=${encodeURIComponent(fill(r.shareText, { link: ref.link }))}`;

  return (
    <>
      <PageHeader title={r.title} intro={fill(r.intro, { pct: ref.effective.pct, months: ref.effective.months })}
        actions={<Link href={`/${locale}/demo`} target="_blank" className={buttonClass("secondary")}><PlayCircle className="h-4 w-4" />{t.demo.open}</Link>} />
      {!d.enabled ? <Notice tone="warning">{r.off}</Notice> : null}
      <Card className="flex flex-col gap-4 p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium text-ink">{r.yourLink}</p>
            <p dir="ltr" className="break-all rounded-xl bg-ivory px-3 py-2.5 font-mono text-sm">{ref.link}</p>
            <p className="text-xs text-muted">{r.yourCode}: <b dir="ltr" className="font-mono text-ink">{ref.code}</b></p>
          </div>
          <div className="flex flex-wrap items-start gap-2 sm:flex-col">
            <button type="button" className={buttonClass("primary")} onClick={async () => { await navigator.clipboard.writeText(ref.link); toast(t.common.copied); }}>
              <Copy className="h-4 w-4" />{t.common.copy}</button>
            <a href={share} target="_blank" rel="noreferrer" className={buttonClass("accent")}><MessageCircle className="h-4 w-4" />{r.share}</a>
          </div>
        </div>
      </Card>
      <div className="grid gap-3 sm:grid-cols-4">
        {([[r.available, bal.available, "text-success"], [r.held, bal.held, "text-warning"], [r.paid, bal.paid, "text-primary"], [r.earned, bal.earned, "text-ink"]] as const).map(([k, v, c]) => (
          <Card key={k} className="p-4"><p className="text-xs text-muted">{k}</p><p dir="ltr" className={`mt-1 text-2xl font-bold ${c}`}>{m(v)}</p></Card>
        ))}
      </div>
      <p className="-mt-3 text-xs text-muted">{fill(r.holdNote, { days: d.holdDays })}</p>

      <Card className="p-5">
        <h2 className="font-semibold text-ink">{r.referred}</h2>
        {d.businesses.length === 0 ? <p className="mt-2 text-sm text-muted">{r.noneReferred}</p> : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {d.businesses.map((b, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span><b className="text-ink">{b.name}</b> <span className="text-muted">· {t.trades[b.trade as keyof typeof t.trades]} · {fill(r.joined, { date: date(b.referredAt, locale) })}</span></span>
                <span className="flex items-center gap-2"><Badge tone={b.status === "active" ? "success" : b.status === "trialing" ? "info" : "neutral"}>{b.plan} · {b.status}</Badge>
                  <b dir="ltr">{m(b.earned)}</b></span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold text-ink">{r.earnings}</h2>
        {d.commissions.length === 0 ? <p className="mt-2 text-sm text-muted">{r.noEarnings}</p> : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {d.commissions.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>{c.business} <span className="text-muted">· {r.kinds[c.kind]} · {date(c.earnedAt, locale)}{c.kind !== "manual" ? ` · ${c.pct}%` : ""}</span></span>
                <span className="flex items-center gap-2"><Badge tone={TONE[c.status]}>{r.statuses[c.status]}</Badge><b dir="ltr">{m(c.amount)}</b></span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="font-semibold text-ink">{r.payoutDetails}</h2>
          <Field label={r.payoutDetails} hint={r.payoutHint}>{(id) => <Textarea id={id} value={details} maxLength={1000} onChange={(e) => setDetails(e.target.value)} />}</Field>
          <button type="button" className={buttonClass("primary", "md", "self-start")} onClick={async () => {
            const x = await post<Data>("referrals/me", { payoutDetails: details }); if (x.ok) { setD(x.data); toast(t.common.saved); } else toast(t.common.failed); }}>{t.common.save}</button>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold text-ink">{r.payouts}</h2>
          {d.payouts.length === 0 ? <p className="mt-2 text-sm text-muted">{t.admin.noPayouts}</p> : (
            <ul className="mt-3 divide-y divide-line text-sm">
              {d.payouts.map((p) => <li key={p.id} className="flex justify-between gap-2 py-2.5"><span>{date(p.paidAt, locale)} · {t.admin.methods[p.method]}{p.reference ? ` · ${p.reference}` : ""}</span><b dir="ltr">{m(p.amount)}</b></li>)}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

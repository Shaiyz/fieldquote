"use client";

import { useCallback, useEffect, useState } from "react";
import { get } from "@/lib/api";
import { date, money } from "@/lib/format";
import { useAppCtx } from "@/components/app-context";
import { CommissionList, PayDialog } from "@/components/admin-kit";
import { Badge, Card, PageHeader, Select, Skeleton, buttonClass } from "@/components/ui";
import type { Commission, Payout } from "@/lib/types";

type Owed = { callCenterId: string | null; referrerId: string | null; name: string; kind: "call_center" | "user"; payoutDetails: string | null; available: number; held: number };

export default function Payouts() {
  const { t, locale } = useAppCtx();
  const a = t.admin;
  const [d, setD] = useState<{ owed: Owed[]; payouts: Payout[] } | null>(null);
  const [status, setStatus] = useState("all");
  const [lines, setLines] = useState<Commission[] | null>(null);
  const [pay, setPay] = useState<Owed | null>(null);
  const load = useCallback(() => get<{ owed: Owed[]; payouts: Payout[] }>("admin/payouts").then((r) => r.ok && setD(r.data)), []);
  const loadLines = useCallback(() => get<{ commissions: Commission[] }>(`admin/commissions?status=${status}`).then((r) => r.ok && setLines(r.data.commissions)), [status]);
   
  useEffect(() => { load(); }, [load]);
   
  useEffect(() => { loadLines(); }, [loadLines]);
  if (!d) return <Skeleton className="h-96 w-full" />;
  const m = (v: number) => money(v, "USD", locale);
  return (
    <>
      <PageHeader title={a.nav.payouts} />
      <Card className="p-5">
        <h2 className="font-semibold text-ink">{a.owed}</h2>
        {d.owed.length === 0 ? <p className="mt-2 text-sm text-muted">{a.nothingOwed}</p> : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {d.owed.map((o) => (
              <li key={(o.callCenterId ?? "") + (o.referrerId ?? "")} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span><b className="text-ink">{o.name}</b> <Badge>{o.kind === "call_center" ? a.nav.callCenters : a.kindUser}</Badge>
                  <span className="block text-xs text-muted">{t.refer.held}: {m(o.held)}</span></span>
                <span className="flex items-center gap-3"><b dir="ltr" className="text-success">{m(o.available)}</b>
                  <button type="button" disabled={o.available <= 0} className={buttonClass("accent", "sm")} onClick={() => setPay(o)}>{a.payNow}</button></span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-ink">{a.commissions}</h2>
          <Select aria-label={a.commissions} value={status} onChange={(e) => setStatus(e.target.value)} className="w-40"
            options={[{ value: "all", label: a.kindAll }, ...(["available", "held", "paid", "void"] as const).map((s) => ({ value: s, label: t.refer.statuses[s] }))]} /></div>
        {!lines ? <Skeleton className="mt-3 h-32 w-full" /> : <CommissionList rows={lines} onChange={() => { loadLines(); load(); }} />}
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold text-ink">{a.history}</h2>
        {d.payouts.length === 0 ? <p className="mt-2 text-sm text-muted">{a.noPayouts}</p> : (
          <ul className="mt-3 divide-y divide-line text-sm">{d.payouts.map((p) => (
            <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2.5"><span><b>{p.payee}</b> <span className="text-muted">· {date(p.paidAt, locale)} · {a.methods[p.method]}{p.reference ? ` · ${p.reference}` : ""}</span></span>
              <b dir="ltr">{m(p.amount)}</b></li>))}</ul>
        )}
      </Card>
      {pay ? <PayDialog payee={pay} onClose={() => setPay(null)} onDone={() => { setPay(null); load(); loadLines(); }} /> : null}
    </>
  );
}

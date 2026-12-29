"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Copy, Plus } from "lucide-react";
import { get, post } from "@/lib/api";
import { date, money } from "@/lib/format";
import { useAppCtx } from "@/components/app-context";
import { BalanceCards, CommissionList, PayDialog, RateDialog } from "@/components/admin-kit";
import { Badge, Card, Checkbox, Dialog, Field, Input, Notice, PageHeader, Skeleton, Textarea, buttonClass, useToast } from "@/components/ui";
import type { CallCenter, Commission, Payout, ReferredBusiness, Referrer } from "@/lib/types";

type Data = { callCenter: CallCenter; agents: Referrer[]; businesses: ReferredBusiness[]; commissions: Commission[]; payouts: Payout[] };

export default function CallCenterDetail() {
  const { id } = useParams<{ id: string }>();
  const { t, locale } = useAppCtx();
  const a = t.admin;
  const toast = useToast();
  const [d, setD] = useState<Data | null>(null);
  const [agentOpen, setAgentOpen] = useState(false);
  const [edit, setEdit] = useState<Referrer | null>(null);
  const [pay, setPay] = useState(false);
  const [f, setF] = useState<{ commissionPct: string; months: string; payoutDetails: string; notes: string; active: boolean } | null>(null);
  const load = useCallback(async () => {
    const r = await get<Data>(`admin/call-centers/${id}`);
    if (r.ok) {
      setD(r.data);
      const c = r.data.callCenter;
      setF({ commissionPct: String(c.commissionPct), months: c.months?.toString() ?? "", payoutDetails: c.payoutDetails ?? "", notes: c.notes ?? "", active: c.active });
    }
  }, [id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request
  useEffect(() => { load(); }, [load]);
  if (!d || !f) return <Skeleton className="h-96 w-full" />;
  const c = d.callCenter;
  const m = (v: number) => money(v, "USD", locale);
  const copy = async (s: string) => { await navigator.clipboard.writeText(s); toast(t.common.copied, "success"); };

  return (
    <>
      <Link href={`/${locale}/dashboard/admin/call-centers`} className="flex items-center gap-1 text-sm text-muted"><ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />{a.centers}</Link>
      <PageHeader title={c.name} intro={[c.contactName, c.email, c.phone].filter(Boolean).join(" · ")}
        actions={c.balance.available > 0 ? <button type="button" className={buttonClass("accent")} onClick={() => setPay(true)}>{a.payNow}</button> : null} />
      <BalanceCards b={c.balance} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-4 p-5">
          <h2 className="font-semibold text-ink">{a.settings}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={a.centerPct}>{(i) => <Input id={i} type="number" min={0} max={100} step="0.5" dir="ltr" value={f.commissionPct} onChange={(e) => setF({ ...f, commissionPct: e.target.value })} />}</Field>
            <Field label={a.centerMonths}>{(i) => <Input id={i} type="number" min={1} max={120} dir="ltr" value={f.months} onChange={(e) => setF({ ...f, months: e.target.value })} />}</Field>
          </div>
          <Field label={a.payoutDetails}>{(i) => <Textarea id={i} value={f.payoutDetails} onChange={(e) => setF({ ...f, payoutDetails: e.target.value })} />}</Field>
          <Field label={a.notes}>{(i) => <Textarea id={i} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />}</Field>
          <Checkbox checked={f.active} onChange={(v) => setF({ ...f, active: v })} label={a.active} />
          <p className="text-xs text-muted">{a.rateHint}</p>
          <button type="button" className={buttonClass("primary", "md", "self-start")} onClick={async () => {
            const r = await post(`admin/call-centers/${id}`, { commissionPct: Number(f.commissionPct), months: f.months ? Number(f.months) : null, clearMonths: !f.months,
              payoutDetails: f.payoutDetails, notes: f.notes, active: f.active });
            if (r.ok) { toast(t.common.saved, "success"); load(); } else toast(t.common.failed, "error"); }}>{t.common.save}</button>
        </Card>
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="font-semibold text-ink">{a.portal}</h2>
          <p className="text-sm text-muted">{a.portalHint}</p>
          <p dir="ltr" className="break-all rounded-xl bg-ivory px-3 py-2.5 font-mono text-xs">{c.portalUrl}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={buttonClass("secondary", "sm")} onClick={() => copy(c.portalUrl)}><Copy className="h-4 w-4" />{t.common.copy}</button>
            <a href={c.portalUrl} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm")}>{t.common.open}</a>
            <button type="button" className={buttonClass("ghost", "sm")} onClick={async () => { if ((await post(`admin/call-centers/${id}/portal-link`)).ok) load(); }}>{a.newPortal}</button>
          </div>
          <Link href={`/${locale}/demo`} target="_blank" className="text-sm font-medium text-primary underline">{t.demo.open}</Link>
        </Card>
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-2"><h2 className="font-semibold text-ink">{a.agents}</h2>
          <button type="button" className={buttonClass("primary", "sm")} onClick={() => setAgentOpen(true)}><Plus className="h-4 w-4" />{a.addAgent}</button></div>
        {d.agents.length === 0 ? <p className="mt-2 text-sm text-muted">{a.noAgents}</p> : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {d.agents.map((ag) => (
              <li key={ag.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span><b className="text-ink">{ag.name}</b> <span dir="ltr" className="font-mono text-xs text-muted">{ag.code}</span>
                  {!ag.active ? <Badge tone="error" className="ms-1">{a.inactive}</Badge> : null}
                  <span className="block text-xs text-muted">{ag.referred ?? 0} {a.cols.referred} · {m(ag.earned ?? 0)}</span></span>
                <span className="flex flex-wrap items-center gap-2">
                  <Badge tone={ag.effective.source === "referrer" ? "accent" : "neutral"}>{ag.effective.pct}% · {a.source[ag.effective.source]}</Badge>
                  <button type="button" className={buttonClass("ghost", "sm")} onClick={() => copy(ag.link!)}><Copy className="h-4 w-4" /></button>
                  <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setEdit(ag)}>{a.editRate}</button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold text-ink">{a.referredCompanies}</h2>
        {d.businesses.length === 0 ? <p className="mt-2 text-sm text-muted">{t.refer.noneReferred}</p> : (
          <ul className="mt-3 divide-y divide-line text-sm">{d.businesses.map((b) => (
            <li key={b.id} className="flex flex-wrap justify-between gap-2 py-2.5"><span><b>{b.name}</b> <span className="text-muted">· {b.referrer} · {date(b.referredAt, locale)}</span></span>
              <span className="flex items-center gap-2"><Badge tone={b.status === "active" ? "success" : "neutral"}>{b.plan} · {b.status}</Badge><b dir="ltr">{m(b.earned)}</b></span></li>))}</ul>
        )}
      </Card>
      <Card className="p-5"><h2 className="font-semibold text-ink">{a.commissions}</h2><CommissionList rows={d.commissions} onChange={load} /></Card>
      <Card className="p-5"><h2 className="font-semibold text-ink">{a.history}</h2>
        {d.payouts.length === 0 ? <p className="mt-2 text-sm text-muted">{a.noPayouts}</p> : (
          <ul className="mt-3 divide-y divide-line text-sm">{d.payouts.map((p) => <li key={p.id} className="flex justify-between gap-2 py-2.5">
            <span>{date(p.paidAt, locale)} · {a.methods[p.method]}{p.reference ? ` · ${p.reference}` : ""}</span><b dir="ltr">{m(p.amount)}</b></li>)}</ul>
        )}
      </Card>

      {agentOpen ? <AgentDialog centerId={id} onClose={() => setAgentOpen(false)} onSaved={() => { setAgentOpen(false); load(); }} /> : null}
      {edit ? <RateDialog person={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} /> : null}
      {pay ? <PayDialog payee={{ name: c.name, available: c.balance.available, callCenterId: c.id, payoutDetails: c.payoutDetails }} onClose={() => setPay(false)}
        onDone={() => { setPay(false); load(); }} /> : null}
    </>
  );
}

function AgentDialog({ centerId, onClose, onSaved }: { centerId: string; onClose: () => void; onSaved: () => void }) {
  const { t } = useAppCtx();
  const a = t.admin;
  const [f, setF] = useState({ name: "", email: "", phone: "", code: "", commissionPct: "" });
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog open onClose={onClose} title={a.addAgent}>
      <form className="grid gap-4" onSubmit={async (e) => {
        e.preventDefault();
        const r = await post(`admin/call-centers/${centerId}/agents`, { name: f.name, email: f.email || null, phone: f.phone || null, code: f.code || null,
          commissionPct: f.commissionPct ? Number(f.commissionPct) : null });
        if (r.ok) onSaved(); else setErr(a.errors[r.code] ?? t.common.failed);
      }}>
        <Field label={a.agentName}>{(i) => <Input id={i} required minLength={2} value={f.name} onChange={set("name")} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={a.email}>{(i) => <Input id={i} type="email" dir="ltr" value={f.email} onChange={set("email")} />}</Field>
          <Field label={a.phone}>{(i) => <Input id={i} type="tel" dir="ltr" value={f.phone} onChange={set("phone")} />}</Field>
          <Field label={a.customCode}>{(i) => <Input id={i} dir="ltr" maxLength={12} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />}</Field>
          <Field label={a.agentPct}>{(i) => <Input id={i} type="number" min={0} max={100} step="0.5" dir="ltr" value={f.commissionPct} onChange={set("commissionPct")} />}</Field>
        </div>
        {err ? <Notice tone="error">{err}</Notice> : null}
        <button className={buttonClass("primary", "md", "justify-self-end")}>{t.common.save}</button>
      </form>
    </Dialog>
  );
}

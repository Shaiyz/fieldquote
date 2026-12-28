"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Copy, FileDown, Plus, Send, Trash2 } from "lucide-react";
import { fileUrl, get, post, upload } from "@/lib/api";
import { cn } from "@/lib/cn";
import { date, money } from "@/lib/format";
import { fill } from "@/i18n/dict";
import { useAppCtx } from "@/components/app-context";
import { Badge, Card, Field, Input, Notice, Select, Skeleton, Textarea, buttonClass, useToast } from "@/components/ui";
import { invoiceTone } from "@/components/tones";
import type { JobDetail, Kind } from "@/lib/types";

const EXP = ["material", "labor", "subcontract", "equipment", "other"] as const;

export default function JobPage() {
  const { id } = useParams<{ id: string }>();
  const { t, locale, me } = useAppCtx();
  const j = t.jobs;
  const toast = useToast();
  const [job, setJob] = useState<JobDetail | null>(null);
  const load = useCallback(async () => { const r = await get<JobDetail>(`jobs/${id}`); if (r.ok) setJob(r.data); }, [id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request
  useEffect(() => { load(); }, [load]);
  if (!job) return <Skeleton className="h-[32rem] w-full" />;
  const cur = job.currency;
  const m = (v: number) => money(v, cur, locale);
  const c = job.costing;
  const copy = (url?: string) => { if (url) { navigator.clipboard.writeText(url); toast(t.common.copied, "success"); } };
  const owner = me?.user.role === "owner";

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm text-muted">{job.number}</p>
          <h1 className="text-2xl font-bold text-ink">{job.title}</h1>
          <p className="text-sm text-muted">{job.client ? [job.client.name, job.client.phone, job.client.address].filter(Boolean).join(" · ") : ""}</p>
        </div>
        <div className="flex items-end gap-2">
          <Field label={j.status}>{(fid) => <Select id={fid} value={job.status} onChange={async (e) => { const r = await post<JobDetail>(`jobs/${job.id}/status`, { status: e.target.value }); if (r.ok) setJob(r.data); }}
            options={(["scheduled", "in_progress", "completed", "cancelled"] as const).map((s) => ({ value: s, label: t.status.job[s] }))} />}</Field>
          <Field label={j.scheduledFor}>{(fid) => <Input id={fid} type="date" defaultValue={job.scheduledFor ?? ""} onBlur={async (e) => {
            const r = await post<JobDetail>(`jobs/${job.id}/status`, { status: job.status, scheduledFor: e.target.value || null }); if (r.ok) setJob(r.data); }} />}</Field>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {([[j.contract, m(c.contract)], [j.budget, m(c.budgetCost)], [j.actual, m(c.actualCost)], [j.margin, `${c.marginPct}%`]] as const).map(([k, v], i) => (
          <Card key={k} className={cn("p-4", i === 3 && (c.overBudget ? "border-error/40" : "border-success/30"))}>
            <dt className="text-xs text-muted">{k}</dt><dd className={cn("mt-1 text-xl font-bold", i === 3 ? (c.overBudget ? "text-error" : "text-success") : "text-ink")} dir="ltr">{v}</dd>
            {i === 3 ? <dd className="text-xs text-muted">{j.quotedMargin} {c.quotedMarginPct}%{c.overBudget ? ` · ${j.overBudget}` : ""}</dd> : null}
            {i === 1 ? <dd className="text-xs text-muted">{j.remaining} <span dir="ltr">{m(c.remainingBudget)}</span></dd> : null}
          </Card>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="font-semibold text-ink">{fill(j.scope, { option: job.option ?? "" })}</h2>
          <ul className="divide-y divide-line text-sm">{job.scope.map((l) => (
            <li key={l.id} className="flex justify-between gap-3 py-2"><span>{l.name} <span className="text-muted">× {l.qty} {l.unit}</span></span><span dir="ltr">{m(l.total)}</span></li>
          ))}</ul>
        </Card>
        <Expenses job={job} onChange={setJob} />
      </div>

      <ChangeOrders job={job} onChange={setJob} copy={copy} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between gap-2"><h2 className="font-semibold text-ink">{j.invoices}</h2>
            <button type="button" className={buttonClass("primary", "sm")} onClick={async () => { const r = await post(`jobs/${job.id}/invoice`); if (!r.ok) return toast(t.editor.errors[r.code] ?? t.common.failed, "error"); load(); }}>{j.invoice}</button></div>
          {job.invoices.map((inv) => (
            <div key={inv.id} className="flex flex-col gap-2 rounded-2xl bg-ivory p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{inv.number} · <span dir="ltr">{m(inv.total)}</span></span>
                <Badge tone={invoiceTone(inv.status)}>{t.status.invoice[inv.status]}</Badge></div>
              <p className="text-muted">{t.invoices.paid} <span dir="ltr">{m(inv.paid)}</span> · {t.invoices.balance} <b className="text-ink" dir="ltr">{m(inv.balance)}</b></p>
              {inv.status !== "void" ? <div className="flex flex-wrap gap-2">
                <button type="button" className={buttonClass("accent", "sm")} onClick={async () => { const r = await post(`invoices/${inv.id}/send`, { channels: ["email", "sms"] }); if (r.ok) { toast(t.common.saved, "success"); load(); } }}><Send className="h-4 w-4 rtl:-scale-x-100" />{t.invoices.send}</button>
                <a href={fileUrl(`invoices/${inv.id}/pdf`)} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm")}><FileDown className="h-4 w-4" />PDF</a>
                {inv.status !== "draft" ? <button type="button" onClick={() => copy(inv.publicUrl)} className={buttonClass("ghost", "sm")}><Copy className="h-4 w-4" />{t.common.copy}</button> : null}
                {inv.status === "sent" || inv.status === "partially_paid" ? <button type="button" className={buttonClass("ghost", "sm")} onClick={async () => {
                  const r = await post(`invoices/${inv.id}/reminders`, { paused: !inv.remindersPaused }); if (r.ok) load(); }}>{inv.remindersPaused ? t.invoices.resumeReminders : t.invoices.pauseReminders}</button> : null}
              </div> : null}
              {inv.reminders?.length ? <p className="text-xs text-muted">{t.invoices.reminders}: {inv.reminders.map((r) => date(r.sentAt, locale)).join(" · ")}</p> : null}
            </div>
          ))}
        </Card>
        <Payments job={job} onChange={setJob} owner={owner} />
      </div>
    </>
  );
}

function Expenses({ job, onChange }: { job: JobDetail; onChange: (j: JobDetail) => void }) {
  const { t, locale } = useAppCtx();
  const j = t.jobs;
  const toast = useToast();
  const [f, setF] = useState({ kind: "material", description: "", amount: "", hours: "" });
  const [file, setFile] = useState<File | null>(null);
  return (
    <Card className="flex flex-col gap-3 p-5">
      <h2 className="font-semibold text-ink">{j.expenses}</h2>
      <form className="grid gap-2 sm:grid-cols-2" onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData();
        fd.set("kind", f.kind); fd.set("description", f.description); fd.set("amount", f.amount || "0");
        if (f.hours) fd.set("hours", f.hours);
        if (file) fd.set("receipt", file);
        const r = await upload<JobDetail>(`jobs/${job.id}/expenses`, fd);
        if (!r.ok) return toast(t.common.failed, "error");
        onChange(r.data); setF({ kind: f.kind, description: "", amount: "", hours: "" }); setFile(null);
      }}>
        <Select aria-label={t.editor.kind} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} options={EXP.map((k) => ({ value: k, label: j.expenseKinds[k] }))} />
        <Input required aria-label={j.description} placeholder={j.description} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <Input required aria-label={j.amount} placeholder={j.amount} type="number" step="0.01" min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
        <Input aria-label={j.hours} placeholder={`${j.hours} (${t.common.optional})`} type="number" step="0.25" min={0} value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} />
        <label className="text-sm text-primary">{j.receipt}: <input type="file" accept="image/*,application/pdf" capture="environment" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-xs text-muted" /></label>
        <button className={buttonClass("primary", "sm", "justify-self-end")}><Plus className="h-4 w-4" />{j.addExpense}</button>
      </form>
      <ul className="divide-y divide-line text-sm">
        {job.expenses.map((x) => (
          <li key={x.id} className="flex items-center justify-between gap-3 py-2">
            <span>{x.description} <span className="text-xs text-muted">· {j.expenseKinds[x.kind as keyof typeof j.expenseKinds]}{x.hours ? ` · ${x.hours} h` : ""} · {date(x.spentOn, locale)}</span>
              {x.hasReceipt ? <a className="ms-2 text-xs text-primary underline" target="_blank" rel="noreferrer" href={fileUrl(`jobs/${job.id}/expenses/${x.id}/receipt`)}>{j.receipt}</a> : null}</span>
            <span className="flex items-center gap-2"><span dir="ltr">{money(x.amount, job.currency, locale)}</span>
              <button type="button" aria-label={t.common.delete} onClick={async () => { const r = await post<JobDetail>(`jobs/${job.id}/expenses/${x.id}/delete`); if (r.ok) onChange(r.data); }}
                className="rounded-full p-1.5 text-muted hover:bg-error-soft hover:text-error"><Trash2 className="h-4 w-4" /></button></span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

type COLine = { name: string; qty: string; unit: string; unitPrice: string; unitCost: string; kind: Kind };
const blankLine = (): COLine => ({ name: "", qty: "1", unit: "ea", unitPrice: "", unitCost: "", kind: "material" });

function ChangeOrders({ job, onChange, copy }: { job: JobDetail; onChange: (j: JobDetail) => void; copy: (u?: string) => void }) {
  const { t, locale } = useAppCtx();
  const j = t.jobs;
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [reason, setReason] = useState("");
  const [lines, setLines] = useState<COLine[]>([blankLine()]);
  const closed = job.status === "completed" || job.status === "cancelled";
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between gap-2"><h2 className="font-semibold text-ink">{j.changeOrders}</h2>
        {!closed ? <button type="button" onClick={() => setOpen(!open)} className={buttonClass("secondary", "sm")}><Plus className="h-4 w-4" />{j.newCo}</button> : null}</div>
      {open ? (
        <form className="flex flex-col gap-3 rounded-2xl bg-ivory p-4" onSubmit={async (e) => {
          e.preventDefault();
          const r = await post<JobDetail>(`jobs/${job.id}/change-orders`, { title, reason: reason || null, lines: lines.filter((l) => l.name).map((l) => ({
            name: l.name, qty: Number(l.qty || 1), unit: l.unit || "ea", unitPrice: Number(l.unitPrice || 0), unitCost: Number(l.unitCost || 0), kind: l.kind })) });
          if (!r.ok) return toast(t.common.failed, "error");
          onChange(r.data); setOpen(false); setTitle(""); setReason(""); setLines([blankLine()]);
        }}>
          <Field label={j.coTitle}>{(id) => <Input id={id} required value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
          <Field label={j.coReason}>{(id) => <Textarea id={id} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
          <p className="text-sm font-medium">{j.coLines}</p>
          {lines.map((l, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[2fr_5rem_5rem_6rem_6rem]">
              <Input aria-label={t.editor.item} placeholder={t.editor.item} value={l.name} onChange={(e) => setLines(lines.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} />
              <Input aria-label={t.editor.qty} type="number" step="any" value={l.qty} onChange={(e) => setLines(lines.map((x, k) => (k === i ? { ...x, qty: e.target.value } : x)))} />
              <Input aria-label={t.editor.unit} value={l.unit} onChange={(e) => setLines(lines.map((x, k) => (k === i ? { ...x, unit: e.target.value } : x)))} />
              <Input aria-label={t.editor.price} placeholder={t.editor.price} type="number" step="0.01" value={l.unitPrice} onChange={(e) => setLines(lines.map((x, k) => (k === i ? { ...x, unitPrice: e.target.value } : x)))} />
              <Input aria-label={t.editor.cost} placeholder={t.editor.cost} type="number" step="0.01" value={l.unitCost} onChange={(e) => setLines(lines.map((x, k) => (k === i ? { ...x, unitCost: e.target.value } : x)))} />
            </div>
          ))}
          <div className="flex gap-2"><button type="button" onClick={() => setLines([...lines, blankLine()])} className={buttonClass("ghost", "sm")}><Plus className="h-4 w-4" />{t.editor.addLine}</button>
            <button className={buttonClass("primary", "sm", "ms-auto")}>{t.common.save}</button></div>
        </form>
      ) : null}
      {job.changeOrders.map((co) => (
        <div key={co.id} className="flex flex-col gap-2 rounded-2xl border border-line p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{co.number} · {co.title}</span>
            <span className="flex items-center gap-2"><b dir="ltr">{money(co.totals.total, job.currency, locale)}</b>
              <Badge tone={co.status === "approved" ? "success" : co.status === "sent" ? "info" : co.status === "declined" ? "error" : "neutral"}>{t.status.co[co.status]}</Badge></span></div>
          {co.reason ? <p className="text-muted">{co.reason}</p> : null}
          <ul className="text-muted">{co.lines.map((l, i) => <li key={i}>{l.name} × {l.qty} {l.unit} · <span dir="ltr">{money(l.total, job.currency, locale)}</span></li>)}</ul>
          {co.status === "draft" || co.status === "sent" ? <div className="flex gap-2">
            <button type="button" className={buttonClass("accent", "sm")} onClick={async () => { const r = await post<{ job: JobDetail }>(`change-orders/${co.id}/send`, { channels: ["sms", "email"] });
              if (!r.ok) return toast(t.common.failed, "error"); onChange(r.data.job); toast(t.common.saved, "success"); }}><Send className="h-4 w-4 rtl:-scale-x-100" />{j.sendCo}</button>
            <button type="button" onClick={() => copy(co.publicUrl)} className={buttonClass("ghost", "sm")}><Copy className="h-4 w-4" />{t.common.copy}</button></div> : null}
        </div>
      ))}
    </Card>
  );
}

function Payments({ job, onChange, owner }: { job: JobDetail; onChange: (j: JobDetail) => void; owner: boolean }) {
  const { t, locale } = useAppCtx();
  const j = t.jobs;
  const toast = useToast();
  const [f, setF] = useState({ amount: "", method: "bank_transfer", purpose: "balance" });
  return (
    <Card className="flex flex-col gap-3 p-5">
      <h2 className="font-semibold text-ink">{j.payments}</h2>
      <ul className="divide-y divide-line text-sm">
        {job.payments.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 py-2">
            <span>{j.purposes[p.purpose] ?? p.purpose} · {j.methods[p.method] ?? p.method} <span className="text-xs text-muted">{date(p.paidAt ?? p.createdAt, locale)}</span></span>
            <span className="flex items-center gap-2"><span dir="ltr">{money(p.amount, job.currency, locale)}</span>
              <Badge tone={p.status === "paid" ? "success" : "neutral"}>{t.status.payment[p.status as keyof typeof t.status.payment]}</Badge></span>
          </li>
        ))}
      </ul>
      {owner ? (
        <form className="grid gap-2 rounded-2xl bg-ivory p-3 sm:grid-cols-2" onSubmit={async (e) => {
          e.preventDefault();
          const r = await post<JobDetail>(`jobs/${job.id}/payments`, { amount: Number(f.amount), method: f.method, purpose: f.purpose });
          if (!r.ok) return toast(t.common.failed, "error");
          onChange(r.data); setF({ ...f, amount: "" });
        }}>
          <Input required aria-label={j.amount} placeholder={j.amount} type="number" step="0.01" min={0.01} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          <Select aria-label={j.method} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} options={["bank_transfer", "cash", "check"].map((x) => ({ value: x, label: j.methods[x] }))} />
          <Select aria-label="purpose" value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} options={["deposit", "balance", "change_order"].map((x) => ({ value: x, label: j.purposes[x] }))} />
          <button className={buttonClass("primary", "sm")}>{j.recordPayment}</button>
        </form>
      ) : null}
      {!job.payments.length ? <Notice tone="info">{t.payments.empty}</Notice> : null}
    </Card>
  );
}

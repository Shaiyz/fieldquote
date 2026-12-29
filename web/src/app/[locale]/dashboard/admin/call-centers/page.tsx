"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { get, post } from "@/lib/api";
import { money } from "@/lib/format";
import { useAppCtx } from "@/components/app-context";
import { Badge, Card, Dialog, Field, Input, Notice, PageHeader, Skeleton, Textarea, buttonClass } from "@/components/ui";
import type { CallCenter } from "@/lib/types";

export default function CallCenters() {
  const { t, locale } = useAppCtx();
  const a = t.admin;
  const [rows, setRows] = useState<CallCenter[] | null>(null);
  const [open, setOpen] = useState(false);
  const load = useCallback(() => get<{ callCenters: CallCenter[] }>("admin/call-centers").then((r) => r.ok && setRows(r.data.callCenters)), []);
   
  useEffect(() => { load(); }, [load]);
  const m = (v: number) => money(v, "USD", locale);
  return (
    <>
      <PageHeader title={a.centers} actions={<button type="button" className={buttonClass("primary")} onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{a.newCenter}</button>} />
      {!rows ? <Skeleton className="h-64 w-full" /> : rows.length === 0 ? <Card className="p-8 text-center text-muted">{a.noCenters}</Card> : (
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map((c) => (
            <Link key={c.id} href={`/${locale}/dashboard/admin/call-centers/${c.id}`}>
              <Card className="flex h-full flex-col gap-2 p-5 hover:border-primary/40">
                <div className="flex items-start justify-between gap-2">
                  <div><p className="font-semibold text-ink">{c.name}</p><p className="text-xs text-muted">{[c.contactName, c.country].filter(Boolean).join(" · ")}</p></div>
                  <Badge tone={c.active ? "accent" : "neutral"}>{c.commissionPct}% · {c.effectiveMonths}m</Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <span><span className="block text-xs text-muted">{a.agents}</span>{c.agents}</span>
                  <span><span className="block text-xs text-muted">{a.totals.referred}</span>{c.referred} ({c.paying})</span>
                  <span><span className="block text-xs text-muted">{a.owed}</span><b dir="ltr">{m(c.balance.available)}</b></span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
      {open ? <CenterDialog onClose={() => setOpen(false)} onSaved={() => { setOpen(false); load(); }} /> : null}
    </>
  );
}

function CenterDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t } = useAppCtx();
  const a = t.admin;
  const [f, setF] = useState({ name: "", contactName: "", email: "", phone: "", country: "", commissionPct: "30", months: "", payoutDetails: "", notes: "" });
  const [err, setErr] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog open onClose={onClose} title={a.newCenter} wide>
      <form className="grid gap-4" onSubmit={async (e) => {
        e.preventDefault();
        const r = await post("admin/call-centers", { ...f, country: f.country.toUpperCase() || null, commissionPct: Number(f.commissionPct), months: f.months ? Number(f.months) : null,
          contactName: f.contactName || null, email: f.email || null, phone: f.phone || null, payoutDetails: f.payoutDetails || null, notes: f.notes || null });
        if (r.ok) onSaved(); else setErr(true);
      }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={a.centerName}>{(id) => <Input id={id} required minLength={2} value={f.name} onChange={set("name")} />}</Field>
          <Field label={a.contact}>{(id) => <Input id={id} value={f.contactName} onChange={set("contactName")} />}</Field>
          <Field label={a.email}>{(id) => <Input id={id} type="email" dir="ltr" value={f.email} onChange={set("email")} />}</Field>
          <Field label={a.phone}>{(id) => <Input id={id} type="tel" dir="ltr" value={f.phone} onChange={set("phone")} />}</Field>
          <Field label={a.centerPct}>{(id) => <Input id={id} required type="number" min={0} max={100} step="0.5" dir="ltr" value={f.commissionPct} onChange={set("commissionPct")} />}</Field>
          <Field label={a.centerMonths}>{(id) => <Input id={id} type="number" min={1} max={120} dir="ltr" value={f.months} onChange={set("months")} />}</Field>
          <Field label={a.country}>{(id) => <Input id={id} maxLength={2} dir="ltr" placeholder="SA" value={f.country} onChange={set("country")} />}</Field>
        </div>
        <Field label={a.payoutDetails}>{(id) => <Textarea id={id} value={f.payoutDetails} onChange={set("payoutDetails")} />}</Field>
        <Field label={a.notes}>{(id) => <Textarea id={id} value={f.notes} onChange={set("notes")} />}</Field>
        {err ? <Notice tone="error">{t.common.failed}</Notice> : null}
        <button className={buttonClass("primary", "md", "justify-self-end")}>{t.common.save}</button>
      </form>
    </Dialog>
  );
}

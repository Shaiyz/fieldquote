"use client";

import { useState } from "react";
import { post } from "@/lib/api";
import { money } from "@/lib/format";
import { fill } from "@/i18n/dict";
import { useAppCtx } from "@/components/app-context";
import { Badge, Card, Checkbox, Dialog, Field, Input, Notice, Select, buttonClass } from "@/components/ui";
import type { Balance, Commission, Referrer } from "@/lib/types";

/** Shared pieces of the super admin referral screens. */

export function RateDialog({ person, onClose, onSaved }: { person: Referrer; onClose: () => void; onSaved: () => void }) {
  const { t } = useAppCtx();
  const a = t.admin;
  const [pct, setPct] = useState(person.commissionPct?.toString() ?? "");
  const [months, setMonths] = useState(person.months?.toString() ?? "");
  const [active, setActive] = useState(person.active);
  const [err, setErr] = useState(false);
  async function save(clear = false) {
    const body = clear ? { clearPct: true, clearMonths: true, active } : {
      commissionPct: pct === "" ? null : Number(pct), months: months === "" ? null : Number(months), clearPct: pct === "", clearMonths: months === "", active };
    const r = person.id ? await post(`admin/referrers/${person.id}`, body) : await post(`admin/users/${person.userId}/referral`, body);
    if (r.ok) onSaved(); else setErr(true);
  }
  return (
    <Dialog open onClose={onClose} title={`${a.editRate}: ${person.name || person.email}`}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={a.ratePct} hint={`${a.source.default}/${a.source.call_center}: ${person.effective.source !== "referrer" ? person.effective.pct + "%" : "-"}`}>
            {(id) => <Input id={id} type="number" min={0} max={100} step="0.5" dir="ltr" value={pct} onChange={(e) => setPct(e.target.value)} />}</Field>
          <Field label={a.rateMonths}>{(id) => <Input id={id} type="number" min={1} max={120} dir="ltr" value={months} onChange={(e) => setMonths(e.target.value)} />}</Field>
        </div>
        <Checkbox checked={active} onChange={setActive} label={a.active} />
        <p className="text-xs text-muted">{a.rateHint}</p>
        {err ? <Notice tone="error">{t.common.failed}</Notice> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={buttonClass("ghost")} onClick={() => save(true)}>{a.useDefault}</button>
          <button type="button" className={buttonClass("primary")} onClick={() => save()}>{t.common.save}</button>
        </div>
      </div>
    </Dialog>
  );
}

export function BalanceCards({ b }: { b: Balance }) {
  const { t, locale } = useAppCtx();
  const m = (v: number) => money(v, "USD", locale);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {([[t.refer.available, b.available, "text-success"], [t.refer.held, b.held, "text-warning"], [t.admin.totals.paid, b.paid, "text-primary"], [t.refer.earned, b.earned, "text-ink"]] as const).map(([k, v, c]) => (
        <Card key={k} className="p-4"><p className="text-xs text-muted">{k}</p><p dir="ltr" className={`mt-1 text-xl font-bold ${c}`}>{m(v)}</p></Card>
      ))}
    </div>
  );
}

const TONE = { available: "success", held: "warning", paid: "info", void: "neutral" } as const;

export function CommissionList({ rows, onChange }: { rows: Commission[]; onChange?: () => void }) {
  const { t, locale } = useAppCtx();
  const m = (v: number) => money(v, "USD", locale);
  if (!rows.length) return <p className="mt-2 text-sm text-muted">{t.refer.noEarnings}</p>;
  return (
    <ul className="mt-3 divide-y divide-line text-sm">
      {rows.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
          <span><b className="text-ink">{c.business}</b> <span className="text-muted">· {c.referrer} · {t.refer.kinds[c.kind]} · {new Date(c.earnedAt).toLocaleDateString(locale)}
            {c.kind !== "manual" ? ` · ${c.pct}% × ${m(c.base)}` : c.note ? ` · ${c.note}` : ""}</span></span>
          <span className="flex items-center gap-2">
            <Badge tone={TONE[c.status]}>{t.refer.statuses[c.status]}</Badge><b dir="ltr">{m(c.amount)}</b>
            {onChange && !c.paid && !c.void ? <button type="button" className={buttonClass("danger", "sm")} onClick={async () => { if ((await post(`admin/commissions/${c.id}/void`)).ok) onChange(); }}>{t.admin.void}</button> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function PayDialog({ payee, onClose, onDone }: { payee: { name: string; available: number; referrerId?: string | null; callCenterId?: string | null; payoutDetails?: string | null }; onClose: () => void; onDone: () => void }) {
  const { t, locale } = useAppCtx();
  const a = t.admin;
  const [method, setMethod] = useState("bank_transfer");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <Dialog open onClose={onClose} title={fill(a.payTitle, { name: payee.name })}>
      <div className="flex flex-col gap-4">
        <p className="text-lg font-bold" dir="ltr">{fill(a.payAmount, { amount: money(payee.available, "USD", locale) })}</p>
        {payee.payoutDetails ? <div className="rounded-xl bg-ivory p-3 text-sm"><p className="text-xs text-muted">{a.payoutDetails}</p><p className="whitespace-pre-wrap" dir="auto">{payee.payoutDetails}</p></div> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={a.method}>{(id) => <Select id={id} value={method} onChange={(e) => setMethod(e.target.value)} options={Object.entries(a.methods).map(([value, label]) => ({ value, label }))} />}</Field>
          <Field label={a.reference}>{(id) => <Input id={id} dir="ltr" value={reference} onChange={(e) => setReference(e.target.value)} />}</Field>
        </div>
        <Field label={a.notes}>{(id) => <Input id={id} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        {err ? <Notice tone="error">{err}</Notice> : null}
        <button type="button" className={buttonClass("accent")} onClick={async () => {
          const r = await post("admin/payouts", { referrerId: payee.referrerId ?? null, callCenterId: payee.callCenterId ?? null, method, reference: reference || null, note: note || null });
          if (r.ok) onDone(); else setErr(a.errors[r.code] ?? t.common.failed); }}>{a.payNow}</button>
      </div>
    </Dialog>
  );
}

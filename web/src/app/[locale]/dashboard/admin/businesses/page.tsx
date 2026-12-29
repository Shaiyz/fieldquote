"use client";

import { useCallback, useEffect, useState } from "react";
import { get, post } from "@/lib/api";
import { date, money } from "@/lib/format";
import { useAppCtx } from "@/components/app-context";
import { Badge, Card, Dialog, Field, Input, Notice, PageHeader, Skeleton, buttonClass } from "@/components/ui";

type Biz = { id: string; name: string; trade: string; country: string; plan: string; status: string; quotes: number; processed: number; createdAt: string;
  referral: null | { code: string; name: string; callCenter: string | null; at: string | null } };

export default function AdminBusinesses() {
  const { t, locale } = useAppCtx();
  const a = t.admin;
  const [rows, setRows] = useState<Biz[] | null>(null);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Biz | null>(null);
  const [adjust, setAdjust] = useState<Biz | null>(null);
  const load = useCallback(() => get<{ businesses: Biz[] }>("admin/businesses").then((r) => r.ok && setRows(r.data.businesses)), []);
   
  useEffect(() => { load(); }, [load]);
  const shown = (rows ?? []).filter((b) => `${b.name} ${b.referral?.code ?? ""} ${b.referral?.name ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHeader title={a.nav.businesses} intro={a.businessesIntro} />
      <Input aria-label={t.common.search} placeholder={t.common.search} value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
      {!rows ? <Skeleton className="h-64 w-full" /> : (
        <Card className="divide-y divide-line">
          {shown.map((b) => (
            <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
              <div><b className="text-ink">{b.name}</b> <span className="text-muted">· {t.trades[b.trade as keyof typeof t.trades]} · {b.country} · {date(b.createdAt, locale)}</span>
                <p className="text-xs text-muted">{b.quotes} quotes · {money(b.processed, "USD", locale)} · <Badge tone={b.status === "active" ? "success" : "neutral"}>{b.plan} · {b.status}</Badge></p></div>
              <div className="flex flex-wrap items-center gap-2">
                {b.referral ? <Badge tone="accent">{b.referral.name}{b.referral.callCenter ? ` · ${b.referral.callCenter}` : ""} · {b.referral.code}</Badge> : <span className="text-xs text-muted">{a.noReferrer}</span>}
                <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setEdit(b)}>{a.setReferrer}</button>
                {b.referral ? <button type="button" className={buttonClass("ghost", "sm")} onClick={() => setAdjust(b)}>{a.adjust}</button> : null}
              </div>
            </div>
          ))}
        </Card>
      )}
      {edit ? <AssignDialog biz={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} /> : null}
      {adjust ? <AdjustDialog biz={adjust} onClose={() => setAdjust(null)} /> : null}
    </>
  );
}

function AssignDialog({ biz, onClose, onSaved }: { biz: Biz; onClose: () => void; onSaved: () => void }) {
  const { t } = useAppCtx();
  const a = t.admin;
  const [code, setCode] = useState(biz.referral?.code ?? "");
  const [err, setErr] = useState<string | null>(null);
  const save = async (c: string | null) => {
    const r = await post(`admin/businesses/${biz.id}/referrer`, { code: c });
    if (r.ok) onSaved(); else setErr(a.errors[r.code] ?? t.common.failed);
  };
  return (
    <Dialog open onClose={onClose} title={`${a.setReferrer}: ${biz.name}`}>
      <div className="flex flex-col gap-4">
        <Field label={a.referrerCode}>{(i) => <Input id={i} dir="ltr" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />}</Field>
        {err ? <Notice tone="error">{err}</Notice> : null}
        <div className="flex justify-end gap-2">
          {biz.referral ? <button type="button" className={buttonClass("danger")} onClick={() => save(null)}>{a.removeReferrer}</button> : null}
          <button type="button" className={buttonClass("primary")} disabled={!code.trim()} onClick={() => save(code)}>{t.common.save}</button>
        </div>
      </div>
    </Dialog>
  );
}

function AdjustDialog({ biz, onClose }: { biz: Biz; onClose: () => void }) {
  const { t } = useAppCtx();
  const a = t.admin;
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <Dialog open onClose={onClose} title={`${a.adjust}: ${biz.name}`}>
      <div className="flex flex-col gap-4">
        <Field label={a.adjustAmount}>{(i) => <Input id={i} type="number" step="0.01" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
        <Field label={a.adjustNote}>{(i) => <Input id={i} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        {err ? <Notice tone="error">{err}</Notice> : null}
        <button type="button" className={buttonClass("primary", "md", "self-end")} disabled={!amount || note.trim().length < 2} onClick={async () => {
          const r = await post("admin/commissions", { businessId: biz.id, amount: Number(amount), note });
          if (r.ok) onClose(); else setErr(a.errors[r.code] ?? t.common.failed); }}>{t.common.save}</button>
      </div>
    </Dialog>
  );
}

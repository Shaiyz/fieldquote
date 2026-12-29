"use client";

import { useCallback, useEffect, useState } from "react";
import { get, post } from "@/lib/api";
import { money } from "@/lib/format";
import { useAppCtx } from "@/components/app-context";
import { Badge, Card, Checkbox, Field, Input, PageHeader, Select, Skeleton, buttonClass, useToast } from "@/components/ui";
import { RateDialog } from "@/components/admin-kit";
import type { Referrer } from "@/lib/types";

type Overview = { settings: { enabled: boolean; defaultPct: number; months: number; holdDays: number };
  totals: { referred: number; paying: number; earned: number; owed: number; held: number; paid: number } };

export default function AdminReferrals() {
  const { t, locale } = useAppCtx();
  const a = t.admin;
  const toast = useToast();
  const [o, setO] = useState<Overview | null>(null);
  const [form, setForm] = useState<Overview["settings"] | null>(null);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("all");
  const [people, setPeople] = useState<Referrer[] | null>(null);
  const [edit, setEdit] = useState<Referrer | null>(null);

  const load = useCallback(async () => {
    const r = await get<Overview>("admin/referrals");
    if (r.ok) { setO(r.data); setForm(r.data.settings); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request
  useEffect(() => { load(); }, [load]);
  const loadPeople = useCallback(() => get<{ referrers: Referrer[] }>(`admin/referrers?q=${encodeURIComponent(q)}&kind=${kind}`).then((r) => r.ok && setPeople(r.data.referrers)), [q, kind]);
  useEffect(() => { const h = setTimeout(loadPeople, 250); return () => clearTimeout(h); }, [loadPeople]);

  if (!o || !form) return <Skeleton className="h-96 w-full" />;
  const m = (v: number) => money(v, "USD", locale);
  const num = (k: keyof Overview["settings"]) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: Number(e.target.value) });

  return (
    <>
      <PageHeader title={a.nav.referrals} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
        {(Object.keys(o.totals) as (keyof Overview["totals"])[]).map((k) => (
          <Card key={k} className="p-4"><p className="text-xs text-muted">{a.totals[k]}</p>
            <p dir="ltr" className="mt-1 text-xl font-bold text-ink">{k === "referred" || k === "paying" ? o.totals[k] : m(o.totals[k])}</p></Card>
        ))}
      </div>

      <Card className="flex flex-col gap-4 p-5">
        <h2 className="font-semibold text-ink">{a.settings}</h2>
        <Checkbox checked={form.enabled} onChange={(v) => setForm({ ...form, enabled: v })} label={a.enabled} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={a.defaultPct}>{(id) => <Input id={id} type="number" min={0} max={100} step="0.5" dir="ltr" value={form.defaultPct} onChange={num("defaultPct")} />}</Field>
          <Field label={a.months}>{(id) => <Input id={id} type="number" min={1} max={120} dir="ltr" value={form.months} onChange={num("months")} />}</Field>
          <Field label={a.holdDays}>{(id) => <Input id={id} type="number" min={0} max={120} dir="ltr" value={form.holdDays} onChange={num("holdDays")} />}</Field>
        </div>
        <button type="button" className={buttonClass("primary", "md", "self-start")} onClick={async () => {
          const r = await post<Overview>("admin/referrals/settings", form);
          if (r.ok) { setO(r.data); toast(t.common.saved, "success"); loadPeople(); } else toast(t.common.failed, "error"); }}>{t.common.save}</button>
      </Card>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-ink">{a.people}</h2>
          <div className="flex flex-wrap gap-2">
            <Input aria-label={a.searchPeople} placeholder={a.searchPeople} value={q} onChange={(e) => setQ(e.target.value)} className="w-72" />
            <Select aria-label={a.kindAll} value={kind} onChange={(e) => setKind(e.target.value)} className="w-36"
              options={[{ value: "all", label: a.kindAll }, { value: "user", label: a.kindUser }, { value: "agent", label: a.kindAgent }]} />
          </div>
        </div>
        {!people ? <Skeleton className="mt-4 h-40 w-full" /> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="border-b border-line text-start text-xs text-muted">
                {[a.cols.who, a.cols.code, a.cols.rate, a.cols.referred, a.cols.earned, ""].map((h, i) => <th key={i} className="py-2 text-start font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {people.map((p) => (
                  <tr key={(p.id ?? "") + (p.userId ?? "")}>
                    <td className="py-2.5"><b className="text-ink">{p.name || p.email}</b>
                      <p className="text-xs text-muted">{p.kind === "agent" ? `${a.kindAgent} · ${p.callCenter}` : [p.business, p.email].filter(Boolean).join(" · ")}</p></td>
                    <td dir="ltr" className="font-mono text-xs">{p.code ?? <span className="text-muted">{a.noCode}</span>}</td>
                    <td><b>{p.effective.pct}%</b> · {p.effective.months}m <Badge tone={p.effective.source === "referrer" ? "accent" : "neutral"}>{a.source[p.effective.source]}</Badge>
                      {!p.active ? <Badge tone="error" className="ms-1">{a.inactive}</Badge> : null}</td>
                    <td>{p.referred ?? 0}{p.paying ? ` (${p.paying})` : ""}</td>
                    <td dir="ltr">{m(p.earned ?? 0)}</td>
                    <td className="text-end"><button type="button" className={buttonClass("secondary", "sm")} onClick={() => setEdit(p)}>{a.editRate}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {edit ? <RateDialog person={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); loadPeople(); }} /> : null}
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Plus, Upload } from "lucide-react";
import { get, post } from "@/lib/api";
import { money } from "@/lib/format";
import { fill } from "@/i18n/dict";
import { useAppCtx } from "@/components/app-context";
import { Card, Checkbox, Dialog, Field, Input, PageHeader, Select, Skeleton, Textarea, buttonClass, useToast } from "@/components/ui";
import type { Kind, PriceItem } from "@/lib/types";

const KINDS: Kind[] = ["material", "labor", "equipment", "fee"];
type Form = { id?: string; name: string; category: string; kind: Kind; unit: string; unitCost: string; unitPrice: string; aliases: string; taxable: boolean; active: boolean };
const blank: Form = { name: "", category: "", kind: "material", unit: "ea", unitCost: "", unitPrice: "", aliases: "", taxable: true, active: true };

export default function PriceBook() {
  const { t, locale, me } = useAppCtx();
  const p = t.priceBook;
  const toast = useToast();
  const [items, setItems] = useState<PriceItem[] | null>(null);
  const [margin, setMargin] = useState(0);
  const [form, setForm] = useState<Form | null>(null);
  const [csv, setCsv] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const cur = me?.business?.currency ?? "USD";
  const apply = (d: { items: PriceItem[]; marginPct: number }) => { setItems(d.items); setMargin(d.marginPct); };
  useEffect(() => { get<{ items: PriceItem[]; marginPct: number }>("price-book").then((r) => r.ok && apply(r.data)); }, []);

  async function save() {
    if (!form) return;
    const body = { name: form.name, category: form.category || null, kind: form.kind, unit: form.unit || "ea", unitCost: Number(form.unitCost || 0),
      unitPrice: form.unitPrice === "" ? null : Number(form.unitPrice), aliases: form.aliases.split(",").map((a) => a.trim()).filter(Boolean),
      taxable: form.taxable, active: form.active };
    const r = await post<{ items: PriceItem[]; marginPct: number }>(form.id ? `price-book/${form.id}` : "price-book", body);
    if (!r.ok) return toast(t.common.failed, "error");
    apply(r.data); setForm(null);
  }
  const shown = (items ?? []).filter((i) => !q || (i.name + i.aliases.join(" ") + (i.category ?? "")).toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHeader title={p.title} intro={fill(p.subtitle, { margin })} actions={<>
        <button type="button" onClick={() => setCsv("")} className={buttonClass("secondary")}><Upload className="h-4 w-4" />{p.import}</button>
        <button type="button" onClick={() => setForm(blank)} className={buttonClass("primary")}><Plus className="h-4 w-4" />{p.add}</button></>} />
      <Input aria-label={t.common.search} placeholder={t.common.search} value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
      {!items ? <Skeleton className="h-96 w-full" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead><tr className="border-b border-line text-xs text-muted"><th className="px-4 py-3 text-start font-medium">{p.name}</th><th className="text-start font-medium">{p.category}</th>
              <th className="text-start font-medium">{t.editor.unit}</th><th className="text-end font-medium">{t.editor.cost}</th><th className="px-4 text-end font-medium">{t.editor.price}</th></tr></thead>
            <tbody className="divide-y divide-line">
              {shown.map((i) => (
                <tr key={i.id} onClick={() => setForm({ id: i.id, name: i.name, category: i.category ?? "", kind: i.kind, unit: i.unit, unitCost: String(i.unitCost),
                  unitPrice: i.unitPrice === null ? "" : String(i.unitPrice), aliases: i.aliases.join(", "), taxable: i.taxable, active: i.active })}
                  className={`cursor-pointer hover:bg-ivory ${i.active ? "" : "opacity-50"}`}>
                  <td className="px-4 py-2.5"><span className="font-medium text-ink">{i.name}</span><span className="block text-xs text-muted">{t.editor.kinds[i.kind]}{i.aliases.length ? ` · ${i.aliases.join(", ")}` : ""}</span></td>
                  <td className="text-muted">{i.category}</td><td>{i.unit}</td><td className="text-end" dir="ltr">{money(i.unitCost, cur, locale)}</td>
                  <td className="px-4 text-end font-semibold" dir="ltr">{money(i.effectivePrice, cur, locale)}{i.unitPrice === null ? <span className="block text-xs font-normal text-muted">{p.auto}</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Dialog open={!!form} onClose={() => setForm(null)} title={form?.id ? t.common.edit : p.add}>
        {form ? (
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <Field label={p.name}>{(id) => <Input id={id} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}</Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={p.category}>{(id) => <Input id={id} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />}</Field>
              <Field label={t.editor.kind}>{(id) => <Select id={id} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as Kind })} options={KINDS.map((k) => ({ value: k, label: t.editor.kinds[k] }))} />}</Field>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Field label={t.editor.unit}>{(id) => <Input id={id} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />}</Field>
              <Field label={t.editor.cost}>{(id) => <Input id={id} type="number" step="0.01" min={0} value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: e.target.value })} />}</Field>
              <Field label={p.fixed} hint={p.auto}>{(id) => <Input id={id} type="number" step="0.01" min={0} value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} />}</Field>
            </div>
            <Field label={p.aliases}>{(id) => <Input id={id} value={form.aliases} onChange={(e) => setForm({ ...form, aliases: e.target.value })} />}</Field>
            <Checkbox checked={form.taxable} onChange={(v) => setForm({ ...form, taxable: v })} label={t.editor.taxable} />
            <Checkbox checked={form.active} onChange={(v) => setForm({ ...form, active: v })} label={p.active} />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setForm(null)} className={buttonClass("ghost")}>{t.common.cancel}</button><button className={buttonClass("primary")}>{t.common.save}</button></div>
          </form>
        ) : null}
      </Dialog>
      <Dialog open={csv !== null} onClose={() => setCsv(null)} title={p.import} wide>
        <p className="text-sm text-muted">{p.importHint}</p>
        <Textarea rows={8} dir="ltr" value={csv ?? ""} onChange={(e) => setCsv(e.target.value)} className="font-mono text-xs" placeholder={"name,category,kind,unit,unit_cost,unit_price,aliases,taxable\nSurge protector,Parts,material,ea,120,395,surge|spd,yes"} />
        <div className="flex justify-end gap-2"><button type="button" onClick={() => setCsv(null)} className={buttonClass("ghost")}>{t.common.cancel}</button>
          <button type="button" className={buttonClass("primary")} onClick={async () => {
            const r = await post<{ added: number; items: PriceItem[]; marginPct: number }>("price-book/import", { csv });
            if (!r.ok) return toast(t.common.failed, "error");
            apply(r.data); toast(fill(p.imported, { n: r.data.added }), "success"); setCsv(null);
          }}>{p.import}</button></div>
      </Dialog>
    </>
  );
}

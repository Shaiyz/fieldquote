"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Copy, ExternalLink, FileDown, Plus, Send, Trash2 } from "lucide-react";
import { fileUrl, get, post } from "@/lib/api";
import { cn } from "@/lib/cn";
import { money } from "@/lib/format";
import { fill } from "@/i18n/dict";
import { useAppCtx } from "@/components/app-context";
import { Badge, Card, Checkbox, Dialog, Field, Input, Notice, Select, Skeleton, Textarea, buttonClass, useToast } from "@/components/ui";
import { quoteTone } from "@/components/tones";
import { ClientDialog } from "@/components/client-dialog";
import { FollowUps, Hints, Measurements } from "@/components/quote-ai";
import type { Client, Kind, Line, Option, PriceItem, Quote } from "@/lib/types";

const KINDS: Kind[] = ["material", "labor", "equipment", "fee"];
const TIERS = ["good", "better", "best", "single"] as const;

export default function QuoteEditor() {
  const { id } = useParams<{ id: string }>();
  const { t, locale } = useAppCtx();
  const e = t.editor;
  const toast = useToast();
  const [q, setQ] = useState<Quote | null>(null);
  const [book, setBook] = useState<PriceItem[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [tab, setTab] = useState(0);
  const [sendOpen, setSendOpen] = useState(false);
  const [clientOpen, setClientOpen] = useState(false);

  const load = useCallback(async () => {
    const r = await get<Quote>(`quotes/${id}`);
    if (r.ok) setQ(r.data);
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request
    load();
    get<{ items: PriceItem[] }>("price-book").then((r) => r.ok && setBook(r.data.items.filter((i) => i.active)));
    get<{ clients: Client[] }>("clients").then((r) => r.ok && setClients(r.data.clients));
  }, [load]);

  async function act(path: string, body: unknown = {}) {
    const r = await post<Quote>(path, body);
    if (!r.ok) { toast(e.errors[r.code] ?? t.common.failed, "error"); return false; }
    setQ(r.data);
    return true;
  }

  if (!q) return <Skeleton className="h-[32rem] w-full" />;
  const locked = q.status === "approved" || q.status === "declined";
  const opt = q.options[Math.min(tab, q.options.length - 1)];
  const cur = q.currency;
  const m = (v: number | undefined) => money(v ?? 0, cur, locale);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-center gap-2"><span className="font-mono text-sm text-muted">{q.number}</span>
            <Badge tone={quoteTone(q.status)}>{t.status.quote[q.status]}</Badge>{q.unpriced ? <Badge tone="warning"><AlertTriangle className="h-3 w-3" />{fill(t.quotes.unpriced, { n: q.unpriced })}</Badge> : null}
            {q.unconfirmed ? <Badge tone="warning">{e.errors.unconfirmed_measurements}</Badge> : null}</div>
          <Input aria-label={e.title} defaultValue={q.title} disabled={locked} key={q.title} className="text-xl font-bold"
            onBlur={(ev) => ev.target.value !== q.title && act(`quotes/${q.id}`, { title: ev.target.value })} />
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={fileUrl(`quotes/${q.id}/pdf`)} target="_blank" rel="noreferrer" className={buttonClass("secondary")}><FileDown aria-hidden="true" className="h-4 w-4" />PDF</a>
          {q.status !== "draft" ? <a href={q.publicUrl} target="_blank" rel="noreferrer" className={buttonClass("secondary")}><ExternalLink aria-hidden="true" className="h-4 w-4" />{e.preview}</a> : null}
          {!locked ? <button type="button" onClick={() => setSendOpen(true)} className={buttonClass("accent")}><Send aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />{e.send}</button> : null}
        </div>
      </div>
      {locked ? <Notice tone="info">{fill(e.locked, { status: t.status.quote[q.status] })}</Notice> : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label={e.client}>{(fid) => (
              <div className="flex gap-2">
                <Select id={fid} disabled={locked} value={q.client?.id ?? ""} onChange={(ev) => act(`quotes/${q.id}`, { clientId: ev.target.value || null })}
                  options={[{ value: "", label: e.pickClient }, ...clients.map((c) => ({ value: c.id, label: c.name }))]} />
                {!locked ? <button type="button" onClick={() => setClientOpen(true)} aria-label={e.addClient} className={buttonClass("secondary", "md", "px-3")}><Plus className="h-4 w-4" /></button> : null}
              </div>
            )}</Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label={e.depositPct}>{(fid) => <Input id={fid} type="number" min={0} max={100} disabled={locked} defaultValue={q.depositPct}
                onBlur={(ev) => Number(ev.target.value) !== q.depositPct && act(`quotes/${q.id}`, { depositPct: Number(ev.target.value) })} />}</Field>
              <Field label={e.taxRate}>{(fid) => <Input id={fid} type="number" min={0} step="0.001" disabled={locked} defaultValue={q.taxRate}
                onBlur={(ev) => Number(ev.target.value) !== q.taxRate && act(`quotes/${q.id}`, { taxRate: Number(ev.target.value) })} />}</Field>
              <Field label={e.validUntil}>{(fid) => <Input id={fid} type="date" disabled={locked} defaultValue={q.validUntil ?? ""}
                onBlur={(ev) => ev.target.value !== q.validUntil && act(`quotes/${q.id}`, { validUntil: ev.target.value || null })} />}</Field>
            </div>
            <Field label={e.scope} className="sm:col-span-2">{(fid) => <Textarea id={fid} rows={3} disabled={locked} defaultValue={q.scope ?? ""}
              onBlur={(ev) => ev.target.value !== (q.scope ?? "") && act(`quotes/${q.id}`, { scope: ev.target.value })} />}</Field>
          </Card>

          <Measurements q={q} locked={locked} onChange={setQ} />

          <Card className="flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div role="tablist" aria-label={e.options} className="flex flex-wrap gap-1.5">
                {q.options.map((o, i) => (
                  <button key={o.id} role="tab" aria-selected={i === tab} type="button" onClick={() => setTab(i)}
                    className={cn("rounded-full px-4 py-2 text-sm font-semibold", i === tab ? "bg-primary text-white" : "bg-ivory text-ink hover:bg-sky")}>
                    {o.recommended ? "★ " : ""}{o.tier !== "single" && o.name !== e.tiers[o.tier] ? `${e.tiers[o.tier]} · ` : ""}{o.name} <span className="opacity-70" dir="ltr">{m(o.totals.total)}</span>
                  </button>
                ))}
              </div>
              {!locked && q.options.length < 3 ? (
                <button type="button" className={buttonClass("secondary", "sm")} onClick={async () => {
                  const tier = q.options.length === 1 ? "better" : "best";
                  if (q.options.length === 1 && q.options[0].tier === "single") await act(`quotes/${q.id}/options/${q.options[0].id}`, { tier: "good", name: q.options[0].name });
                  if (await act(`quotes/${q.id}/options`, { tier, name: e.tiers[tier], copyFrom: opt.id })) setTab(q.options.length);
                }}><Copy aria-hidden="true" className="h-4 w-4" />{e.copyOption}</button>
              ) : null}
            </div>
            {opt ? <OptionEditor key={opt.id} q={q} opt={opt} locked={locked} book={book} act={act} canDelete={q.options.length > 1}
              onDeleted={() => setTab(0)} /> : null}
          </Card>

          <Card className="flex flex-col gap-3 p-5">
            <div><h2 className="font-semibold text-ink">{e.addons}</h2><p className="text-sm text-muted">{e.addonsHint}</p></div>
            <LinesTable q={q} lines={q.addons} locked={locked} act={act} />
            {!locked ? <AddLine q={q} optionId={null} book={book} act={act} label={e.addAddon} /> : null}
          </Card>

          {q.aiNotes?.length || q.transcript ? (
            <Card className="flex flex-col gap-3 p-5">
              {q.aiNotes?.length ? (<><h2 className="font-semibold text-ink">{e.aiNotes}</h2><ul className="list-disc ps-5 text-sm text-ink">{q.aiNotes.map((n, i) => <li key={i}>{n}</li>)}</ul></>) : null}
              {q.transcript ? (<details><summary className="cursor-pointer text-sm font-semibold text-primary">{e.transcript}</summary><p className="mt-2 whitespace-pre-wrap text-sm text-muted">{q.transcript}</p></details>) : null}
              {q.files?.length ? (
                <div className="flex flex-wrap gap-2">{q.files.map((f) => f.kind === "photo"
                  // eslint-disable-next-line @next/next/no-img-element -- private file through the proxy
                  ? <a key={f.id} href={fileUrl(`quotes/${q.id}/files/${f.id}`)} target="_blank" rel="noreferrer"><img src={fileUrl(`quotes/${q.id}/files/${f.id}`)} alt="" className="h-20 w-20 rounded-xl object-cover" /></a>
                  : <audio key={f.id} controls src={fileUrl(`quotes/${q.id}/files/${f.id}`)} className="w-full max-w-sm" />)}</div>
              ) : null}
            </Card>
          ) : null}
        </div>

        <aside className="flex flex-col gap-4">
          {opt ? (
            <Card className="flex flex-col gap-2 p-5 text-sm">
              <h2 className="font-semibold text-ink">{opt.name}</h2>
              <Row k={t.common.subtotal} v={m(opt.totals.subtotal)} />
              <Row k={t.common.tax} v={m(opt.totals.tax)} />
              <Row k={t.common.total} v={m(opt.totals.total)} bold />
              <Row k={`${t.common.deposit} (${q.depositPct}%)`} v={m(opt.totals.deposit)} />
              <div className="my-2 border-t border-line" />
              <Row k={e.cost_} v={m(opt.totals.cost)} />
              <Row k={e.profit} v={m(opt.totals.profit)} />
              <Row k={e.margin} v={`${opt.totals.marginPct ?? 0}%`} tone={(opt.totals.marginPct ?? 0) < 20 ? "text-warning" : "text-success"} />
              {q.status !== "draft" && q.publicUrl ? (
                <button type="button" className={buttonClass("secondary", "sm", "mt-3")} onClick={() => { navigator.clipboard.writeText(q.publicUrl!); toast(t.common.copied, "success"); }}>
                  <Copy aria-hidden="true" className="h-4 w-4" />{t.common.copy}</button>
              ) : null}
            </Card>
          ) : null}
          <Hints q={q} refreshKey={q.options.map((o) => o.totals.total).join(",")} />
          <FollowUps q={q} onChange={setQ} />
        </aside>
      </div>
      <SendDialog open={sendOpen} onClose={() => setSendOpen(false)} q={q} onSent={(nq) => setQ(nq)} />
      <ClientDialog open={clientOpen} onClose={() => setClientOpen(false)} onSaved={async (c) => {
        setClients([c, ...clients]); await act(`quotes/${q.id}`, { clientId: c.id });
      }} />
      <p className="text-sm"><Link href={`/${locale}/dashboard/quotes`} className="font-semibold text-primary">← {t.quotes.title}</Link></p>
    </>
  );
}

function Row({ k, v, bold, tone }: { k: string; v: string; bold?: boolean; tone?: string }) {
  return <div className={cn("flex justify-between gap-3", bold && "text-base font-bold")}><span className="text-muted">{k}</span><span className={cn("font-medium", tone)} dir="ltr">{v}</span></div>;
}

type Act = (path: string, body?: unknown) => Promise<boolean>;

function OptionEditor({ q, opt, locked, book, act, canDelete, onDeleted }: { q: Quote; opt: Option; locked: boolean; book: PriceItem[]; act: Act; canDelete: boolean; onDeleted: () => void }) {
  const { t } = useAppCtx();
  const e = t.editor;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr_auto]">
        <Field label={e.kind}>{(id) => <Select id={id} disabled={locked} value={opt.tier} onChange={(ev) => act(`quotes/${q.id}/options/${opt.id}`, { tier: ev.target.value, name: opt.name, description: opt.description })}
          options={TIERS.map((x) => ({ value: x, label: e.tiers[x] }))} />}</Field>
        <Field label={e.optionName}>{(id) => <Input id={id} disabled={locked} defaultValue={opt.name}
          onBlur={(ev) => ev.target.value && ev.target.value !== opt.name && act(`quotes/${q.id}/options/${opt.id}`, { tier: opt.tier, name: ev.target.value, description: opt.description })} />}</Field>
        {canDelete && !locked ? <button type="button" aria-label={t.common.delete} className={buttonClass("danger", "md", "self-end")}
          onClick={async () => { if (await act(`quotes/${q.id}/options/${opt.id}/delete`)) onDeleted(); }}><Trash2 className="h-4 w-4" /></button> : null}
      </div>
      {q.options.length > 1 && !locked ? (
        <Checkbox checked={!!opt.recommended} label={e.recommend}
          onChange={(v) => act(`quotes/${q.id}/options/${opt.id}`, { tier: opt.tier, name: opt.name, description: opt.description, recommended: v })} />
      ) : null}
      <Field label={e.optionDescription}>{(id) => <Input id={id} disabled={locked} defaultValue={opt.description ?? ""}
        onBlur={(ev) => ev.target.value !== (opt.description ?? "") && act(`quotes/${q.id}/options/${opt.id}`, { tier: opt.tier, name: opt.name, description: ev.target.value })} />}</Field>
      <LinesTable q={q} lines={opt.lines} locked={locked} act={act} />
      {!locked ? <AddLine q={q} optionId={opt.id} book={book} act={act} label={e.addLine} /> : null}
    </div>
  );
}

function LinesTable({ q, lines, locked, act }: { q: Quote; lines: Line[]; locked: boolean; act: Act }) {
  const { t, locale } = useAppCtx();
  const e = t.editor;
  if (!lines.length) return null;
  const save = (ln: Line, patch: Partial<Line>) => {
    const v = { ...ln, ...patch };
    return act(`quotes/${q.id}/lines/${ln.id}`, { optionId: ln.optionId ?? null, priceItemId: v.priceItemId ?? null, kind: v.kind, name: v.name,
      description: v.description, qty: v.qty, unit: v.unit, unitCost: v.unitCost ?? 0, unitPrice: v.unitPrice, taxable: v.taxable });
  };
  const num = (v: string) => (v === "" ? 0 : Number(v));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] text-sm">
        <thead><tr className="text-start text-xs text-muted">
          <th className="py-2 text-start font-medium">{e.item}</th><th className="w-20 text-start font-medium">{e.qty}</th><th className="w-16 text-start font-medium">{e.unit}</th>
          <th className="w-24 text-start font-medium">{e.cost}</th><th className="w-24 text-start font-medium">{e.price}</th><th className="w-28 text-end font-medium">{e.lineTotal}</th><th className="w-10" />
        </tr></thead>
        <tbody className="divide-y divide-line">
          {lines.map((ln) => (
            <tr key={ln.id + ln.qty + ln.unitPrice} className={cn(ln.needsPrice && "bg-warning-soft/60")}>
              <td className="py-2 pe-2">
                <Input aria-label={e.item} disabled={locked} defaultValue={ln.name} className="min-h-9" onBlur={(ev) => ev.target.value && ev.target.value !== ln.name && save(ln, { name: ev.target.value })} />
                <span className="mt-1 flex items-center gap-2 text-xs text-muted">{e.kinds[ln.kind]}{ln.needsPrice ? <span className="font-semibold text-warning">{e.needsPrice}</span> : null}</span>
              </td>
              <td className="pe-2"><Input aria-label={e.qty} type="number" step="any" min={0} disabled={locked} defaultValue={ln.qty} className="min-h-9"
                onBlur={(ev) => num(ev.target.value) !== ln.qty && save(ln, { qty: num(ev.target.value) })} /></td>
              <td className="pe-2"><Input aria-label={e.unit} disabled={locked} defaultValue={ln.unit} className="min-h-9" onBlur={(ev) => ev.target.value !== ln.unit && save(ln, { unit: ev.target.value || "ea" })} /></td>
              <td className="pe-2"><Input aria-label={e.cost} type="number" step="0.01" min={0} disabled={locked} defaultValue={ln.unitCost} className="min-h-9"
                onBlur={(ev) => num(ev.target.value) !== ln.unitCost && save(ln, { unitCost: num(ev.target.value) })} /></td>
              <td className="pe-2"><Input aria-label={e.price} type="number" step="0.01" min={0} disabled={locked} defaultValue={ln.unitPrice} className="min-h-9"
                onBlur={(ev) => (num(ev.target.value) !== ln.unitPrice || ln.needsPrice) && save(ln, { unitPrice: num(ev.target.value) })} /></td>
              <td className="text-end font-medium" dir="ltr">{money(ln.total, q.currency, locale)}</td>
              <td className="text-end">{!locked ? <button type="button" aria-label={e.deleteLine} onClick={() => act(`quotes/${q.id}/lines/${ln.id}/delete`)}
                className="rounded-full p-2 text-muted hover:bg-error-soft hover:text-error"><Trash2 className="h-4 w-4" /></button> : null}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AddLine({ q, optionId, book, act, label }: { q: Quote; optionId: string | null; book: PriceItem[]; act: Act; label: string }) {
  const { t, locale } = useAppCtx();
  const e = t.editor;
  const [mode, setMode] = useState<"" | "book" | "custom">("");
  const [search, setSearch] = useState("");
  const [custom, setCustom] = useState({ name: "", kind: "material" as Kind, qty: "1", unit: "ea", unitCost: "", unitPrice: "" });
  const hits = book.filter((b) => !search || (b.name + " " + b.aliases.join(" ")).toLowerCase().includes(search.toLowerCase())).slice(0, 8);
  if (!mode) return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => setMode("book")} className={buttonClass("secondary", "sm")}><Plus className="h-4 w-4" />{label}: {e.fromBook}</button>
      <button type="button" onClick={() => setMode("custom")} className={buttonClass("ghost", "sm")}>{e.custom}</button>
    </div>
  );
  if (mode === "book") return (
    <div className="flex flex-col gap-2 rounded-2xl bg-ivory p-3">
      <Input autoFocus placeholder={t.common.search} value={search} onChange={(ev) => setSearch(ev.target.value)} />
      <ul className="flex flex-col">
        {hits.map((b) => (
          <li key={b.id}><button type="button" className="flex w-full justify-between gap-3 rounded-xl px-3 py-2 text-start text-sm hover:bg-white"
            onClick={async () => { if (await act(`quotes/${q.id}/lines`, { optionId, priceItemId: b.id, qty: 1 })) { setMode(""); setSearch(""); } }}>
            <span>{b.name} <span className="text-xs text-muted">/ {b.unit}</span></span><span className="font-medium" dir="ltr">{money(b.effectivePrice, q.currency, locale)}</span>
          </button></li>
        ))}
      </ul>
      <button type="button" onClick={() => setMode("")} className="self-start text-sm text-muted">{t.common.cancel}</button>
    </div>
  );
  return (
    <form className="grid gap-2 rounded-2xl bg-ivory p-3 sm:grid-cols-[2fr_1fr_5rem_5rem_6rem_6rem_auto]" onSubmit={async (ev) => {
      ev.preventDefault();
      const ok = await act(`quotes/${q.id}/lines`, { optionId, name: custom.name, kind: custom.kind, qty: Number(custom.qty || 1), unit: custom.unit,
        unitCost: custom.unitCost === "" ? null : Number(custom.unitCost), unitPrice: custom.unitPrice === "" ? null : Number(custom.unitPrice) });
      if (ok) { setMode(""); setCustom({ name: "", kind: "material", qty: "1", unit: "ea", unitCost: "", unitPrice: "" }); }
    }}>
      <Input required aria-label={e.item} placeholder={e.item} value={custom.name} onChange={(ev) => setCustom({ ...custom, name: ev.target.value })} />
      <Select aria-label={e.kind} value={custom.kind} onChange={(ev) => setCustom({ ...custom, kind: ev.target.value as Kind })} options={KINDS.map((k) => ({ value: k, label: e.kinds[k] }))} />
      <Input aria-label={e.qty} type="number" step="any" value={custom.qty} onChange={(ev) => setCustom({ ...custom, qty: ev.target.value })} />
      <Input aria-label={e.unit} value={custom.unit} onChange={(ev) => setCustom({ ...custom, unit: ev.target.value })} />
      <Input aria-label={e.cost} placeholder={e.cost} type="number" step="0.01" value={custom.unitCost} onChange={(ev) => setCustom({ ...custom, unitCost: ev.target.value })} />
      <Input aria-label={e.price} placeholder={e.price} type="number" step="0.01" value={custom.unitPrice} onChange={(ev) => setCustom({ ...custom, unitPrice: ev.target.value })} />
      <div className="flex gap-1"><button className={buttonClass("primary", "sm")}>{t.common.add}</button><button type="button" onClick={() => setMode("")} className={buttonClass("ghost", "sm")}>{t.common.cancel}</button></div>
    </form>
  );
}

function SendDialog({ open, onClose, q, onSent }: { open: boolean; onClose: () => void; q: Quote; onSent: (q: Quote) => void }) {
  const { t } = useAppCtx();
  const e = t.editor;
  const toast = useToast();
  const [ch, setCh] = useState({ email: true, sms: true, whatsapp: false });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    const channels = (Object.keys(ch) as (keyof typeof ch)[]).filter((k) => ch[k]);
    const r = await post<{ sent: Record<string, string>; link: string; quote: Quote }>(`quotes/${q.id}/send`, { channels, message: msg || null });
    setBusy(false);
    if (!r.ok) return toast(e.errors[r.code] ?? t.common.failed, "error");
    const detail = Object.entries(r.data.sent).map(([k, v]) => `${e[k as "email" | "sms" | "whatsapp"]}: ${e.channelState[v] ?? v}`).join(" · ");
    toast(fill(e.sent, { detail }), "success");
    onSent(r.data.quote);
    onClose();
  }
  return (
    <Dialog open={open} onClose={onClose} title={fill(e.sendTitle, { number: q.number })}>
      <p className="text-sm text-muted">{q.client ? `${q.client.name} · ${[q.client.email, q.client.phone].filter(Boolean).join(" · ")}` : e.errors.client_required}</p>
      <fieldset className="flex flex-col gap-2"><legend className="mb-1 text-sm font-medium">{e.channels}</legend>
        <Checkbox checked={ch.email} onChange={(v) => setCh({ ...ch, email: v })} label={e.email} />
        <Checkbox checked={ch.sms} onChange={(v) => setCh({ ...ch, sms: v })} label={e.sms} />
        <Checkbox checked={ch.whatsapp} onChange={(v) => setCh({ ...ch, whatsapp: v })} label={e.whatsapp} />
      </fieldset>
      <Field label={`${e.message} (${t.common.optional})`}>{(id) => <Textarea id={id} rows={3} value={msg} onChange={(ev) => setMsg(ev.target.value)} />}</Field>
      <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className={buttonClass("ghost")}>{t.common.cancel}</button>
        <button type="button" disabled={busy || !q.client} onClick={send} className={buttonClass("accent")}>{t.common.send}</button></div>
    </Dialog>
  );
}

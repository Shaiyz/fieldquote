"use client";

import { useEffect, useState } from "react";
import { Lightbulb, Ruler, Send } from "lucide-react";
import { get, post } from "@/lib/api";
import { cn } from "@/lib/cn";
import { dateTime, money } from "@/lib/format";
import { fill } from "@/i18n/dict";
import { useAppCtx } from "@/components/app-context";
import { Badge, Card, Input, buttonClass, useToast } from "@/components/ui";
import type { Quote } from "@/lib/types";

/** AI measurements to confirm. Lines tied to a measurement scale when its value changes. */
export function Measurements({ q, locked, onChange }: { q: Quote; locked: boolean; onChange: (q: Quote) => void }) {
  const { t } = useAppCtx();
  const e = t.editor;
  const toast = useToast();
  const [vals, setVals] = useState<Record<string, string>>({});
  if (!q.measurements?.length) return null;
  async function confirm(id: string, value: number) {
    const r = await post<Quote>(`quotes/${q.id}/measurements/${id}`, { value });
    if (!r.ok) return toast(t.common.failed, "error");
    onChange(r.data);
  }
  return (
    <Card className={cn("flex flex-col gap-3 p-5", q.unconfirmed ? "border-warning/50" : "")}>
      <div className="flex items-start gap-2"><Ruler aria-hidden="true" className="mt-0.5 h-5 w-5 text-accent" />
        <div><h2 className="font-semibold text-ink">{e.measurements}</h2><p className="text-sm text-muted">{e.measurementsHint}</p></div></div>
      <ul className="flex flex-col gap-3">
        {q.measurements.map((m) => (
          <li key={m.id} className="flex flex-col gap-2 rounded-2xl bg-ivory p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">{m.label}</span>
              <span className="flex items-center gap-2">
                <Badge tone={m.confidence === "high" ? "success" : m.confidence === "medium" ? "info" : "warning"}>{e.confidence[m.confidence]}</Badge>
                {m.confirmed ? <Badge tone="success">{e.confirmedM}</Badge> : null}
              </span>
            </div>
            <p className="text-muted"><span className="font-medium text-ink">{e.basis}: </span>{m.basis || "–"}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Input aria-label={m.label} type="number" step="any" min={0} disabled={locked} className="max-w-36" dir="ltr"
                value={vals[m.id] ?? String(m.value)} onChange={(ev) => setVals({ ...vals, [m.id]: ev.target.value })} />
              <span className="text-muted">{m.unit}</span>
              {!locked ? <button type="button" className={buttonClass(m.confirmed ? "secondary" : "accent", "sm")}
                onClick={() => confirm(m.id, Number(vals[m.id] ?? m.value))}>{e.confirm}</button> : null}
              <span className="text-xs text-muted">{fill(e.linkedLines, { n: m.lineIds.length })}</span>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

type Hint = { kind: string; tone: "info" | "warning" | "neutral"; [k: string]: string | number | null };

/** Pricing hints from this contractor's own decided quotes. */
export function Hints({ q, refreshKey }: { q: Quote; refreshKey: string }) {
  const { t, locale } = useAppCtx();
  const e = t.editor;
  const [h, setH] = useState<{ decided: number; enoughData: boolean; hints: Hint[] } | null>(null);
  useEffect(() => { get<typeof h>(`quotes/${q.id}/hints`).then((r) => r.ok && setH(r.data)); }, [q.id, refreshKey]);
  if (!h) return null;
  const m = (v: unknown) => money(Number(v ?? 0), q.currency, locale);
  const text = (x: Hint) => {
    switch (x.kind) {
      case "tier": return fill(e.hint.tier, { tier: e.tiers[x.tier as keyof typeof e.tiers] ?? String(x.tier), share: x.share ?? 0, n: x.n ?? 0 });
      case "options": return fill(e.hint.options, { multi: x.multiRate ?? 0, single: x.singleRate ?? 0 });
      case "total_high": return fill(e.hint.total_high, { total: m(x.total), wonMax: m(x.wonMax), wonMedian: m(x.wonMedian) })
        + (x.rateAbove !== null && x.rateAbove !== undefined ? ` ${fill(e.hint.total_high_rate, { rate: x.rateAbove })}` : "");
      case "total_range": return fill(e.hint.total_range, { above: x.rateAbove ?? 0, below: x.rateBelow ?? 0 });
      case "line_high": return fill(e.hint.line_high, { name: String(x.name), price: m(x.price), median: m(x.wonMedian), n: x.n ?? 0 });
      default: return x.kind;
    }
  };
  return (
    <Card className="flex flex-col gap-2 p-5 text-sm">
      <h2 className="flex items-center gap-2 font-semibold text-ink"><Lightbulb aria-hidden="true" className="h-4.5 w-4.5 text-accent" />{e.hintsTitle}</h2>
      {h.hints.length ? (
        <ul className="flex flex-col gap-2">{h.hints.map((x, i) => (
          <li key={i} className={cn("rounded-xl px-3 py-2", x.tone === "warning" ? "bg-warning-soft text-warning" : "bg-sky text-primary")}>{text(x)}</li>
        ))}</ul>
      ) : <p className="text-muted">{fill(e.hintsNone, { n: 5, have: h.decided })}</p>}
    </Card>
  );
}

/** Follow-up schedule and history for a sent quote, with pause / resume. */
export function FollowUps({ q, onChange }: { q: Quote; onChange: (q: Quote) => void }) {
  const { t, locale } = useAppCtx();
  const e = t.editor;
  if (q.status === "draft") return null;
  return (
    <Card className="flex flex-col gap-2 p-5 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold text-ink"><Send aria-hidden="true" className="h-4 w-4 text-accent rtl:-scale-x-100" />{e.followups}</h2>
        {q.status === "sent" || q.status === "viewed" ? (
          <button type="button" className={buttonClass("ghost", "sm")} onClick={async () => {
            const r = await post<Quote>(`quotes/${q.id}/followups`, { paused: !q.followupsPaused }); if (r.ok) onChange(r.data); }}>
            {q.followupsPaused ? e.resume : e.pause}</button>
        ) : null}
      </div>
      <p className="text-muted">{q.nextFollowUp && !q.followupsPaused ? fill(e.nextFollowUp, { date: dateTime(q.nextFollowUp, locale) }) : e.noFollowUp}</p>
      {q.followups?.map((f) => (
        <details key={f.step} className="rounded-xl bg-ivory px-3 py-2">
          <summary className="cursor-pointer">{fill(e.followupSent, { n: f.step, date: dateTime(f.sentAt, locale) })}</summary>
          <p className="mt-1 whitespace-pre-wrap text-muted">{f.message}</p>
        </details>
      ))}
    </Card>
  );
}

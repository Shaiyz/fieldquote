"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Mic } from "lucide-react";
import { get } from "@/lib/api";
import { date, money } from "@/lib/format";
import { fill } from "@/i18n/dict";
import { useAppCtx } from "@/components/app-context";
import { Badge, Card, PageHeader, Skeleton, buttonClass } from "@/components/ui";
import { quoteTone } from "@/components/tones";
import type { Client } from "@/lib/types";

type Row = { id: string; number: string; title: string; status: string; currency: string; client: Client | null; createdAt: string; low: number; high: number; options: number; unpriced: number };

export default function Quotes() {
  const { t, locale } = useAppCtx();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [status, setStatus] = useState("");
  useEffect(() => { get<{ quotes: Row[] }>(`quotes${status ? `?status=${status}` : ""}`).then((r) => r.ok && setRows(r.data.quotes)); }, [status]);
  const base = `/${locale}/dashboard`;
  const filters = ["", "draft", "sent", "viewed", "approved", "declined"];
  return (
    <>
      <PageHeader title={t.quotes.title} actions={<Link href={`${base}/quotes/new`} className={buttonClass("accent")}><Mic aria-hidden="true" className="h-4 w-4" />{t.app.nav.newQuote}</Link>} />
      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <button key={f} type="button" onClick={() => setStatus(f)} aria-pressed={status === f}
            className={buttonClass(status === f ? "primary" : "secondary", "sm")}>{f ? t.status.quote[f as keyof typeof t.status.quote] : t.quotes.filter.all}</button>
        ))}
      </div>
      {!rows ? <Skeleton className="h-64 w-full" /> : rows.length === 0 ? <Card className="p-8 text-center text-muted">{t.quotes.empty}</Card> : (
        <Card className="divide-y divide-line">
          {rows.map((q) => (
            <Link key={q.id} href={`${base}/quotes/${q.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-ivory">
              <div className="min-w-0">
                <p className="font-semibold text-ink"><span className="me-2 font-mono text-xs text-muted">{q.number}</span>{q.title}</p>
                <p className="text-sm text-muted">{q.client?.name ?? "–"} · {date(q.createdAt, locale)}{q.options > 1 ? ` · ${fill(t.quotes.options, { n: q.options })}` : ""}</p>
              </div>
              <div className="flex items-center gap-3">
                {q.unpriced ? <Badge tone="warning">{fill(t.quotes.unpriced, { n: q.unpriced })}</Badge> : null}
                <span className="text-sm font-semibold text-ink" dir="ltr">{q.low === q.high ? money(q.high, q.currency, locale) : `${money(q.low, q.currency, locale)} – ${money(q.high, q.currency, locale)}`}</span>
                <Badge tone={quoteTone(q.status)}>{t.status.quote[q.status as keyof typeof t.status.quote]}</Badge>
              </div>
            </Link>
          ))}
        </Card>
      )}
    </>
  );
}

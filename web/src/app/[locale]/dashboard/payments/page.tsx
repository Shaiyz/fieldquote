"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { get } from "@/lib/api";
import { dateTime, money } from "@/lib/format";
import { useAppCtx } from "@/components/app-context";
import { Badge, Card, PageHeader, Skeleton } from "@/components/ui";

type P = { id: string; purpose: string; method: string; amount: number; fee: number; currency: string; status: string; createdAt: string; paidAt: string | null;
  job: { id: string; number: string; title: string } | null };

export default function Payments() {
  const { t, locale } = useAppCtx();
  const [rows, setRows] = useState<P[] | null>(null);
  useEffect(() => { get<{ payments: P[] }>("payments").then((r) => r.ok && setRows(r.data.payments)); }, []);
  return (
    <>
      <PageHeader title={t.payments.title} />
      {!rows ? <Skeleton className="h-64 w-full" /> : rows.length === 0 ? <Card className="p-8 text-center text-muted">{t.payments.empty}</Card> : (
        <Card className="divide-y divide-line">
          {rows.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
              <div><p className="font-medium">{t.jobs.purposes[p.purpose] ?? p.purpose} · {t.jobs.methods[p.method] ?? p.method}</p>
                <p className="text-muted">{p.job ? <Link className="hover:text-primary" href={`/${locale}/dashboard/jobs/${p.job.id}`}>{p.job.number} {p.job.title}</Link> : null} · {dateTime(p.paidAt ?? p.createdAt, locale)}</p></div>
              <div className="flex items-center gap-3"><b dir="ltr">{money(p.amount, p.currency, locale)}</b>{p.fee ? <span className="text-xs text-muted">{t.payments.fee} <span dir="ltr">{money(p.fee, p.currency, locale)}</span></span> : null}
                <Badge tone={p.status === "paid" ? "success" : "neutral"}>{t.status.payment[p.status as keyof typeof t.status.payment]}</Badge></div>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}

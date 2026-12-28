"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FileDown } from "lucide-react";
import { fileUrl, get } from "@/lib/api";
import { date, money } from "@/lib/format";
import { fill } from "@/i18n/dict";
import { useAppCtx } from "@/components/app-context";
import { Badge, Card, PageHeader, Skeleton } from "@/components/ui";
import { invoiceTone } from "@/components/tones";
import type { Invoice } from "@/lib/types";

export default function Invoices() {
  const { t, locale } = useAppCtx();
  const [rows, setRows] = useState<Invoice[] | null>(null);
  useEffect(() => { get<{ invoices: Invoice[] }>("invoices").then((r) => r.ok && setRows(r.data.invoices)); }, []);
  return (
    <>
      <PageHeader title={t.invoices.title} />
      {!rows ? <Skeleton className="h-64 w-full" /> : rows.length === 0 ? <Card className="p-8 text-center text-muted">{t.invoices.empty}</Card> : (
        <Card className="divide-y divide-line">
          {rows.map((i) => (
            <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <Link href={`/${locale}/dashboard/jobs/${i.jobId}`} className="hover:text-primary">
                <p className="font-semibold">{i.number} · {i.client?.name ?? "–"}</p>
                <p className="text-sm text-muted">{date(i.issuedAt, locale)}{i.dueDate ? ` · ${fill(t.invoices.due, { date: date(i.dueDate, locale) })}` : ""}</p>
              </Link>
              <div className="flex items-center gap-3 text-sm">
                <span>{t.common.total} <b dir="ltr">{money(i.total, i.currency, locale)}</b></span>
                <span>{t.invoices.balance} <b dir="ltr">{money(i.balance, i.currency, locale)}</b></span>
                <Badge tone={invoiceTone(i.status)}>{t.status.invoice[i.status]}</Badge>
                <a href={fileUrl(`invoices/${i.id}/pdf`)} target="_blank" rel="noreferrer" aria-label="PDF" className="rounded-full p-2 hover:bg-ivory"><FileDown className="h-4 w-4" /></a>
              </div>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}

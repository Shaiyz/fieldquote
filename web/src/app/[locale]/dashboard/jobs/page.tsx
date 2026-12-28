"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { get } from "@/lib/api";
import { cn } from "@/lib/cn";
import { money } from "@/lib/format";
import { useAppCtx } from "@/components/app-context";
import { Badge, Card, PageHeader, Skeleton } from "@/components/ui";
import { jobTone } from "@/components/tones";
import type { Job } from "@/lib/types";

export default function Jobs() {
  const { t, locale, me } = useAppCtx();
  const j = t.jobs;
  const [rows, setRows] = useState<Job[] | null>(null);
  useEffect(() => { get<{ jobs: Job[] }>("jobs").then((r) => r.ok && setRows(r.data.jobs)); }, []);
  const cur = me?.business?.currency ?? "USD";
  return (
    <>
      <PageHeader title={j.title} />
      {!rows ? <Skeleton className="h-64 w-full" /> : rows.length === 0 ? <Card className="p-8 text-center text-muted">{j.empty}</Card> : (
        <Card className="divide-y divide-line">
          {rows.map((x) => (
            <Link key={x.id} href={`/${locale}/dashboard/jobs/${x.id}`} className="grid gap-2 px-5 py-4 hover:bg-ivory sm:grid-cols-[1fr_auto_auto_auto] sm:items-center sm:gap-6">
              <div><p className="font-semibold text-ink"><span className="me-2 font-mono text-xs text-muted">{x.number}</span>{x.title}</p><p className="text-sm text-muted">{x.client?.name ?? "–"}</p></div>
              <p className="text-sm"><span className="text-muted">{j.contract} </span><b dir="ltr">{money(x.costing.contract, cur, locale)}</b></p>
              <p className={cn("text-sm font-semibold", x.costing.overBudget ? "text-error" : "text-success")}>{j.margin} {x.costing.marginPct}%</p>
              <Badge tone={jobTone(x.status)}>{t.status.job[x.status]}</Badge>
            </Link>
          ))}
        </Card>
      )}
    </>
  );
}

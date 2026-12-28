"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Mic } from "lucide-react";
import { get } from "@/lib/api";
import { dateTime, money } from "@/lib/format";
import { fill } from "@/i18n/dict";
import { useAppCtx } from "@/components/app-context";
import { Badge, Card, PageHeader, Skeleton, buttonClass } from "@/components/ui";

type D = { currency: string; quotes: { created: number; sent: number; approved: number; winRate: number | null; medianMinutesToSend: number | null };
  money: { won: number; collected: number; deposits: number; outstanding: number }; jobs: { open: number; completed: number };
  waiting: { id: string; number: string; title: string; status: string; sentAt: string | null }[];
  activity: { action: string; refId: string | null; at: string }[] };

export default function Home() {
  const { t, locale } = useAppCtx();
  const h = t.home;
  const [d, setD] = useState<D | null>(null);
  useEffect(() => { get<D>("dashboard").then((r) => r.ok && setD(r.data)); }, []);
  const base = `/${locale}/dashboard`;
  if (!d) return <Skeleton className="h-96 w-full" />;
  const tiles: [string, string][] = [
    [h.won, money(d.money.won, d.currency, locale)], [h.collected, money(d.money.collected, d.currency, locale)],
    [h.outstanding, money(d.money.outstanding, d.currency, locale)], [h.winRate, d.quotes.winRate === null ? "–" : `${d.quotes.winRate}%`],
    [h.toSend, d.quotes.medianMinutesToSend === null ? "–" : fill(h.minutes, { n: Math.round(d.quotes.medianMinutesToSend) })], [h.openJobs, String(d.jobs.open)],
  ];
  return (
    <>
      <PageHeader title={h.title} intro={h.last30} actions={<Link href={`${base}/quotes/new`} className={buttonClass("accent", "lg")}><Mic aria-hidden="true" className="h-5 w-5" />{h.newQuote}</Link>} />
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {tiles.map(([k, v]) => <Card key={k} className="p-4"><dt className="text-xs text-muted">{k}</dt><dd className="mt-1 text-xl font-bold text-ink" dir="ltr">{v}</dd></Card>)}
      </dl>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold text-ink">{h.waiting}</h2>
          {d.waiting.length ? (
            <ul className="mt-3 divide-y divide-line">
              {d.waiting.map((q) => (
                <li key={q.id}><Link href={`${base}/quotes/${q.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-primary">
                  <span><span className="font-mono text-xs text-muted">{q.number}</span> {q.title}</span>
                  <Badge tone={q.status === "viewed" ? "info" : "neutral"}>{t.status.quote[q.status as keyof typeof t.status.quote]}</Badge>
                </Link></li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-muted">{h.nothingWaiting}</p>}
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold text-ink">{h.activity}</h2>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {d.activity.map((a, i) => <li key={i} className="flex justify-between gap-3"><span>{h.actions[a.action] ?? a.action}</span><span className="text-muted">{dateTime(a.at, locale)}</span></li>)}
          </ul>
        </Card>
      </div>
    </>
  );
}

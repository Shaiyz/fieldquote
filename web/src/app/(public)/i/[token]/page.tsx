"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { date, money } from "@/lib/format";
import { fill } from "@/i18n/dict";
import { Card, Notice, Skeleton, buttonClass } from "@/components/ui";
import { BrandHeader, Footer, pub, useBrandLocale, type Brand } from "@/components/public-kit";
import type { Invoice } from "@/lib/types";

export default function PublicInvoice() {
  const { token } = useParams<{ token: string }>();
  const params = useSearchParams();
  const [v, setV] = useState<{ business: Brand; invoice: Invoice } | null>(null);
  const [err, setErr] = useState(false);
  const { locale, t } = useBrandLocale(v?.business ?? null);
  const load = useCallback(async () => { const r = await pub<{ business: Brand; invoice: Invoice }>(`invoices/${token}`); if (r.ok) setV(r.data); else setErr(true); }, [token]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request
  useEffect(() => { load(); if (params.get("paid")) [2500, 6000].forEach((ms) => setTimeout(load, ms)); }, [load, params]);
  if (!v) return <main className="mx-auto max-w-2xl p-4">{err ? <Notice tone="error">404</Notice> : <Skeleton className="h-96 w-full" />}</main>;
  const inv = v.invoice;
  const m = (x: number) => money(x, inv.currency, locale);
  return (
    <>
      <BrandHeader b={v.business} t={t} />
      <main id="main" className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <div><h1 className="text-2xl font-bold">{fill(t.pub.invoice, { number: inv.number })}</h1>
          <p className="text-sm text-muted">{inv.client?.name}{inv.dueDate ? ` · ${fill(t.invoices.due, { date: date(inv.dueDate, locale) })}` : ""}</p></div>
        <Card className="p-4 text-sm">
          <ul className="divide-y divide-line">{inv.lines.map((l, i) => <li key={i} className="flex justify-between gap-3 py-2"><span>{l.name} <span className="text-muted">× {l.qty} {l.unit}</span></span><span dir="ltr">{m(l.total)}</span></li>)}</ul>
          {[[t.common.subtotal, inv.subtotal], [t.common.tax, inv.tax], [t.common.total, inv.total], [t.invoices.paid, -inv.paid]].map(([k, val]) => (
            <div key={k as string} className="flex justify-between pt-1.5"><span className="text-muted">{k}</span><span dir="ltr">{m(val as number)}</span></div>))}
          <div className="mt-2 flex justify-between border-t border-line pt-2 text-lg font-bold"><span>{t.invoices.balance}</span><span dir="ltr">{m(inv.balance)}</span></div>
        </Card>
        {inv.balance <= 0 ? <Notice tone="success"><span className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5" />{t.pub.invoicePaid}</span></Notice> : (
          <>
            {v.business.onlinePayments ? <button type="button" className={buttonClass("accent", "lg")} onClick={async () => {
              const r = await pub<{ checkoutUrl: string }>(`invoices/${token}/pay`, {}); if (r.ok) window.location.href = r.data.checkoutUrl; }}>{fill(t.pub.payBalance, { amount: m(inv.balance) })}</button> : null}
            {v.business.bankDetails ? <div className="rounded-2xl bg-white p-4 text-sm"><p className="font-semibold">{t.pub.bank}</p><p className="whitespace-pre-wrap text-muted" dir="auto">{v.business.bankDetails}</p></div> : null}
          </>
        )}
      </main>
      <Footer t={t} />
    </>
  );
}

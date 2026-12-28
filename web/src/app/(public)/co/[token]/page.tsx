"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { money } from "@/lib/format";
import { fill } from "@/i18n/dict";
import { Card, Checkbox, Field, Input, Notice, Skeleton, buttonClass } from "@/components/ui";
import { BrandHeader, Footer, SignaturePad, pub, useBrandLocale, type Brand } from "@/components/public-kit";
import type { ChangeOrder } from "@/lib/types";

type View = { business: Brand; currency: string; job: { title: string; number: string }; changeOrder: ChangeOrder };

export default function PublicChangeOrder() {
  const { token } = useParams<{ token: string }>();
  const [v, setV] = useState<View | null>(null);
  const { locale, t } = useBrandLocale(v?.business ?? null);
  const p = t.pub;
  const [name, setName] = useState("");
  const [sig, setSig] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await pub<View>(`change-orders/${token}`); if (r.ok) setV(r.data); else setErr("404"); }, [token]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request
  useEffect(() => { load(); }, [load]);
  if (!v) return <main className="mx-auto max-w-2xl p-4">{err ? <Notice tone="error">{err}</Notice> : <Skeleton className="h-96 w-full" />}</main>;
  const co = v.changeOrder;
  const m = (x: number) => money(x, v.currency, locale);
  return (
    <>
      <BrandHeader b={v.business} t={t} />
      <main id="main" className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <div><p className="text-sm text-muted">{fill(p.changeOrder, { number: co.number })} · {fill(p.forJob, { number: v.job.number, title: v.job.title })}</p>
          <h1 className="mt-1 text-2xl font-bold">{co.title}</h1>{co.reason ? <p className="mt-2 text-[15px]">{co.reason}</p> : null}</div>
        <Card className="p-4 text-sm">
          <ul className="divide-y divide-line">{co.lines.map((l, i) => <li key={i} className="flex justify-between gap-3 py-2"><span>{l.name} <span className="text-muted">× {l.qty} {l.unit}</span></span><span dir="ltr">{m(l.total)}</span></li>)}</ul>
          <div className="mt-2 flex justify-between border-t border-line pt-2"><span className="text-muted">{t.common.tax}</span><span dir="ltr">{m(co.totals.tax)}</span></div>
          <div className="flex justify-between text-lg font-bold"><span>{t.common.total}</span><span dir="ltr">{m(co.totals.total)}</span></div>
        </Card>
        {co.status === "approved" ? (
          <Card className="flex flex-col gap-3 p-4"><p className="flex items-center gap-2 font-bold text-success"><CheckCircle2 className="h-5 w-5" />{p.coApproved}</p>
            {v.business.onlinePayments && co.totals.total > 0 ? <button type="button" className={buttonClass("accent", "lg")} onClick={async () => {
              const r = await pub<{ checkoutUrl: string }>(`change-orders/${token}/pay`, {}); if (r.ok) window.location.href = r.data.checkoutUrl; }}>{fill(p.payCo, { amount: m(co.totals.total) })}</button> : null}</Card>
        ) : co.status === "declined" ? <Notice tone="info">{p.declined}</Notice> : (
          <Card className="flex flex-col gap-3 p-4">
            <Field label={p.signerName}>{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
            <SignaturePad label={p.drawSign} clearLabel={p.clear} onChange={setSig} />
            <Checkbox checked={agree} onChange={setAgree} label={p.agree} />
            {err ? <Notice tone="error">{err}</Notice> : null}
            <button type="button" disabled={!agree || !sig || name.trim().length < 2} className={buttonClass("accent", "lg")} onClick={async () => {
              const r = await pub(`change-orders/${token}/sign`, { signerName: name, signature: sig, agree, decision: "approve" });
              if (!r.ok) return setErr(p.errors[r.code] ?? t.common.failed); load(); }}>{p.approveCo}</button>
            <button type="button" className="text-sm text-muted underline" onClick={async () => { await pub(`change-orders/${token}/sign`, { signerName: name || "Client", agree: false, decision: "decline" }); load(); }}>{p.decline}</button>
          </Card>
        )}
      </main>
      <Footer t={t} />
    </>
  );
}

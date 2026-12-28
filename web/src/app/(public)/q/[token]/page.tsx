"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { date, money } from "@/lib/format";
import { fill } from "@/i18n/dict";
import { Card, Checkbox, Field, Input, Notice, Skeleton, Textarea, buttonClass } from "@/components/ui";
import { BrandHeader, Footer, SignaturePad, pub, useBrandLocale, type Brand } from "@/components/public-kit";
import type { Quote } from "@/lib/types";

type View = { business: Brand; quote: Quote; deposit: { due: number; paid: number } };

export default function PublicQuote() {
  const { token } = useParams<{ token: string }>();
  const params = useSearchParams();
  const [v, setV] = useState<View | null>(null);
  const [missing, setMissing] = useState(false);
  const { locale, t } = useBrandLocale(v?.business ?? null);
  const p = t.pub;
  const [optionId, setOptionId] = useState<string>("");
  const [addons, setAddons] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [sig, setSig] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    const r = await pub<View>(`quotes/${token}`);
    if (!r.ok) return setMissing(true);
    setV(r.data);
    const qq = r.data.quote;
    setOptionId((cur) => cur || qq.selectedOptionId || qq.options.find((o) => o.recommended)?.id || qq.options[Math.min(1, qq.options.length - 1)]?.id || "");
  }, [token]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request
  useEffect(() => { load(); }, [load]);
  useEffect(() => {   // back from checkout: the webhook may take a moment
    if (params.get("paid")) [2500, 6000].forEach((ms) => setTimeout(load, ms));
  }, [params, load]);

  const q = v?.quote;
  const opt = q?.options.find((o) => o.id === optionId);
  const totals = useMemo(() => {
    if (!q || !opt) return null;
    const picked = q.addons.filter((a) => addons.includes(a.id));
    const extra = picked.reduce((s, a) => s + a.total, 0);
    const extraTax = picked.reduce((s, a) => s + (a.taxable ? (a.total * q.taxRate) / 100 : 0), 0);
    const total = Math.round((opt.totals.total + extra + extraTax) * 100) / 100;
    return { total, tax: opt.totals.tax + extraTax, deposit: Math.round(total * q.depositPct) / 100 };
  }, [q, opt, addons]);

  if (missing) return <main className="mx-auto max-w-md p-8"><Notice tone="error">404</Notice></main>;
  if (!v || !q) return <main className="mx-auto max-w-2xl p-4"><Skeleton className="h-[30rem] w-full" /></main>;
  const b = v.business;
  const m = (x: number) => money(x, q.currency, locale);
  const depositDue = Math.max(0, Math.round((v.deposit.due - v.deposit.paid) * 100) / 100);

  async function approve() {
    setBusy(true); setErr(null);
    const r = await pub<{ checkoutUrl: string | null }>(`quotes/${token}/approve`, { optionId, addonIds: addons, signerName: name, signerEmail: email || null, signature: sig, agree });
    setBusy(false);
    if (!r.ok) return setErr(p.errors[r.code] ?? t.common.failed);
    if (r.data.checkoutUrl) window.location.href = r.data.checkoutUrl;
    else load();
  }
  async function payDeposit() {
    setBusy(true);
    const r = await pub<{ checkoutUrl: string }>(`quotes/${token}/deposit`, {});
    setBusy(false);
    if (r.ok) window.location.href = r.data.checkoutUrl;
    else setErr(t.common.failed);
  }

  return (
    <>
      <BrandHeader b={b} t={t} />
      <main id="main" className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <div>
          <p className="text-sm text-muted">{fill(p.estimate, { number: q.number })}{q.client ? ` · ${fill(p.for, { name: q.client.name })}` : ""}</p>
          <h1 className="mt-1 text-2xl font-bold text-ink">{q.title}</h1>
          {q.validUntil && q.status !== "approved" ? <p className="text-sm text-muted">{fill(p.validUntil, { date: date(q.validUntil, locale) })}</p> : null}
          {q.scope ? <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-ink">{q.scope}</p> : null}
        </div>

        {q.status === "approved" ? (
          <Card className="flex flex-col gap-3 p-5">
            <p className="flex items-center gap-2 text-lg font-bold text-success"><CheckCircle2 className="h-6 w-6" />{p.approved}</p>
            <p className="text-sm text-muted">{fill(p.approvedBody, { business: b.name })}</p>
            {depositDue > 0 && b.onlinePayments ? <button type="button" disabled={busy} onClick={payDeposit} className={buttonClass("accent", "lg")}>{fill(p.payDeposit, { amount: m(depositDue) })}</button>
              : v.deposit.paid > 0 ? <Notice tone="success">{p.depositPaid}</Notice> : null}
            {depositDue > 0 && b.bankDetails ? <Bank t={t} b={b} /> : null}
          </Card>
        ) : q.status === "declined" ? <Notice tone="info">{p.declined}</Notice> : q.status === "expired" ? <Notice tone="warning">{fill(p.expired, { business: b.name })}</Notice> : (
          <>
            {q.options.length > 1 ? <h2 className="font-semibold text-ink">{p.chooseOption}</h2> : null}
            <div className="flex flex-col gap-3" role="radiogroup" aria-label={p.chooseOption}>
              {q.options.map((o) => (
                <label key={o.id} className={cn("flex cursor-pointer flex-col gap-2 rounded-[var(--radius-card)] border-2 bg-white p-4", o.id === optionId ? "border-primary" : "border-line")}>
                  <span className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-3"><input type="radio" name="option" checked={o.id === optionId} onChange={() => setOptionId(o.id)} className="h-5 w-5 accent-[var(--color-primary)]" />
                      <span className="font-semibold text-ink">{o.tier !== "single" && o.name !== t.editor.tiers[o.tier] ? `${t.editor.tiers[o.tier]} · ` : ""}{o.name}</span></span>
                    <span className="flex items-center gap-2">{o.recommended ? <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-white">{t.editor.recommended}</span> : null}
                      <span className="font-bold text-ink" dir="ltr">{m(o.totals.total)}</span></span>
                  </span>
                  {o.description ? <span className="text-sm text-muted">{o.description}</span> : null}
                  {o.id === optionId ? (
                    <ul className="divide-y divide-line border-t border-line text-sm">{o.lines.map((l) => (
                      <li key={l.id} className="flex justify-between gap-3 py-1.5"><span>{l.name} <span className="text-muted">× {l.qty} {l.unit}</span></span><span dir="ltr">{m(l.total)}</span></li>
                    ))}</ul>
                  ) : null}
                </label>
              ))}
            </div>
            {q.addons.length ? (
              <Card className="flex flex-col gap-2 p-4">
                <h2 className="font-semibold text-ink">{p.addons}</h2>
                {q.addons.map((a) => <Checkbox key={a.id} checked={addons.includes(a.id)} onChange={(c) => setAddons(c ? [...addons, a.id] : addons.filter((x) => x !== a.id))}
                  label={<span className="flex w-full justify-between gap-3">{a.name}<span dir="ltr" className="font-medium">+ {m(a.total)}</span></span>} />)}
              </Card>
            ) : null}
            {totals ? (
              <Card className="flex flex-col gap-1.5 p-4 text-sm">
                <div className="flex justify-between"><span className="text-muted">{t.common.tax}</span><span dir="ltr">{m(totals.tax)}</span></div>
                <div className="flex justify-between text-lg font-bold"><span>{p.yourTotal}</span><span dir="ltr">{m(totals.total)}</span></div>
                {totals.deposit > 0 ? <div className="flex justify-between font-semibold text-accent"><span>{p.depositNow} ({q.depositPct}%)</span><span dir="ltr">{m(totals.deposit)}</span></div> : null}
              </Card>
            ) : null}
            {b.terms ? <p className="whitespace-pre-wrap text-xs text-muted">{b.terms}</p> : null}
            <Card className="flex flex-col gap-3 p-4">
              <h2 className="font-semibold text-ink">{p.sign}</h2>
              <Field label={p.signerName}>{(id) => <Input id={id} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
              <Field label={`${p.signerEmail} (${t.common.optional})`}>{(id) => <Input id={id} type="email" dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
              <SignaturePad label={p.drawSign} clearLabel={p.clear} onChange={setSig} />
              <Checkbox checked={agree} onChange={setAgree} label={p.agree} />
              {err ? <Notice tone="error">{err}</Notice> : null}
              <button type="button" disabled={busy || !agree || name.trim().length < 2 || !sig || !optionId} onClick={approve} className={buttonClass("accent", "lg")}>
                {totals && totals.deposit > 0 && b.onlinePayments ? p.approve : p.approveNoPay}</button>
              {!declining ? <button type="button" onClick={() => setDeclining(true)} className="text-sm text-muted underline">{p.decline}</button> : (
                <div className="flex flex-col gap-2"><Textarea aria-label={p.declineReason} placeholder={p.declineReason} value={reason} onChange={(e) => setReason(e.target.value)} />
                  <button type="button" className={buttonClass("secondary")} onClick={async () => { await pub(`quotes/${token}/decline`, { reason: reason || null }); load(); }}>{p.decline}</button></div>
              )}
            </Card>
          </>
        )}
      </main>
      <Footer t={t} />
    </>
  );
}

function Bank({ t, b }: { t: ReturnType<typeof useBrandLocale>["t"]; b: Brand }) {
  return <div className="rounded-2xl bg-ivory p-3 text-sm"><p className="font-semibold">{t.pub.bank}</p><p className="whitespace-pre-wrap text-muted" dir="auto">{b.bankDetails}</p></div>;
}

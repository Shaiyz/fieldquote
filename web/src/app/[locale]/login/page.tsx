"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ClipboardList } from "lucide-react";
import { get, post } from "@/lib/api";
import { fill } from "@/i18n/dict";
import { Card, Field, Input, Notice, buttonClass } from "@/components/ui";
import { useLocaleDict } from "@/components/use-locale";

export default function Login() {
  const { locale, t } = useLocaleDict();
  const a = t.auth;
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [dev, setDev] = useState<string | null>(null);
  const [devAdmin, setDevAdmin] = useState<string | null>(null);
  useEffect(() => { get<{ adminLogin: boolean; adminEmail: string | null }>("auth/dev").then((r) => r.ok && r.data.adminLogin && setDevAdmin(r.data.adminEmail)); }, []);

  async function adminLogin() {
    setBusy(true);
    const r = await post<{ next: string }>("auth/dev-admin");
    setBusy(false);
    if (r.ok) router.push(`/${locale}${r.data.next}`); else setErr(t.common.failed);
  }

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true); setErr(null);
    const r = await post<{ devCode?: string }>("auth/request-code", { email });
    setBusy(false);
    if (!r.ok) return setErr(r.code === "too_many" ? a.tooMany : t.common.failed);
    setDev(r.data.devCode ?? null);
    setStep("code");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    const r = await post<{ next: string }>("auth/verify", { email, code });
    setBusy(false);
    if (!r.ok) return setErr(a.badCode);
    const qs = new URLSearchParams(window.location.search);
    const trade = qs.get("trade");
    if (qs.get("next") === "referrals" && r.data.next === "/dashboard") return router.push(`/${locale}/dashboard/referrals`);
    router.push(`/${locale}${r.data.next}${trade && r.data.next === "/onboarding" ? `?trade=${encodeURIComponent(trade)}` : ""}`);
  }

  return (
    <main id="main" className="flex flex-1 items-center justify-center bg-ivory px-4 py-16">
      <Card className="w-full max-w-md p-8">
        <Link href={`/${locale}`} className="flex items-center gap-2 text-lg font-bold text-primary-dark">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white"><ClipboardList aria-hidden="true" className="h-4 w-4" /></span>{t.meta.name}
        </Link>
        <h1 className="mt-6 text-2xl font-bold text-ink">{a.title}</h1>
        <p className="mt-1 text-[15px] text-muted">{a.subtitle}</p>
        {step === "email" ? (
          <form onSubmit={send} className="mt-6 flex flex-col gap-4">
            <Field label={a.email}>{(id) => <Input id={id} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
            {err ? <Notice tone="error">{err}</Notice> : null}
            <button disabled={busy || !email} className={buttonClass("accent", "lg")}>{a.sendCode}</button>
          </form>
        ) : (
          <form onSubmit={verify} className="mt-6 flex flex-col gap-4">
            <p className="text-sm text-muted">{fill(a.sent, { email })}</p>
            {dev ? <Notice tone="warning">{fill(a.devCode, { code: dev })}</Notice> : null}
            <Field label={a.code}>{(id) => <Input id={id} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="text-center text-xl tracking-[0.4em]" dir="ltr" />}</Field>
            {err ? <Notice tone="error">{err}</Notice> : null}
            <button disabled={busy || code.length !== 6} className={buttonClass("accent", "lg")}>{a.verify}</button>
            <button type="button" onClick={() => send()} className="text-sm font-semibold text-primary">{a.resend}</button>
          </form>
        )}
        {devAdmin ? (
          <div className="mt-6 border-t border-dashed border-warning/50 pt-4">
            <button type="button" disabled={busy} onClick={adminLogin} className={buttonClass("secondary", "md", "w-full border-warning/60 text-warning")}>{a.devAdmin}</button>
            <p className="mt-1 text-center text-xs text-muted" dir="ltr">{devAdmin}</p>
          </div>
        ) : null}
      </Card>
    </main>
  );
}

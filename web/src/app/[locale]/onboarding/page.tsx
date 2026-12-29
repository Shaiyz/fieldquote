"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { get, post } from "@/lib/api";
import { Card, Checkbox, Field, Input, Notice, Select, buttonClass } from "@/components/ui";
import { useLocaleDict } from "@/components/use-locale";
import { fill } from "@/i18n/dict";
import type { Me } from "@/components/app-context";

const TRADES = ["hvac", "plumbing", "electrical", "roofing", "remodeling", "other"] as const;
const COUNTRIES = ["US", "CA", "SA", "AE"] as const;

export default function Onboarding() {
  const { locale, t } = useLocaleDict();
  const o = t.onboarding;
  const router = useRouter();
  const [form, setForm] = useState({ name: "", trade: "hvac", country: locale === "ar" ? "SA" : "US", phone: "", ownerName: "", starterPriceBook: true, referralCode: "" });
  const [invitedBy, setInvitedBy] = useState<string | null>(null);
  const [refErr, setRefErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);

  useEffect(() => {
    get<Me>("me").then((r) => {
      if (!r.ok) return router.replace(`/${locale}/login`);
      if (r.data.business) return router.replace(`/${locale}/dashboard`);
      const tr = new URLSearchParams(window.location.search).get("trade");
      if (tr && (TRADES as readonly string[]).includes(tr)) setForm((f) => ({ ...f, trade: tr }));
      const ref = document.cookie.split("; ").find((c) => c.startsWith("fq_ref="))?.split("=")[1];
      if (ref) {
        setForm((f) => ({ ...f, referralCode: ref }));
        get<{ valid: boolean; invitedBy?: string }>(`public/referral/${ref}`).then((x) => x.ok && x.data.valid && setInvitedBy(x.data.invitedBy ?? null));
      }
    });
  }, [locale, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setRefErr(null);
    const r = await post("onboarding", { ...form, phone: form.phone || null, ownerName: form.ownerName || null, referralCode: form.referralCode.trim() || null });
    setBusy(false);
    if (!r.ok) return r.code in t.admin.errors ? setRefErr(t.admin.errors[r.code]) : setErr(true);
    document.cookie = "fq_ref=; max-age=0; path=/";
    router.push(`/${locale}/dashboard`);
  }
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <main id="main" className="flex flex-1 items-center justify-center bg-ivory px-4 py-16">
      <Card className="w-full max-w-lg p-8">
        <h1 className="text-2xl font-bold text-ink">{o.title}</h1>
        <p className="mt-1 text-[15px] text-muted">{o.subtitle}</p>
        <form onSubmit={submit} className="mt-6 grid gap-4">
          <Field label={o.name}>{(id) => <Input id={id} required minLength={2} value={form.name} onChange={set("name")} />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={o.trade}>{(id) => <Select id={id} value={form.trade} onChange={set("trade")} options={TRADES.map((x) => ({ value: x, label: t.trades[x] }))} />}</Field>
            <Field label={o.country}>{(id) => <Select id={id} value={form.country} onChange={set("country")} options={COUNTRIES.map((x) => ({ value: x, label: o.countries[x] }))} />}</Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={o.ownerName}>{(id) => <Input id={id} value={form.ownerName} onChange={set("ownerName")} />}</Field>
            <Field label={o.phone}>{(id) => <Input id={id} type="tel" dir="ltr" value={form.phone} onChange={set("phone")} />}</Field>
          </div>
          <Field label={`${o.referralCode} (${t.common.optional})`} hint={invitedBy ? fill(o.invitedBy, { name: invitedBy }) : o.referralHint}>
            {(id) => <Input id={id} dir="ltr" value={form.referralCode} maxLength={20} onChange={(e) => { setInvitedBy(null); setForm({ ...form, referralCode: e.target.value.toUpperCase() }); }} />}
          </Field>
          {refErr ? <Notice tone="error">{refErr}</Notice> : null}
          <Checkbox checked={form.starterPriceBook} onChange={(v) => setForm({ ...form, starterPriceBook: v })} label={o.starter} />
          {err ? <Notice tone="error">{t.common.failed}</Notice> : null}
          <button disabled={busy || form.name.trim().length < 2} className={buttonClass("accent", "lg")}>{o.submit}</button>
        </form>
      </Card>
    </main>
  );
}

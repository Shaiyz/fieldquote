"use client";

import { useEffect, useState } from "react";
import { get, post } from "@/lib/api";
import { fill } from "@/i18n/dict";
import { useAppCtx, type Me } from "@/components/app-context";
import { Badge, Card, Checkbox, Field, Input, Notice, PageHeader, Select, Skeleton, Textarea, buttonClass, useToast } from "@/components/ui";

type PaySettings = { provider: string; active: string | null; platformFeePct: number; testMode: boolean; bankDetails: string | null;
  stripe: { available: boolean; connected: boolean; chargesEnabled: boolean }; tap: { available: boolean; merchantId: string | null } };
type Team = { members: { id: string; email: string; name: string | null; role: string }[]; seats: number };
type Biz = NonNullable<Me["business"]>;

export default function Settings() {
  const { t, reload } = useAppCtx();
  const s = t.settings;
  const toast = useToast();
  const [b, setB] = useState<Biz | null>(null);
  const [pay, setPay] = useState<PaySettings | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [tap, setTap] = useState("");
  const [invite, setInvite] = useState("");
  useEffect(() => {
    get<Biz>("settings").then((r) => r.ok && setB(r.data));
    get<PaySettings>("payments/settings").then((r) => { if (r.ok) { setPay(r.data); setTap(r.data.tap.merchantId ?? ""); } });
    get<Team>("team").then((r) => r.ok && setTeam(r.data));
    if (new URLSearchParams(window.location.search).get("stripe") === "done") post<PaySettings>("payments/stripe/refresh").then((r) => r.ok && setPay(r.data));
  }, []);
  if (!b || !pay || !team) return <Skeleton className="h-[32rem] w-full" />;

  async function save(patch: Partial<Biz>) {
    const r = await post<Biz>("settings", patch);
    if (!r.ok) return toast(t.common.failed, "error");
    setB(r.data); reload(); toast(t.common.saved, "success");
  }
  const blurSave = (key: keyof Biz, numeric = false) => (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const v = numeric ? Number(e.target.value) : e.target.value;
    if (v !== (b[key] ?? "")) save({ [key]: v } as Partial<Biz>);
  };
  const providerName = pay.active === "test" ? s.testMode : pay.active ?? "";

  return (
    <>
      <PageHeader title={s.title} />
      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="font-semibold text-ink sm:col-span-2">{s.company}</h2>
        <Field label={t.onboarding.name}>{(id) => <Input id={id} defaultValue={b.name} onBlur={blurSave("name")} />}</Field>
        <Field label={t.onboarding.trade}>{(id) => <Select id={id} value={b.trade} onChange={(e) => save({ trade: e.target.value })}
          options={(["hvac", "plumbing", "electrical", "roofing", "remodeling", "other"] as const).map((x) => ({ value: x, label: t.trades[x] }))} />}</Field>
        <Field label={t.onboarding.phone}>{(id) => <Input id={id} dir="ltr" defaultValue={b.phone ?? ""} onBlur={blurSave("phone")} />}</Field>
        <Field label={t.clients.email}>{(id) => <Input id={id} dir="ltr" defaultValue={b.email ?? ""} onBlur={blurSave("email")} />}</Field>
        <Field label={t.clients.address}>{(id) => <Input id={id} defaultValue={b.address ?? ""} onBlur={blurSave("address")} />}</Field>
        <Field label={s.license}>{(id) => <Input id={id} defaultValue={b.licenseNo ?? ""} onBlur={blurSave("licenseNo")} />}</Field>
        <Field label={s.currency}>{(id) => <Select id={id} value={b.currency} onChange={(e) => save({ currency: e.target.value })} options={["USD", "CAD", "SAR", "AED"].map((c) => ({ value: c, label: c }))} />}</Field>
        <Field label={s.language}>{(id) => <Select id={id} value={b.locale} onChange={(e) => save({ locale: e.target.value as "en" | "ar" })} options={[{ value: "en", label: "English" }, { value: "ar", label: "العربية" }]} />}</Field>
      </Card>

      <Card className="grid gap-4 p-5 sm:grid-cols-3">
        <h2 className="font-semibold text-ink sm:col-span-3">{s.quoting}</h2>
        <Field label={s.margin}>{(id) => <Input id={id} type="number" min={0} defaultValue={b.defaultMarginPct} onBlur={blurSave("defaultMarginPct", true)} />}</Field>
        <Field label={s.labor}>{(id) => <Input id={id} type="number" min={0} defaultValue={b.laborRate} onBlur={blurSave("laborRate", true)} />}</Field>
        <Field label={t.editor.taxRate}>{(id) => <Input id={id} type="number" min={0} step="0.001" defaultValue={b.taxRate} onBlur={blurSave("taxRate", true)} />}</Field>
        <Field label={s.deposit}>{(id) => <Input id={id} type="number" min={0} max={100} defaultValue={b.depositPct} onBlur={blurSave("depositPct", true)} />}</Field>
        <Field label={s.validDays}>{(id) => <Input id={id} type="number" min={1} defaultValue={b.quoteValidDays} onBlur={blurSave("quoteValidDays", true)} />}</Field>
        <Field label={s.terms} className="sm:col-span-3">{(id) => <Textarea id={id} rows={3} defaultValue={b.terms ?? ""} onBlur={blurSave("terms")} />}</Field>
      </Card>

      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <div className="sm:col-span-2"><h2 className="font-semibold text-ink">{s.followups}</h2><p className="text-sm text-muted">{s.followupsHint}</p></div>
        <div className="sm:col-span-2"><Checkbox checked={b.followupsEnabled} onChange={(v) => save({ followupsEnabled: v })} label={s.followupsOn} /></div>
        <Field label={s.quoteDays} hint="2, 5, 10">{(id) => <Input id={id} dir="ltr" defaultValue={b.quoteFollowupDays.join(", ")}
          onBlur={(e) => save({ quoteFollowupDays: e.target.value.split(/[ ,]+/).filter(Boolean).map(Number).filter((n) => !Number.isNaN(n)) })} />}</Field>
        <Field label={s.invoiceDays} hint="0, 3, 7">{(id) => <Input id={id} dir="ltr" defaultValue={b.invoiceReminderDays.join(", ")}
          onBlur={(e) => save({ invoiceReminderDays: e.target.value.split(/[ ,]+/).filter(Boolean).map(Number).filter((n) => !Number.isNaN(n)) })} />}</Field>
        <fieldset className="flex flex-col gap-2"><legend className="mb-1 text-sm font-medium">{s.channels}</legend>
          {(["email", "sms", "whatsapp"] as const).map((ch) => (
            <Checkbox key={ch} checked={b.followupChannels.includes(ch)} label={t.editor[ch]}
              onChange={(v) => save({ followupChannels: v ? [...b.followupChannels, ch] : b.followupChannels.filter((x) => x !== ch) })} />
          ))}</fieldset>
        <Field label={s.timezone}>{(id) => <Select id={id} value={b.timezone} onChange={(e) => save({ timezone: e.target.value })}
          options={["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Phoenix", "America/Toronto", "America/Vancouver",
            "Asia/Riyadh", "Asia/Dubai"].concat(b.timezone).filter((v, i, a) => a.indexOf(v) === i).map((z) => ({ value: z, label: z.replace("_", " ") }))} />}</Field>
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        <div><h2 className="font-semibold text-ink">{s.pay}</h2><p className="text-sm text-muted">{s.payHint}</p></div>
        <Notice tone={pay.active && pay.active !== "test" ? "success" : "info"}>{pay.active ? fill(s.active, { provider: providerName }) : s.activeNone}</Notice>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2 rounded-2xl border border-line p-4">
            <p className="font-semibold">{s.stripe}</p>
            {!pay.stripe.available ? <p className="text-sm text-muted">{s.stripeOff}</p> : pay.stripe.chargesEnabled ? <Badge tone="success">{s.stripeReady}</Badge> : (
              <button type="button" className={buttonClass("primary", "sm", "self-start")} onClick={async () => {
                const r = await post<{ url: string }>("payments/stripe/connect"); if (r.ok) window.location.href = r.data.url; else toast(t.common.failed, "error");
              }}>{pay.stripe.connected ? s.stripeContinue : s.stripeConnect}</button>
            )}
          </div>
          <div className="flex flex-col gap-2 rounded-2xl border border-line p-4">
            <p className="font-semibold">{s.tap}</p>
            {!pay.tap.available ? <p className="text-sm text-muted">{s.tapOff}</p> : (
              <div className="flex gap-2"><Input aria-label={s.tapMerchant} placeholder={s.tapMerchant} dir="ltr" value={tap} onChange={(e) => setTap(e.target.value)} />
                <button type="button" className={buttonClass("primary", "sm")} onClick={async () => {
                  const r = await post<PaySettings>("payments/settings", { provider: "tap", tapMerchantId: tap }); if (r.ok) setPay(r.data); else toast(t.common.failed, "error");
                }}>{s.tapSave}</button></div>
            )}
          </div>
        </div>
        <Field label={s.bank}>{(id) => <Textarea id={id} rows={3} dir="auto" defaultValue={b.bankDetails ?? ""} onBlur={blurSave("bankDetails")} />}</Field>
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between"><h2 className="font-semibold text-ink">{s.team}</h2><span className="text-sm text-muted">{fill(s.seats, { used: team.members.length, seats: team.seats })}</span></div>
        <ul className="divide-y divide-line text-sm">{team.members.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 py-2"><span>{m.name ?? m.email} <span className="text-muted">{m.email}</span></span>
            <span className="flex items-center gap-2"><Badge>{s.role[m.role]}</Badge>{m.role !== "owner" ? <button type="button" className={buttonClass("danger", "sm")}
              onClick={async () => { const r = await post<Team>(`team/${m.id}/remove`); if (r.ok) setTeam(r.data); }}>{s.remove}</button> : null}</span></li>
        ))}</ul>
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await post<Team>("team/invite", { email: invite, role: "tech" });
          if (!r.ok) return toast(r.code === "seat_limit" ? t.billing.plans : t.common.failed, "error"); setTeam(r.data); setInvite(""); }}>
          <Input type="email" required aria-label={t.clients.email} placeholder="tech@company.com" dir="ltr" value={invite} onChange={(e) => setInvite(e.target.value)} />
          <button className={buttonClass("primary", "sm")}>{s.invite}</button>
        </form>
      </Card>
    </>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BarChart3, Bell, Camera, Check, CheckCircle2, CircleDollarSign, Clock, FileText, Lightbulb, Mic, PenLine, Sparkles, TriangleAlert } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { fill } from "@/i18n/dict";
import { demoContent, type DemoContent } from "@/i18n/demo";
import { money } from "@/lib/format";
import { cn } from "@/lib/cn";
import { buttonClass } from "@/components/ui";

/** Public guided demo: one sample job, step by step, in a phone frame. Everything is simulated in the browser; nothing is saved. */
export function DemoTour({ locale }: { locale: Locale }) {
  const d = demoContent(locale);
  const [step, setStep] = useState(0);
  const [tier, setTier] = useState(1);
  const [addon, setAddon] = useState(true);
  const top = useRef<HTMLDivElement>(null);
  const m = (v: number) => money(v, d.currency, locale);
  const total = d.options.tiers[tier].total + (addon ? d.options.addonPrice : 0);
  const go = (n: number) => { setStep(Math.max(0, Math.min(d.steps.length - 1, n))); top.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const s = d.steps[step];
  const Prev = locale === "ar" ? ArrowRight : ArrowLeft;
  const Next = locale === "ar" ? ArrowLeft : ArrowRight;

  return (
    <>
      <section className="bg-primary-dark pb-10 pt-12 text-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:px-6">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{d.title}</h1>
          <p className="max-w-2xl text-lg text-white/80">{d.intro}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={buttonClass("accent", "lg")} onClick={() => go(0)}>{d.start}</button>
            <a href="#pitch" className={buttonClass("secondary", "lg", "border-white/30 bg-white/10 text-white hover:bg-white/20")}>{d.skipToPitch}</a>
          </div>
        </div>
      </section>

      <section ref={top} className="mx-auto max-w-6xl scroll-mt-20 px-4 py-8 sm:px-6">
        <nav aria-label="Demo steps" className="flex gap-1.5 overflow-x-auto pb-2">
          {d.steps.map((x, i) => (
            <button key={x.key} type="button" onClick={() => go(i)} aria-current={i === step ? "step" : undefined}
              className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium",
                i === step ? "bg-primary text-white" : i < step ? "bg-success-soft text-success" : "bg-white text-muted hover:text-ink")}>
              {i < step ? <Check className="h-3.5 w-3.5" /> : <span className="text-xs">{i + 1}</span>}{x.label}
            </button>
          ))}
        </nav>

        <div className="mt-6 grid items-start gap-8 lg:grid-cols-[1fr_380px]">
          <div className="flex flex-col gap-4 lg:pt-6">
            <p className="text-sm font-semibold text-accent">{fill(d.stepOf, { n: step + 1, total: d.steps.length })}</p>
            <h2 className="text-2xl font-bold text-ink sm:text-3xl">{s.title}</h2>
            <p className="text-lg text-muted">{s.body}</p>
            <p className="flex items-start gap-2 rounded-2xl bg-white p-4 text-[15px] text-ink"><Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-accent" />{s.point}</p>
            <div className="mt-2 flex gap-2">
              {step > 0 ? <button type="button" className={buttonClass("secondary")} onClick={() => go(step - 1)}><Prev className="h-4 w-4" />{d.back}</button> : null}
              {step < d.steps.length - 1 ? <button type="button" className={buttonClass("primary")} onClick={() => go(step + 1)}>{d.next}<Next className="h-4 w-4" /></button>
                : <a href="#pitch" className={buttonClass("accent")}>{d.skipToPitch}<Next className="h-4 w-4" /></a>}
            </div>
          </div>
          <Phone>
            {s.key === "record" ? <RecordStep d={d} onDone={() => go(1)} /> : null}
            {s.key === "draft" ? <DraftStep d={d} m={m} /> : null}
            {s.key === "options" ? <OptionsStep d={d} m={m} tier={tier} setTier={setTier} addon={addon} setAddon={setAddon} total={total} /> : null}
            {s.key === "whatsapp" ? <WhatsAppStep d={d} onOpen={() => go(4)} /> : null}
            {s.key === "approve" ? <ApproveStep d={d} m={m} tier={tier} total={total} /> : null}
            {s.key === "job" ? <JobStep d={d} m={m} total={total} /> : null}
            {s.key === "invoice" ? <InvoiceStep d={d} m={m} total={total} /> : null}
            {s.key === "dash" ? <DashStep d={d} m={m} /> : null}
          </Phone>
        </div>
        {step === d.steps.length - 1 ? <div className="mt-6 text-center"><button type="button" className={buttonClass("ghost")} onClick={() => go(0)}>{d.restart}</button></div> : null}
      </section>

      <Pitch d={d} locale={locale} />
    </>
  );
}

function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[380px] rounded-[2.5rem] border-[10px] border-ink bg-white shadow-[var(--shadow-soft)]">
      <div className="mx-auto mt-2 h-1.5 w-20 rounded-full bg-line" />
      <div className="h-[560px] overflow-y-auto p-4">{children}</div>
    </div>
  );
}

function AppBar({ title, d }: { title: string; d: DemoContent }) {
  return <div className="mb-3 flex items-center justify-between border-b border-line pb-2"><b className="text-sm text-ink">{title}</b><span className="text-xs text-muted">{d.company}</span></div>;
}

function RecordStep({ d, onDone }: { d: DemoContent; onDone: () => void }) {
  const [phase, setPhase] = useState<"idle" | "rec" | "text">("idle");
  const [chars, setChars] = useState(0);
  useEffect(() => {
    if (phase === "rec") { const h = setTimeout(() => setPhase("text"), 1600); return () => clearTimeout(h); }
    if (phase === "text" && chars < d.record.transcript.length) { const h = setTimeout(() => setChars((c) => Math.min(d.record.transcript.length, c + 4)), 18); return () => clearTimeout(h); }
  }, [phase, chars, d.record.transcript.length]);
  return (
    <div className="flex flex-col gap-4">
      <AppBar title={d.steps[0].label} d={d} />
      <button type="button" onClick={() => phase === "idle" && setPhase("rec")} aria-label={d.record.tap}
        className={cn("mx-auto flex h-24 w-24 items-center justify-center rounded-full text-white", phase === "rec" ? "animate-pulse bg-error" : "bg-accent")}>
        <Mic className="h-10 w-10" /></button>
      <p className="text-center text-sm font-medium text-muted">{phase === "idle" ? d.record.tap : phase === "rec" ? d.record.recording : "0:31"}</p>
      {phase === "text" ? (
        <>
          <p className="rounded-2xl bg-ivory p-3 text-sm leading-relaxed text-ink" dir="auto">{d.record.transcript.slice(0, chars)}{chars < d.record.transcript.length ? "▍" : ""}</p>
          <div className="flex gap-2">{[0, 1].map((i) => <div key={i} className="flex h-16 w-20 items-center justify-center rounded-xl bg-sky text-primary"><Camera className="h-6 w-6" /></div>)}
            <span className="self-center text-xs text-muted">{d.record.photos}</span></div>
          {chars >= d.record.transcript.length ? <button type="button" className={buttonClass("accent")} onClick={onDone}><Sparkles className="h-4 w-4" />{d.record.draft}</button> : null}
        </>
      ) : null}
    </div>
  );
}

function DraftStep({ d, m }: { d: DemoContent; m: (v: number) => string }) {
  const suggested = d.currency === "SAR" ? 680 : 180;
  const [priced, setPriced] = useState(false);
  const [measured, setMeasured] = useState(false);
  const lines = d.draft.lines.map((l) => (l.flag && priced ? { ...l, price: suggested, flag: false } : l));
  return (
    <div className="flex flex-col gap-3 text-sm">
      <AppBar title={d.draft.title} d={d} />
      <p className="flex items-center gap-1.5 text-xs font-medium text-success"><Clock className="h-3.5 w-3.5" />{d.draft.time}</p>
      <div className="flex items-center justify-between gap-2 rounded-xl bg-sky px-3 py-2 text-xs text-primary">
        <span>{d.draft.measure}</span>
        <button type="button" onClick={() => setMeasured(true)} className={cn("rounded-full px-2.5 py-1 font-semibold", measured ? "bg-success text-white" : "bg-primary text-white")}>
          {measured ? d.draft.confirmed : d.draft.confirm}</button>
      </div>
      <ul className="divide-y divide-line">
        {lines.map((l) => (
          <li key={l.name} className={cn("flex items-center justify-between gap-2 py-2", l.flag && "rounded-lg bg-warning-soft px-2")}>
            <span><span className="text-ink">{l.name}</span> <span className="text-xs text-muted">× {l.qty}</span></span>
            {l.flag ? <button type="button" onClick={() => setPriced(true)} className="flex items-center gap-1 text-xs font-semibold text-warning"><TriangleAlert className="h-3.5 w-3.5" />{m(suggested)}?</button>
              : <b dir="ltr" className="text-ink">{m(l.price)}</b>}
          </li>
        ))}
      </ul>
      {!priced ? <p className="text-xs text-warning">{d.draft.flagNote}</p> : null}
      <div className="flex justify-between border-t border-line pt-2 font-bold"><span>{d.totalLabel}</span><span dir="ltr">{m(lines.reduce((a, l) => a + l.price, 0))}</span></div>
    </div>
  );
}

function OptionsStep({ d, m, tier, setTier, addon, setAddon, total }: { d: DemoContent; m: (v: number) => string; tier: number; setTier: (n: number) => void;
  addon: boolean; setAddon: (v: boolean) => void; total: number }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <AppBar title={d.draft.title} d={d} />
      <p className="text-xs text-muted">{d.options.hint}</p>
      {d.options.tiers.map((o, i) => (
        <button key={o.tier} type="button" onClick={() => setTier(i)}
          className={cn("flex flex-col gap-1 rounded-2xl border-2 p-3 text-start", i === tier ? "border-accent bg-accent/5" : "border-line")}>
          <span className="flex items-center justify-between"><b className="text-ink">{o.tier}</b>{o.tag ? <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-white">{o.tag}</span> : null}</span>
          <span className="text-ink">{o.name}</span><span className="text-xs text-muted">{o.desc}</span>
          <b dir="ltr" className="text-lg text-ink">{m(o.total)}</b>
        </button>
      ))}
      <label className="flex items-center justify-between gap-2 rounded-xl bg-ivory px-3 py-2.5">
        <span className="flex items-center gap-2"><input type="checkbox" checked={addon} onChange={(e) => setAddon(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />{d.options.addon}</span>
        <b dir="ltr">+{m(d.options.addonPrice)}</b></label>
      <div className="flex justify-between font-bold"><span>{d.totalLabel}</span><span dir="ltr">{m(total)}</span></div>
    </div>
  );
}

function WhatsAppStep({ d, onOpen }: { d: DemoContent; onOpen: () => void }) {
  return (
    <div className="-m-4 flex h-[calc(100%+2rem)] flex-col bg-[#efe7dd] text-sm">
      <div className="flex items-center gap-2 bg-[#075e54] px-4 py-3 text-white"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 font-bold">{d.whatsapp.chatName[0]}</span><b>{d.whatsapp.chatName}</b></div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="max-w-[85%] self-start rounded-2xl rounded-ss-none bg-white p-3 shadow-sm">
          <p className="text-ink" dir="auto">{d.whatsapp.message}</p>
          <button type="button" onClick={onOpen} className="mt-2 flex w-full items-center gap-2 rounded-xl bg-[#f0f2f5] p-2 text-start">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-white"><FileText className="h-5 w-5" /></span>
            <span><b className="block text-ink">{d.whatsapp.open}</b><span dir="ltr" className="text-xs text-muted">fieldquote.app/q/7Kx2…</span></span>
          </button>
          <p className="mt-1 text-end text-[11px] text-muted">10:42 ✓✓</p>
        </div>
        <p className="mx-auto mt-auto rounded-full bg-white/70 px-3 py-1 text-[11px] text-muted">{d.whatsapp.sentVia}</p>
      </div>
    </div>
  );
}

function ApproveStep({ d, m, tier, total }: { d: DemoContent; m: (v: number) => string; tier: number; total: number }) {
  const [signed, setSigned] = useState(false);
  const [paid, setPaid] = useState(false);
  const o = d.options.tiers[tier];
  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="-mx-4 -mt-4 mb-1 bg-primary-dark px-4 py-3 text-white"><b>{d.company}</b><p className="text-xs text-white/70">{d.approve.view}</p></div>
      <p className="text-xs font-medium text-muted">{d.approve.pick}</p>
      <div className="rounded-2xl border-2 border-accent p-3"><b>{o.tier}: {o.name}</b><p dir="ltr" className="text-lg font-bold">{m(total)}</p></div>
      <p className="text-xs font-medium text-muted">{d.approve.sign}</p>
      <button type="button" onClick={() => setSigned(true)} className="flex h-24 items-center justify-center rounded-2xl border-2 border-dashed border-line bg-ivory" aria-label={d.approve.signHere}>
        {signed ? <svg viewBox="0 0 200 60" className="h-16 w-48 text-ink"><path d="M10 40 C 30 5, 45 55, 60 30 S 85 10, 95 35 S 120 50, 135 25 S 165 15, 190 30" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="[stroke-dasharray:400] [stroke-dashoffset:0] animate-[dash_1s_ease-out]" /></svg>
          : <span className="flex items-center gap-1.5 text-muted"><PenLine className="h-4 w-4" />{d.approve.signHere}</span>}
      </button>
      {signed ? <p className="text-xs text-muted">{d.approve.signed}</p> : null}
      <div className="flex justify-between"><span>{d.approve.deposit}</span><b dir="ltr">{m(Math.round(total * 0.3))}</b></div>
      {paid ? <p className="flex items-center gap-2 rounded-2xl bg-success-soft p-3 font-semibold text-success"><CheckCircle2 className="h-5 w-5" />{d.approve.done}</p>
        : <button type="button" disabled={!signed} onClick={() => setPaid(true)} className={buttonClass("accent")}>{d.approve.pay}</button>}
    </div>
  );
}

function JobStep({ d, m, total }: { d: DemoContent; m: (v: number) => string; total: number }) {
  const mat = Math.round(total * 0.42), lab = Math.round(total * 0.16);
  const rows = [[d.job.materials, mat, Math.round(mat * 1.04)], [d.job.labor, lab, Math.round(lab * 0.92)]] as const;
  const revenue = total + d.job.changeAmount;
  const cost = rows.reduce((a, r) => a + r[2], 0) + Math.round(d.job.changeAmount * 0.45);
  return (
    <div className="flex flex-col gap-4 text-sm">
      <AppBar title="J-1042" d={d} />
      {rows.map(([k, q, a]) => (
        <div key={k} className="flex flex-col gap-1">
          <b className="text-ink">{k}</b>
          {([[d.job.quoted, q, "bg-sky"], [d.job.actual, a, "bg-primary"]] as const).map(([lbl, v, c]) => (
            <div key={lbl} className="flex items-center gap-2 text-xs"><span className="w-24 shrink-0 text-muted">{lbl}</span>
              <span className={cn("h-3 rounded-full", c)} style={{ width: `${Math.round((v / (mat * 1.1)) * 100)}%` }} /><span dir="ltr">{m(v)}</span></div>
          ))}
        </div>
      ))}
      <div className="rounded-2xl bg-ivory p-3"><p className="flex items-center gap-1.5 text-xs font-semibold text-success"><CheckCircle2 className="h-4 w-4" />{d.job.change}</p>
        <p className="mt-1 flex justify-between"><span>{d.job.changeName}</span><b dir="ltr">+{m(d.job.changeAmount)}</b></p></div>
      <div className="rounded-2xl bg-success-soft p-4 text-center"><p className="text-xs text-success">{d.job.margin}</p>
        <p className="text-3xl font-bold text-success">{Math.round(((revenue - cost) / revenue) * 100)}%</p><p dir="ltr" className="text-xs text-success">{m(revenue - cost)}</p></div>
    </div>
  );
}

function InvoiceStep({ d, m, total }: { d: DemoContent; m: (v: number) => string; total: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => { if (shown < d.invoice.timeline.length) { const h = setTimeout(() => setShown((s) => s + 1), 900); return () => clearTimeout(h); } }, [shown, d.invoice.timeline.length]);
  const balance = total + d.job.changeAmount - Math.round(total * 0.3);
  const done = shown >= d.invoice.timeline.length;
  return (
    <div className="flex flex-col gap-4 text-sm">
      <AppBar title={d.invoice.title} d={d} />
      <div className="relative rounded-2xl border border-line p-4">
        <p className="text-xs text-muted">{d.client}</p>
        <p className="mt-2 flex justify-between"><span>{d.invoice.balance}</span><b dir="ltr" className="text-lg">{m(done ? 0 : balance)}</b></p>
        {done ? <span className="absolute end-3 top-3 rotate-[-8deg] rounded-lg border-2 border-success px-2 py-0.5 text-xs font-bold uppercase text-success">{d.invoice.paid}</span> : null}
      </div>
      <ol className="flex flex-col gap-3">
        {d.invoice.timeline.slice(0, shown).map((x, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white", i === d.invoice.timeline.length - 1 ? "bg-success" : "bg-primary")}>
              {i === d.invoice.timeline.length - 1 ? <CircleDollarSign className="h-4 w-4" /> : <Bell className="h-4 w-4" />}</span>
            <span><b className="block text-xs text-muted">{x.day}</b>{x.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function DashStep({ d, m }: { d: DemoContent; m: (v: number) => string }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <AppBar title={d.steps[7].label} d={d} />
      <div className="grid grid-cols-2 gap-2">
        {([[d.dash.winRate, "62%", BarChart3], [d.dash.avgTime, "6 min", Clock]] as const).map(([k, v, I]) => (
          <div key={k} className="rounded-2xl bg-ivory p-3"><I className="h-4 w-4 text-primary" /><p className="mt-1 text-xs text-muted">{k}</p><p className="text-xl font-bold text-ink">{v}</p></div>))}
      </div>
      <div className="rounded-2xl bg-primary p-4 text-white"><p className="text-xs text-white/70">{d.dash.collected}</p><p dir="ltr" className="text-2xl font-bold">{m(d.currency === "SAR" ? 318500 : 84900)}</p>
        <div className="mt-3 flex h-12 items-end gap-1">{[30, 45, 38, 60, 52, 75, 68, 90].map((h, i) => <span key={i} className="flex-1 rounded-t bg-white/70" style={{ height: `${h}%` }} />)}</div></div>
      <div className="rounded-2xl bg-warning-soft p-3"><p className="flex items-center gap-1.5 text-xs font-semibold text-warning"><Lightbulb className="h-4 w-4" />{d.dash.hint}</p><p className="mt-1 text-ink">{d.dash.hintText}</p></div>
    </div>
  );
}

function Pitch({ d, locale }: { d: DemoContent; locale: Locale }) {
  const p = d.pitch;
  const [n, setN] = useState(10);
  const [plan, setPlan] = useState(1);
  const [terms, setTerms] = useState({ pct: 20, months: 12 });
  useEffect(() => {
    fetch("/api/app/public/referral-program", { cache: "no-store" }).then((r) => r.json()).then((x) => { if (x?.defaultPct != null) setTerms({ pct: x.defaultPct, months: x.months }); }).catch(() => {});
  }, []);
  const prices = [79, 139, 199];
  const monthly = n * prices[plan] * (terms.pct / 100);
  const usd = (v: number) => money(v, "USD", locale);
  const box = "rounded-[var(--radius-card)] border border-line bg-white p-6";
  return (
    <section id="pitch" className="scroll-mt-16 border-t border-line bg-white py-14">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 sm:px-6">
        <div><h2 className="text-3xl font-bold text-ink">{p.title}</h2><p className="mt-2 text-lg text-muted">{p.intro}</p></div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className={box}><h3 className="font-semibold text-ink">{p.whoTitle}</h3>
            <ul className="mt-3 flex flex-col gap-2 text-[15px]">{p.who.map((x) => <li key={x} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />{x}</li>)}</ul></div>
          <div className={box}><h3 className="font-semibold text-ink">{p.lineTitle}</h3>
            <ul className="mt-3 flex flex-col gap-3 text-[15px] text-ink">{p.lines.map((x) => <li key={x} className="rounded-xl bg-ivory p-3">{x}</li>)}</ul></div>
        </div>
        <div className={box}><h3 className="font-semibold text-ink">{p.objTitle}</h3>
          <dl className="mt-3 grid gap-4 sm:grid-cols-2">{p.objections.map((o) => <div key={o.q}><dt className="font-semibold text-ink">{o.q}</dt><dd className="mt-1 text-muted">{o.a}</dd></div>)}</dl></div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className={box}><h3 className="font-semibold text-ink">{p.priceTitle}</h3>
            <div className="mt-3 grid grid-cols-3 gap-2">{p.prices.map((x) => <div key={x.plan} className="rounded-xl bg-ivory p-3 text-center"><b className="block text-ink">{x.plan}</b>
              <span className="block text-lg font-bold text-primary">{x.price}</span><span className="text-xs text-muted">{x.users}</span></div>)}</div>
            <p className="mt-3 text-sm text-muted">{p.trial}</p>
            <h3 className="mt-6 font-semibold text-ink">{p.stepsTitle}</h3>
            <ol className="mt-3 flex flex-col gap-2 text-[15px]">{p.howSteps.map((x, i) => <li key={x} className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">{i + 1}</span>{x}</li>)}</ol>
          </div>
          <div className={box}><h3 className="font-semibold text-ink">{p.earnTitle}</h3><p className="mt-1 text-sm text-muted">{p.earnIntro}</p>
            <label className="mt-5 flex flex-col gap-2 text-sm font-medium text-ink">{p.referrals}: <b className="text-2xl">{n}</b>
              <input type="range" min={1} max={100} value={n} onChange={(e) => setN(Number(e.target.value))} className="accent-[var(--color-accent)]" /></label>
            <div className="mt-4 flex flex-wrap gap-2 text-sm"><span className="self-center text-muted">{p.plan}:</span>
              {p.prices.map((x, i) => <button key={x.plan} type="button" onClick={() => setPlan(i)} className={cn("rounded-full px-3 py-1.5 font-medium", plan === i ? "bg-primary text-white" : "bg-ivory text-ink")}>{x.plan}</button>)}</div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-success-soft p-4"><p dir="ltr" className="text-2xl font-bold text-success">{usd(monthly)}</p><p className="text-xs text-success">{p.perMonth}</p></div>
              <div className="rounded-2xl bg-success-soft p-4"><p dir="ltr" className="text-2xl font-bold text-success">{usd(monthly * Math.min(12, terms.months))}</p><p className="text-xs text-success">{p.perYear}</p></div>
            </div>
            <p className="mt-3 text-xs text-muted">{fill(p.earnNote, { pct: terms.pct, months: terms.months })}</p>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={`/${locale}/login`} className={buttonClass("accent", "lg")}>{p.ctaTrial}</Link>
          <Link href={`/${locale}/login?next=referrals`} className={buttonClass("secondary", "lg")}>{p.ctaPartner}</Link>
        </div>
      </div>
    </section>
  );
}

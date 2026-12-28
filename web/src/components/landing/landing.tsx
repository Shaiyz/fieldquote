import Link from "next/link";
import { Camera, Check, ClipboardList, FileSignature, Hammer, Layers, Mic, Receipt, Wrench, Zap, Droplets, Home, Wind, CreditCard } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { fill, type Dict } from "@/i18n/dict";
import { cn } from "@/lib/cn";

const btn = (v: "accent" | "secondary" | "light") => cn("inline-flex min-h-12 items-center justify-center rounded-full px-6 text-base font-semibold transition-colors",
  v === "accent" ? "bg-accent text-white hover:bg-accent-dark" : v === "light" ? "bg-white text-primary-dark hover:bg-ivory" : "border border-white/30 text-white hover:bg-white/10");
const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-6";
const TRADE_ICONS = { hvac: Wind, plumbing: Droplets, electrical: Zap, roofing: Home, remodeling: Hammer } as const;
const FEATURE_ICONS = [Mic, Layers, FileSignature, ClipboardList, Wrench, Receipt];

export function Landing({ locale, t }: { locale: Locale; t: Dict }) {
  const L = t.landing;
  const fee = process.env.NEXT_PUBLIC_PLATFORM_FEE_PCT || "1";
  return (
    <>
      <SiteHeader locale={locale} t={t} />

      <main id="main">
        <section className="bg-primary-dark pb-20 pt-14 text-white sm:pt-20">
          <div className={cn(wrap, "grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]")}>
            <div className="flex flex-col gap-6">
              <p className="text-sm font-semibold text-accent">{L.eyebrow}</p>
              <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">{L.title}</h1>
              <p className="max-w-xl text-lg leading-relaxed text-white/80">{L.subtitle}</p>
              <div className="flex flex-wrap gap-3">
                <Link href={`/${locale}/login`} className={btn("accent")}>{L.ctaPrimary}</Link>
                <a href="#how" className={btn("secondary")}>{L.ctaSecondary}</a>
              </div>
              <p className="text-sm text-white/60">{L.note}</p>
              <dl className="mt-2 grid max-w-lg grid-cols-3 gap-4 border-t border-white/10 pt-6">
                {L.stats.map((s) => (
                  <div key={s.label}><dt className="sr-only">{s.label}</dt><dd className="text-2xl font-bold">{s.value}</dd><dd className="text-xs text-white/60">{s.label}</dd></div>
                ))}
              </dl>
            </div>
            <HeroCard t={t} />
          </div>
        </section>

        <section id="trades" aria-labelledby="trades-title" className="py-20">
          <div className={wrap}>
            <h2 id="trades-title" className="text-3xl font-bold tracking-tight text-ink">{L.tradesTitle}</h2>
            <p className="mt-3 max-w-2xl text-lg text-muted">{L.tradesSubtitle}</p>
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {L.tradeList.map((tr) => {
                const Icon = TRADE_ICONS[tr.key as keyof typeof TRADE_ICONS];
                return (
                  <li key={tr.key}>
                    <Link href={`/${locale}/${tr.key}`} className="flex h-full flex-col gap-3 rounded-[var(--radius-card)] border border-line p-5 transition-colors hover:border-primary/50 hover:bg-ivory">
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky text-primary"><Icon aria-hidden="true" className="h-5 w-5" /></span>
                      <h3 className="text-lg font-semibold text-ink">{tr.title}</h3>
                      <p className="text-sm leading-relaxed text-muted">{tr.body}</p>
                      <span className="mt-auto text-sm font-semibold text-accent">{L.tradeMore} →</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section id="how" aria-labelledby="how-title" className="bg-ivory py-20">
          <div className={wrap}>
            <h2 id="how-title" className="text-3xl font-bold tracking-tight text-ink">{L.howTitle}</h2>
            <ol className="mt-10 grid gap-5 md:grid-cols-3">
              {L.how.map((s, i) => {
                const Icon = [Mic, ClipboardList, CreditCard][i];
                return (
                  <li key={s.title} className="flex flex-col gap-3 rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-soft)]">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-sm font-bold text-white">{i + 1}</span>
                      <Icon aria-hidden="true" className="h-5 w-5 text-primary" />
                    </div>
                    <h3 className="text-lg font-semibold text-ink">{s.title}</h3>
                    <p className="text-[15px] leading-relaxed text-muted">{s.body}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <section id="features" aria-labelledby="features-title" className="py-20">
          <div className={wrap}>
            <h2 id="features-title" className="text-3xl font-bold tracking-tight text-ink">{L.featuresTitle}</h2>
            <ul className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {L.features.map((f, i) => {
                const Icon = FEATURE_ICONS[i];
                return (
                  <li key={f.title} className="flex gap-4">
                    <Icon aria-hidden="true" className="mt-1 h-6 w-6 shrink-0 text-accent" />
                    <div><h3 className="font-semibold text-ink">{f.title}</h3><p className="mt-1 text-[15px] leading-relaxed text-muted">{f.body}</p></div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section id="pricing" aria-labelledby="pricing-title" className="bg-ivory py-20">
          <div className={wrap}>
            <h2 id="pricing-title" className="text-3xl font-bold tracking-tight text-ink">{L.pricingTitle}</h2>
            <p className="mt-3 max-w-2xl text-lg text-muted">{L.pricingSubtitle}</p>
            <ul className="mt-10 grid gap-5 md:grid-cols-3">
              {L.plans.map((p) => {
                const pop = p.code === "team";
                return (
                  <li key={p.code} className={cn("relative flex flex-col gap-5 rounded-[var(--radius-card)] border bg-white p-7", pop ? "border-primary ring-1 ring-primary" : "border-line")}>
                    {pop ? <span className="absolute -top-3 start-6 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-white">{L.popular}</span> : null}
                    <div>
                      <h3 className="text-xl font-semibold text-ink">{p.name}</h3>
                      <p className="mt-1 text-sm text-muted">{p.blurb}</p>
                      <p className="mt-4 text-4xl font-bold text-ink" dir="ltr">${p.price}<span className="text-base font-normal text-muted"> {L.perMonth}</span></p>
                      <p className="mt-1 text-sm font-medium text-primary">{p.seats}</p>
                    </div>
                    <ul className="flex flex-col gap-2 text-[15px] text-ink">
                      {L.features.slice(0, 5).map((f) => <li key={f.title} className="flex gap-2"><Check aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-success" />{f.title}</li>)}
                    </ul>
                    <Link href={`/${locale}/login`} className={cn("mt-auto inline-flex min-h-12 items-center justify-center rounded-full font-semibold",
                      pop ? "bg-accent text-white hover:bg-accent-dark" : "border border-line text-ink hover:bg-ivory")}>{t.nav.start}</Link>
                  </li>
                );
              })}
            </ul>
            <p className="mt-6 text-sm text-muted">{L.yearly} {fill(L.fee, { pct: fee })}</p>
          </div>
        </section>

        <section id="faq" aria-labelledby="faq-title" className="py-20">
          <div className={cn(wrap, "grid gap-10 lg:grid-cols-[1fr_2fr]")}>
            <h2 id="faq-title" className="text-3xl font-bold tracking-tight text-ink">{L.faqTitle}</h2>
            <div className="flex flex-col gap-3">
              {L.faq.map((f) => (
                <details key={f.q} className="group rounded-2xl border border-line p-5 open:bg-ivory">
                  <summary className="cursor-pointer list-none font-semibold text-ink [&::-webkit-details-marker]:hidden">{f.q}</summary>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="pb-20">
          <div className={wrap}>
            <div className="rounded-[2rem] bg-primary px-6 py-14 text-center text-white">
              <h2 className="mx-auto max-w-2xl text-3xl font-bold">{L.finalTitle}</h2>
              <Link href={`/${locale}/login`} className={cn(btn("accent"), "mt-8")}>{L.ctaPrimary}</Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter locale={locale} t={t} />
    </>
  );
}

function HeroCard({ t }: { t: Dict }) {
  const rows: [string, string][] = [["3 ton 16 SEER condenser", "$2,835.00"], ["Evaporator coil 3 ton", "$877.50"], ["Refrigerant R-410A × 3 lb", "$255.00"], ["Labor: HVAC technician × 6 hr", "$750.00"]];
  return (
    <div aria-hidden="true" dir="ltr" className="relative mx-auto w-full max-w-sm">
      <div className="absolute -start-4 -top-4 flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-primary-dark shadow-lg">
        <Mic className="h-4 w-4 text-accent" /> 0:24 <span className="flex gap-0.5">{[3, 6, 4, 8, 5, 7, 3].map((h, i) => <span key={i} className="w-1 rounded bg-accent" style={{ height: h * 2 }} />)}</span>
      </div>
      <div className="rounded-[1.75rem] bg-white p-5 text-ink shadow-2xl">
        <div className="flex items-center justify-between"><p className="text-xs font-semibold text-muted">Q-1042</p><span className="rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-success">Better</span></div>
        <p className="mt-2 font-semibold">AC replacement, 3 ton</p>
        <div className="mt-3 flex gap-2 text-xs">{[t.editor.tiers.good, t.editor.tiers.better, t.editor.tiers.best].map((x, i) => <span key={x} className={cn("rounded-full px-3 py-1.5 font-semibold", i === 1 ? "bg-primary text-white" : "bg-ivory text-muted")}>{x}</span>)}</div>
        <ul className="mt-4 divide-y divide-line text-sm">{rows.map(([a, b]) => <li key={a} className="flex justify-between gap-3 py-2"><span>{a}</span><span className="font-medium" dir="ltr">{b}</span></li>)}</ul>
        <div className="mt-3 flex justify-between border-t border-line pt-3 font-bold"><span>{t.common.total}</span><span dir="ltr">$4,717.50</span></div>
        <div className="mt-4 rounded-xl bg-ivory p-3 text-xs text-muted"><Camera className="me-1 inline h-3.5 w-3.5" /> 2 photos · <FileSignature className="mx-1 inline h-3.5 w-3.5" /> signed · deposit $1,415.25 paid</div>
      </div>
    </div>
  );
}

export function SiteHeader({ locale, t, otherHref }: { locale: Locale; t: Dict; otherHref?: string }) {
  const other = locale === "en" ? "ar" : "en";
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-primary-dark/95 text-white backdrop-blur">
      <div className={cn(wrap, "flex h-16 items-center justify-between gap-4")}>
        <Link href={`/${locale}`} className="flex items-center gap-2 text-lg font-bold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent"><ClipboardList aria-hidden="true" className="h-4.5 w-4.5" /></span>
          {t.meta.name}
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-6 text-sm font-medium text-white/80 md:flex">
          <a href={`/${locale}#trades`} className="hover:text-white">{t.nav.trades}</a><a href={`/${locale}#how`} className="hover:text-white">{t.nav.how}</a>
          <a href={`/${locale}#features`} className="hover:text-white">{t.nav.features}</a><a href={`/${locale}#pricing`} className="hover:text-white">{t.nav.pricing}</a>
          <a href={`/${locale}#faq`} className="hover:text-white">{t.nav.faq}</a>
        </nav>
        <div className="flex items-center gap-2 text-sm">
          <Link href={otherHref ?? `/${other}`} className="rounded-full px-3 py-2 text-white/80 hover:bg-white/10 hover:text-white">{t.nav.lang}</Link>
          <Link href={`/${locale}/login`} className="hidden rounded-full px-3 py-2 font-semibold hover:bg-white/10 sm:inline-flex">{t.nav.login}</Link>
          <Link href={`/${locale}/login`} className="inline-flex min-h-10 items-center rounded-full bg-accent px-4 font-semibold hover:bg-accent-dark">{t.nav.start}</Link>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ locale, t }: { locale: Locale; t: Dict }) {
  const L = t.landing;
  return (
    <footer className="border-t border-line py-10 text-sm text-muted">
      <div className={cn(wrap, "flex flex-wrap items-center justify-between gap-4")}>
        <p><b className="text-ink">{t.meta.name}</b> · {L.footer}</p>
        <p className="flex flex-wrap gap-3">{L.tradeList.map((tr) => <Link key={tr.key} href={`/${locale}/${tr.key}`} className="hover:text-primary">{tr.title}</Link>)}</p>
      </div>
    </footer>
  );
}

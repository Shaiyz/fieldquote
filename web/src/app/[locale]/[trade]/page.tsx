import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Mic } from "lucide-react";
import { hasLocale, locales, type Locale } from "@/i18n/config";
import { dictFor } from "@/i18n/dict";
import { TRADE_SLUGS, isTrade, tradePage } from "@/i18n/trades";
import { SiteFooter, SiteHeader } from "@/components/landing/landing";
import { money } from "@/lib/format";
import { cn } from "@/lib/cn";

export const dynamicParams = false;

export function generateStaticParams() {
  return locales.flatMap((locale) => TRADE_SLUGS.map((trade) => ({ locale, trade })));
}

type P = { params: Promise<{ locale: string; trade: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, trade } = await params;
  if (!hasLocale(locale) || !isTrade(trade)) return {};
  const p = tradePage(locale, trade);
  return { title: p.seoTitle, description: p.seoDescription, alternates: { languages: { en: `/en/${trade}`, ar: `/ar/${trade}` } } };
}

const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-6";

export default async function TradeLanding({ params }: P) {
  const { locale, trade } = await params;
  if (!hasLocale(locale) || !isTrade(trade)) notFound();
  const t = dictFor(locale as Locale);
  const p = tradePage(locale as Locale, trade);
  const cur = locale === "ar" ? "SAR" : "USD";
  const signup = `/${locale}/login?trade=${trade}`;
  return (
    <>
      <SiteHeader locale={locale as Locale} t={t} otherHref={`/${locale === "en" ? "ar" : "en"}/${trade}`} />
      <main id="main">
        <section className="bg-primary-dark pb-16 pt-12 text-white sm:pt-16">
          <div className={cn(wrap, "grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]")}>
            <div className="flex flex-col gap-5">
              <p className="text-sm font-semibold text-accent">{p.eyebrow}</p>
              <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">{p.h1}</h1>
              <p className="max-w-xl text-lg leading-relaxed text-white/80">{p.sub}</p>
              <div className="flex flex-wrap gap-3">
                <Link href={signup} className="inline-flex min-h-12 items-center rounded-full bg-accent px-6 font-semibold hover:bg-accent-dark">{p.cta}</Link>
                <Link href={`/${locale}#pricing`} className="inline-flex min-h-12 items-center rounded-full border border-white/30 px-6 font-semibold hover:bg-white/10">{t.nav.pricing}</Link>
              </div>
              <p className="text-sm text-white/60">{t.landing.note}</p>
            </div>
            <div className="rounded-[1.75rem] bg-white p-5 text-ink shadow-2xl">
              <p className="flex items-start gap-2 rounded-xl bg-ivory p-3 text-sm text-muted"><Mic aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{p.example.say}</p>
              <p className="mt-3 font-semibold">{p.example.title}</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-3">{p.example.tiers.map((x) => (
                <li key={x.name} className={cn("rounded-xl border p-2.5 text-xs", x === p.example.tiers[1] ? "border-primary bg-sky" : "border-line")}>
                  <span className="block font-semibold text-ink">{x.name}</span><span className="text-muted" dir="ltr">{money(x.total, cur, locale as Locale)}</span></li>
              ))}</ul>
              <p className="mt-4 text-xs font-medium text-muted">{t.landing.mainLines}</p>
              <ul className="mt-1 divide-y divide-line text-sm">{p.example.lines.map(([n, q, tot]) => (
                <li key={n} className="flex justify-between gap-3 py-1.5"><span>{n} <span className="text-muted">× {q}</span></span><span dir="ltr">{money(tot, cur, locale as Locale)}</span></li>
              ))}</ul>
            </div>
          </div>
        </section>

        <section className="py-16">
          <div className={wrap}>
            <ul className="grid gap-5 md:grid-cols-3">{p.pains.map((x) => (
              <li key={x.title} className="rounded-[var(--radius-card)] border border-line p-6"><h2 className="text-lg font-semibold text-ink">{x.title}</h2>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{x.body}</p></li>
            ))}</ul>
          </div>
        </section>

        <section className="bg-ivory py-16">
          <div className={wrap}>
            <h2 className="text-3xl font-bold tracking-tight text-ink">{t.landing.howTitle}</h2>
            <ol className="mt-8 grid gap-5 md:grid-cols-3">{t.landing.how.map((s, i) => (
              <li key={s.title} className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-soft)]">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-sm font-bold text-white">{i + 1}</span>
                <h3 className="mt-3 font-semibold text-ink">{s.title}</h3><p className="mt-1 text-[15px] text-muted">{s.body}</p></li>
            ))}</ol>
            <ul className="mt-10 grid gap-6 md:grid-cols-3">{p.features.map((f) => (
              <li key={f.title} className="flex gap-3"><Check aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-success" />
                <div><h3 className="font-semibold text-ink">{f.title}</h3><p className="mt-1 text-[15px] text-muted">{f.body}</p></div></li>
            ))}</ul>
          </div>
        </section>

        <section className="py-16">
          <div className={cn(wrap, "grid gap-10 lg:grid-cols-[1fr_2fr]")}>
            <h2 className="text-3xl font-bold tracking-tight text-ink">{t.landing.faqTitle}</h2>
            <div className="flex flex-col gap-3">{p.faq.map((f) => (
              <details key={f.q} className="rounded-2xl border border-line p-5 open:bg-ivory">
                <summary className="cursor-pointer list-none font-semibold text-ink [&::-webkit-details-marker]:hidden">{f.q}</summary>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{f.a}</p></details>
            ))}</div>
          </div>
        </section>

        <section className="pb-16">
          <div className={wrap}>
            <div className="rounded-[2rem] bg-primary px-6 py-12 text-center text-white">
              <h2 className="mx-auto max-w-2xl text-3xl font-bold">{t.landing.finalTitle}</h2>
              <Link href={signup} className="mt-6 inline-flex min-h-12 items-center rounded-full bg-accent px-6 font-semibold hover:bg-accent-dark">{p.cta}</Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter locale={locale as Locale} t={t} />
    </>
  );
}

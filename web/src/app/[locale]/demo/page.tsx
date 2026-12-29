import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { dictFor } from "@/i18n/dict";
import { demoContent } from "@/i18n/demo";
import { SiteFooter, SiteHeader } from "@/components/landing/landing";
import { DemoTour } from "@/components/demo-tour";

type P = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  const d = demoContent(locale);
  return { title: d.seoTitle, description: d.intro, alternates: { languages: { en: "/en/demo", ar: "/ar/demo" } } };
}

export default async function DemoPage({ params }: P) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  const t = dictFor(locale as Locale);
  return (
    <>
      <SiteHeader locale={locale as Locale} t={t} otherHref={`/${locale === "en" ? "ar" : "en"}/demo`} />
      <main id="main" className="bg-ivory"><DemoTour locale={locale as Locale} /></main>
      <SiteFooter locale={locale as Locale} t={t} />
    </>
  );
}

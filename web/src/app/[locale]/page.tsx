import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { dictFor } from "@/i18n/dict";
import { Landing } from "@/components/landing/landing";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  return <Landing locale={locale} t={dictFor(locale)} />;
}

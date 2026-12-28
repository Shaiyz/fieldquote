import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "@fontsource-variable/inter";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "../globals.css";
import { dirOf, hasLocale, locales } from "@/i18n/config";
import { dictFor } from "@/i18n/dict";
import { ToastProvider } from "@/components/ui";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  const t = dictFor(locale);
  return { title: { default: t.meta.title, template: `%s · ${t.meta.name}` }, description: t.meta.description,
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
    alternates: { languages: { en: "/en", ar: "/ar" } } };
}

export const viewport: Viewport = { themeColor: "#1f3a5f", width: "device-width", initialScale: 1 };

export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  return (
    <html lang={locale} dir={dirOf(locale)} className="h-full">
      <body className="flex min-h-full flex-col bg-white"><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}

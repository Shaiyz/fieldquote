"use client";

import { useParams } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { dictFor } from "@/i18n/dict";

export function useLocaleDict() {
  const p = useParams<{ locale: string }>();
  const locale: Locale = p?.locale && hasLocale(p.locale) ? p.locale : "en";
  return { locale, t: dictFor(locale) };
}

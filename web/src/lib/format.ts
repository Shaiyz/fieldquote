import { intlLocale, type Locale } from "@/i18n/config";

export function money(v: number | null | undefined, currency: string, locale: Locale) {
  return new Intl.NumberFormat(intlLocale(locale), { style: "currency", currency, maximumFractionDigits: 2 }).format(v ?? 0);
}

export function date(iso: string | null | undefined, locale: Locale) {
  if (!iso) return "";
  return new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "medium" }).format(new Date(iso));
}

export function dateTime(iso: string | null | undefined, locale: Locale) {
  if (!iso) return "";
  return new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

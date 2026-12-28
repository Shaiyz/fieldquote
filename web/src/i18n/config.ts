export const locales = ["en", "ar"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";
export const LOCALE_COOKIE = "FQ_LOCALE";
export const hasLocale = (v: string): v is Locale => (locales as readonly string[]).includes(v);
export const dirOf = (l: Locale) => (l === "ar" ? "rtl" : "ltr");
export const intlLocale = (l: Locale) => (l === "ar" ? "ar-SA-u-nu-latn" : "en-US");

import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, defaultLocale, hasLocale, locales, type Locale } from "@/i18n/config";

function pick(req: NextRequest): Locale {
  const saved = req.cookies.get(LOCALE_COOKIE)?.value;
  if (saved && hasLocale(saved)) return saved;
  const langs = (req.headers.get("accept-language") ?? "").split(",").map((p) => p.trim().split(";")[0].split("-")[0].toLowerCase());
  return (langs.find((l) => hasLocale(l)) as Locale | undefined) ?? defaultLocale;
}

/** Marketing and app pages live under /en or /ar. Client links (/q, /co, /i, /pay), referral links (/r) and partner pages (/p) don't: they follow the company's language. */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (locales.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`))) return;
  if (/^\/(q|co|i|pay|p|r)\//.test(pathname)) return;
  const url = req.nextUrl.clone();
  url.pathname = `/${pick(req)}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!api|_next|.*\\..*).*)"] };

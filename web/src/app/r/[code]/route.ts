import { NextResponse, type NextRequest } from "next/server";

/** Referral link: /r/CODE remembers the code for 60 days and opens the landing page. Onboarding reads the cookie. */
export function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  return params.then(({ code }) => {
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    const url = req.nextUrl.clone();
    url.pathname = "/";
    url.search = clean ? `?ref=${clean}` : "";
    const res = NextResponse.redirect(url);
    if (clean) res.cookies.set("fq_ref", clean, { maxAge: 60 * 86400, path: "/", sameSite: "lax" });
    return res;
  });
}

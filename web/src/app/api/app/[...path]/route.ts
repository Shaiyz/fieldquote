import { NextResponse, type NextRequest } from "next/server";

/**
 * Forwards browser calls to the FastAPI backend with the user's cookies (the session cookie is httpOnly and set by the
 * backend through this route). Keys never reach the browser. Paths are plain segments only.
 */
const SAFE = /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/;
const LIMIT = 40 * 1024 * 1024;
const SLOW = [/^quotes\/draft$/];   // transcription + an AI call with photos

function target(path: string[], search = "") {
  const backend = process.env.BACKEND_API_URL;
  const p = path.join("/");
  if (!backend || !SAFE.test(p)) return null;
  return `${backend.replace(/\/$/, "")}/api/v1/${p}${search}`;
}

function relay(res: Response, body: BodyInit | null) {
  const out = new NextResponse(body, { status: res.status });
  for (const h of ["content-type", "content-disposition"]) {
    const v = res.headers.get(h);
    if (v) out.headers.set(h, v);
  }
  out.headers.set("cache-control", "private, no-store");
  for (const c of res.headers.getSetCookie()) out.headers.append("set-cookie", c);
  return out;
}

function headers(req: NextRequest, contentType?: string) {
  const h: Record<string, string> = { cookie: req.headers.get("cookie") ?? "", "x-forwarded-for": req.headers.get("x-forwarded-for") ?? "",
    "user-agent": req.headers.get("user-agent") ?? "" };
  if (contentType) h["content-type"] = contentType;
  return h;
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const url = target(path);
  if (!url) return NextResponse.json({ error: process.env.BACKEND_API_URL ? "not_found" : "not_configured" }, { status: process.env.BACKEND_API_URL ? 404 : 503 });
  const body = await req.arrayBuffer();
  if (body.byteLength > LIMIT) return NextResponse.json({ error: "too_large" }, { status: 413 });
  try {
    const res = await fetch(url, { method: "POST", headers: headers(req, req.headers.get("content-type") ?? "application/json"), body,
      signal: AbortSignal.timeout(SLOW.some((r) => r.test(path.join("/"))) ? 150_000 : 30_000) });
    return relay(res, await res.arrayBuffer());
  } catch (e) {
    console.error(`[api] POST ${path.join("/")} failed: ${(e as Error).name}`);
    return NextResponse.json({ error: "upstream" }, { status: 502 });
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const url = target(path, req.nextUrl.search);
  if (!url) return NextResponse.json({ error: "not_found" }, { status: 404 });
  try {
    const res = await fetch(url, { headers: headers(req), cache: "no-store", signal: AbortSignal.timeout(30_000) });
    return relay(res, res.body);
  } catch (e) {
    console.error(`[api] GET ${path.join("/")} failed: ${(e as Error).name}`);
    return NextResponse.json({ error: "upstream" }, { status: 502 });
  }
}

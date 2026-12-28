"use client";

import { useEffect, useRef, useState } from "react";
import { Phone } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { dictFor, type Dict } from "@/i18n/dict";

export type Brand = { name: string; trade: string; phone: string | null; email: string | null; address: string | null; licenseNo: string | null; locale: Locale;
  terms: string | null; bankDetails: string | null; onlinePayments: boolean; testPayments: boolean };

export function useBrandLocale(b: Brand | null): { locale: Locale; t: Dict } {
  const locale: Locale = b?.locale === "ar" ? "ar" : "en";
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);
  return { locale, t: dictFor(locale) };
}

export function BrandHeader({ b, t }: { b: Brand; t: Dict }) {
  return (
    <header className="bg-primary-dark text-white">
      <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 px-4 py-4">
        <div><p className="text-lg font-bold">{b.name}</p><p className="text-xs text-white/70">{t.trades[b.trade as keyof typeof t.trades]}{b.licenseNo ? ` · ${b.licenseNo}` : ""}</p></div>
        {b.phone ? <a href={`tel:${b.phone}`} className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-sm" dir="ltr"><Phone className="h-4 w-4" />{b.phone}</a> : null}
      </div>
      {b.testPayments ? <p className="bg-warning px-4 py-1 text-center text-xs font-semibold text-white">{t.pub.testBanner}</p> : null}
    </header>
  );
}

export function Footer({ t }: { t: Dict }) {
  return <p className="py-8 text-center text-xs text-muted">{t.pub.poweredBy}</p>;
}

/** Finger or mouse signature, exported as a PNG data URL. */
export function SignaturePad({ label, clearLabel, onChange }: { label: string; clearLabel: string; onChange: (png: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);
  useEffect(() => {
    const c = ref.current!;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio; c.height = c.offsetHeight * ratio;
    const ctx = c.getContext("2d")!;
    ctx.scale(ratio, ratio); ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#1b2430";
  }, []);
  const pos = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between"><span className="text-sm font-medium text-ink">{label}</span>
        <button type="button" className="text-sm text-primary" onClick={() => { const c = ref.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setEmpty(true); onChange(null); }}>{clearLabel}</button></div>
      <canvas ref={ref} aria-label={label} role="img" className="h-36 w-full touch-none rounded-2xl border-2 border-dashed border-line bg-white"
        onPointerDown={(e) => { drawing.current = true; ref.current!.setPointerCapture(e.pointerId); const [x, y] = pos(e); const ctx = ref.current!.getContext("2d")!; ctx.beginPath(); ctx.moveTo(x, y); }}
        onPointerMove={(e) => { if (!drawing.current) return; const [x, y] = pos(e); const ctx = ref.current!.getContext("2d")!; ctx.lineTo(x, y); ctx.stroke(); if (empty) setEmpty(false); }}
        onPointerUp={() => { drawing.current = false; if (!empty) onChange(ref.current!.toDataURL("image/png")); }} />
    </div>
  );
}

export async function pub<T>(path: string, body?: unknown): Promise<{ ok: true; data: T } | { ok: false; code: string }> {
  try {
    const res = await fetch(`/api/app/public/${path}`, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, data } : { ok: false, code: data?.error ?? String(res.status) };
  } catch {
    return { ok: false, code: "network" };
  }
}

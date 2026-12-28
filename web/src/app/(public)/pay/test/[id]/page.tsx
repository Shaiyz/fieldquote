"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { money } from "@/lib/format";
import { dictFor, fill } from "@/i18n/dict";
import { Card, Notice, buttonClass } from "@/components/ui";
import { pub } from "@/components/public-kit";

/** Dev / test-mode checkout: lets you run the whole flow without Stripe or Tap. The API refuses it in production. */
export default function TestCheckout() {
  const { id } = useParams<{ id: string }>();
  const ret = useSearchParams().get("return") || "/";
  const t = dictFor("en");
  const [p, setP] = useState<{ amount: number; currency: string; business: string; purpose: string; status: string } | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => { pub<NonNullable<typeof p>>(`test-pay/${id}`).then((r) => (r.ok ? setP(r.data) : setErr(true))); }, [id]);
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-6">
      <Card className="flex flex-col gap-3 p-6">
        <h1 className="text-xl font-bold">{t.pub.testPay}</h1>
        <Notice tone="warning">{t.pub.testPayBody}</Notice>
        {err ? <Notice tone="error">404</Notice> : p ? (
          <>
            <p className="text-sm text-muted">{p.business} · {p.purpose}</p>
            <p className="text-3xl font-bold" dir="ltr">{money(p.amount, p.currency, "en")}</p>
            <button type="button" className={buttonClass("accent", "lg")} disabled={p.status === "paid"} onClick={async () => {
              const r = await pub(`test-pay/${id}/complete`, {});
              const safeReturn = ret.startsWith(window.location.origin) || ret.startsWith("/") ? ret : "/";
              if (r.ok) window.location.assign(`${safeReturn}${safeReturn.includes("?") ? "&" : "?"}paid=1`); }}>
              {fill(t.pub.testPayButton, { amount: money(p.amount, p.currency, "en") })}</button>
          </>
        ) : null}
      </Card>
    </main>
  );
}

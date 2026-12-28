"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { get } from "@/lib/api";
import { useAppCtx } from "@/components/app-context";
import { ClientDialog } from "@/components/client-dialog";
import { Card, Input, PageHeader, Skeleton, buttonClass } from "@/components/ui";
import type { Client } from "@/lib/types";

export default function Clients() {
  const { t } = useAppCtx();
  const [rows, setRows] = useState<Client[] | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const h = setTimeout(() => get<{ clients: Client[] }>(`clients?q=${encodeURIComponent(q)}`).then((r) => r.ok && setRows(r.data.clients)), 250);
    return () => clearTimeout(h);
  }, [q]);
  return (
    <>
      <PageHeader title={t.clients.title} actions={<button type="button" onClick={() => setOpen(true)} className={buttonClass("primary")}><Plus className="h-4 w-4" />{t.clients.add}</button>} />
      <Input aria-label={t.common.search} placeholder={t.common.search} value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
      {!rows ? <Skeleton className="h-64 w-full" /> : rows.length === 0 ? <Card className="p-8 text-center text-muted">{t.clients.empty}</Card> : (
        <Card className="divide-y divide-line">
          {rows.map((c) => (
            <div key={c.id} className="grid gap-1 px-5 py-3 text-sm sm:grid-cols-4">
              <b className="text-ink">{c.name}</b><span dir="ltr" className="text-muted">{c.phone ?? ""}</span><span dir="ltr" className="text-muted">{c.email ?? ""}</span><span className="text-muted">{c.address ?? ""}</span>
            </div>
          ))}
        </Card>
      )}
      <ClientDialog open={open} onClose={() => setOpen(false)} onSaved={(c) => setRows([c, ...(rows ?? [])])} />
    </>
  );
}

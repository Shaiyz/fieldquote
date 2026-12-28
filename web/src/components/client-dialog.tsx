"use client";

import { useState } from "react";
import { post } from "@/lib/api";
import { useAppCtx } from "@/components/app-context";
import { Dialog, Field, Input, buttonClass, useToast } from "@/components/ui";
import type { Client } from "@/lib/types";

export function ClientDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (c: Client) => void }) {
  const { t } = useAppCtx();
  const c = t.clients;
  const [f, setF] = useState({ name: "", email: "", phone: "", address: "" });
  const toast = useToast();
  return (
    <Dialog open={open} onClose={onClose} title={c.add}>
      <form className="grid gap-3" onSubmit={async (ev) => {
        ev.preventDefault();
        const r = await post<Client>("clients", { name: f.name, email: f.email || null, phone: f.phone || null, address: f.address || null });
        if (!r.ok) return toast(t.common.failed, "error");
        onSaved(r.data); setF({ name: "", email: "", phone: "", address: "" }); onClose();
      }}>
        <Field label={c.name}>{(id) => <Input id={id} required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
        <Field label={c.email}>{(id) => <Input id={id} type="email" dir="ltr" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>
        <Field label={c.phone}>{(id) => <Input id={id} type="tel" dir="ltr" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />}</Field>
        <Field label={c.address}>{(id) => <Input id={id} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />}</Field>
        <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className={buttonClass("ghost")}>{t.common.cancel}</button><button className={buttonClass("primary")}>{t.common.save}</button></div>
      </form>
    </Dialog>
  );
}

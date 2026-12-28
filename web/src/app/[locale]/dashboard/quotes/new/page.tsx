"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Mic, Square, X } from "lucide-react";
import { get, post, upload } from "@/lib/api";
import { fill } from "@/i18n/dict";
import { useAppCtx } from "@/components/app-context";
import { Card, Field, Notice, PageHeader, Select, Textarea, buttonClass, useToast } from "@/components/ui";
import type { Client, Quote } from "@/lib/types";

export default function NewQuote() {
  const { t, locale } = useAppCtx();
  const n = t.newQuote;
  const router = useRouter();
  const toast = useToast();
  const [clients, setClients] = useState<Client[]>([]);
  const [clientId, setClientId] = useState("");
  const [notes, setNotes] = useState("");
  const [audio, setAudio] = useState<Blob | null>(null);
  const [audioName, setAudioName] = useState("voice.webm");
  const [secs, setSecs] = useState(0);
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioUrl = useMemo(() => (audio ? URL.createObjectURL(audio) : null), [audio]);

  useEffect(() => { get<{ clients: Client[] }>("clients").then((r) => r.ok && setClients(r.data.clients)); }, []);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return setErr(n.noMic);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: BlobPart[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const mime = (r.mimeType || "audio/webm").split(";")[0];
        setAudio(new Blob(chunks, { type: mime }));
        setAudioName(`voice.${mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm"}`);
      };
      r.start();
      setRec(r); setSecs(0); setAudio(null);
      timer.current = setInterval(() => setSecs((s) => s + 1), 1000);
    } catch {
      setErr(n.noMic);
    }
  }
  function stop() {
    rec?.stop(); setRec(null);
    if (timer.current) clearInterval(timer.current);
  }

  async function submit() {
    setBusy(true); setErr(null);
    const f = new FormData();
    f.set("notes", notes);
    if (clientId) f.set("clientId", clientId);
    if (audio) f.set("audio", audio, audioName);
    photos.forEach((p) => f.append("photos", p));
    const r = await upload<Quote>("quotes/draft", f);
    setBusy(false);
    if (!r.ok) return setErr(r.code === "ai_not_configured" ? n.aiOff : t.common.failed);
    router.push(`/${locale}/dashboard/quotes/${r.data.id}`);
  }

  async function blank() {
    const r = await post<Quote>("quotes", { title: t.editor.title, clientId: clientId || null });
    if (!r.ok) return toast(t.common.failed, "error");
    router.push(`/${locale}/dashboard/quotes/${r.data.id}`);
  }

  return (
    <>
      <PageHeader title={n.title} intro={n.subtitle} />
      <Card className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          {rec ? (
            <button type="button" onClick={stop} className={buttonClass("danger", "lg", "border border-error/40")}><Square aria-hidden="true" className="h-5 w-5" />{n.stop} · {fill(n.recording, { s: secs })}</button>
          ) : (
            <button type="button" onClick={start} className={buttonClass("accent", "lg")}><Mic aria-hidden="true" className="h-5 w-5" />{audio ? n.rerecord : n.record}</button>
          )}
          {audio && !rec ? <span className="text-sm font-medium text-success">{fill(n.recorded, { s: secs })}</span> : null}
          <label className="text-sm text-primary underline-offset-2 hover:underline">
            {n.uploadAudio}
            <input type="file" accept="audio/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setAudio(f); setAudioName(f.name); } }} />
          </label>
        </div>
        {audioUrl ? <audio controls src={audioUrl} className="w-full max-w-md" /> : null}

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-ink">{n.photos}</p>
          <div className="flex flex-wrap gap-2">
            {photos.map((p, i) => (
              <div key={i} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
                <img src={URL.createObjectURL(p)} alt="" className="h-20 w-20 rounded-xl object-cover" />
                <button type="button" aria-label={t.common.delete} onClick={() => setPhotos(photos.filter((_, j) => j !== i))}
                  className="absolute -end-2 -top-2 rounded-full bg-ink p-1 text-white"><X className="h-3 w-3" /></button>
              </div>
            ))}
            <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line text-xs text-muted hover:border-primary">
              <Camera aria-hidden="true" className="h-5 w-5" />{n.addPhotos}
              <input type="file" accept="image/*" capture="environment" multiple className="sr-only"
                onChange={(e) => setPhotos([...photos, ...Array.from(e.target.files ?? [])].slice(0, 6))} />
            </label>
          </div>
        </div>

        <Field label={n.notes}>{(id) => <Textarea id={id} rows={4} value={notes} placeholder={n.notesHint} onChange={(e) => setNotes(e.target.value)} />}</Field>
        <Field label={n.client} className="max-w-sm">{(id) => (
          <Select id={id} value={clientId} onChange={(e) => setClientId(e.target.value)}
            options={[{ value: "", label: n.newClient }, ...clients.map((c) => ({ value: c.id, label: c.name }))]} />
        )}</Field>
        {err ? <Notice tone="error">{err}</Notice> : null}
        {busy ? <Notice tone="info">{n.drafting}</Notice> : null}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={submit} disabled={busy || !!rec || !(audio || photos.length || notes.trim())} className={buttonClass("primary", "lg")}>{n.draft}</button>
          <button type="button" onClick={blank} className="text-sm font-semibold text-primary">{n.blank}</button>
        </div>
      </Card>
    </>
  );
}

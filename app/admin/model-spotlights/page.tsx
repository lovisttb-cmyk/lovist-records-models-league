"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Model = { id: string; public_name: string; country: string | null; gender_category: string | null };
type Spotlight = { id: string; model_id: string; headline: string | null; starts_at: string; ends_at: string; display_order: number; is_active: boolean };

function localInput(value: Date) { const d = new Date(value.getTime() - value.getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); }
export default function AdminModelSpotlightsPage() {
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [models, setModels] = useState<Model[]>([]);
  const [spots, setSpots] = useState<Spotlight[]>([]);
  const [modelId, setModelId] = useState("");
  const [headline, setHeadline] = useState("");
  const [starts, setStarts] = useState(localInput(new Date()));
  const [ends, setEnds] = useState(localInput(new Date(Date.now() + 30 * 86400000)));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function load() {
    setLoading(true); setError("");
    try {
      const db = getSupabaseBrowserClient();
      const { data: auth } = await db.auth.getUser();
      if (!auth.user) { setAuthorized(false); return; }
      const { data: profile, error: profileError } = await db.from("profiles").select("account_role").eq("id", auth.user.id).maybeSingle();
      if (profileError) throw profileError;
      const ok = profile?.account_role === "commissioner"; setAuthorized(ok);
      if (!ok) return;
      const [m, s] = await Promise.all([
        db.from("models").select("id,public_name,country,gender_category").eq("status", "approved").eq("is_public", true).eq("adult_eligibility_confirmed", true).order("public_name"),
        db.from("model_spotlights").select("id,model_id,headline,starts_at,ends_at,display_order,is_active").order("starts_at", { ascending: false }),
      ]);
      if (m.error) throw m.error; if (s.error) throw s.error;
      setModels((m.data ?? []) as Model[]); setSpots((s.data ?? []) as Spotlight[]);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load spotlight management."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  async function create() {
    if (!modelId || !starts || !ends || new Date(starts) >= new Date(ends)) { setError("Choose an eligible model and a valid start/end window."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const db = getSupabaseBrowserClient();
      const { data: auth } = await db.auth.getUser();
      const { error: insertError } = await db.from("model_spotlights").insert({ model_id: modelId, headline: headline.trim() || null, starts_at: new Date(starts).toISOString(), ends_at: new Date(ends).toISOString(), display_order: spots.length, is_active: true, created_by: auth.user?.id ?? null });
      if (insertError) throw insertError;
      setMessage("Model spotlight scheduled."); setHeadline(""); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save spotlight."); }
    finally { setBusy(false); }
  }
  async function toggle(item: Spotlight) {
    setBusy(true); setError(""); setMessage("");
    try { const db = getSupabaseBrowserClient(); const { error: updateError } = await db.from("model_spotlights").update({ is_active: !item.is_active }).eq("id", item.id); if (updateError) throw updateError; setMessage("Spotlight status updated."); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to update spotlight."); } finally { setBusy(false); }
  }
  async function remove(item: Spotlight) {
    if (!window.confirm("Delete this spotlight schedule?")) return;
    setBusy(true); setError(""); setMessage("");
    try { const db = getSupabaseBrowserClient(); const { error: deleteError } = await db.from("model_spotlights").delete().eq("id", item.id); if (deleteError) throw deleteError; setMessage("Spotlight removed."); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to delete spotlight."); } finally { setBusy(false); }
  }
  const modelName = (id: string) => models.find((m) => m.id === id)?.public_name ?? "Approved model";
  return <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6"><div className="mx-auto max-w-5xl">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#eadfcf] pb-6"><div><Link href="/admin/" className="text-xs font-black tracking-[.2em] text-[#a56d20]">LRML COMMISSIONER</Link><h1 className="mt-2 text-3xl font-black text-[#4b2b20]">Model Spotlight</h1><p className="mt-2 text-sm text-[#78675c]">Schedule approved public models for homepage features.</p></div><Link href="/admin/" className="rounded-xl border border-[#d8c8b5] bg-white px-4 py-2 text-sm font-bold">Dashboard</Link></header>
    {loading ? <p className="mt-8 rounded-xl bg-white p-6">Verifying Commissioner access…</p> : !authorized ? <p className="mt-8 rounded-xl border border-[#eadfcf] bg-white p-6">Commissioner access required.</p> : <>
      {error && <p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}{message && <p role="status" className="mt-6 rounded-xl bg-green-50 p-4 text-sm text-green-800">{message}</p>}
      <section className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-6"><h2 className="text-xl font-black text-[#4b2b20]">Schedule a model</h2><p className="mt-2 text-sm text-[#78675c]">Only approved, eligibility-verified and publicly listed models are selectable. The public spotlight automatically appears during its scheduled window.</p>
        <label className="mt-5 block text-xs font-bold text-[#78675c]">MODEL</label><select value={modelId} onChange={(e) => setModelId(e.target.value)} className="mt-2 w-full rounded-xl border border-[#dfd2c2] bg-[#fffdf9] p-3 text-sm"><option value="">Select approved model</option>{models.map((m) => <option key={m.id} value={m.id}>{m.public_name}{m.country ? ` · ${m.country}` : ""}</option>)}</select>
        <label className="mt-4 block text-xs font-bold text-[#78675c]">SPOTLIGHT HEADLINE (OPTIONAL)</label><input value={headline} onChange={(e) => setHeadline(e.target.value)} maxLength={160} placeholder="A short introduction or achievement" className="mt-2 w-full rounded-xl border border-[#dfd2c2] bg-[#fffdf9] p-3 text-sm"/>
        <div className="mt-4 grid gap-4 sm:grid-cols-2"><div><label className="block text-xs font-bold text-[#78675c]">STARTS</label><input type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} className="mt-2 w-full rounded-xl border border-[#dfd2c2] bg-[#fffdf9] p-3 text-sm"/></div><div><label className="block text-xs font-bold text-[#78675c]">ENDS</label><input type="datetime-local" value={ends} onChange={(e) => setEnds(e.target.value)} className="mt-2 w-full rounded-xl border border-[#dfd2c2] bg-[#fffdf9] p-3 text-sm"/></div></div>
        <button disabled={busy || models.length === 0} onClick={() => void create()} className="mt-5 rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : "Schedule spotlight"}</button>{models.length === 0 && <p className="mt-3 text-xs text-[#9a6418]">No eligible public models are currently available.</p>}
      </section>
      <section className="mt-8"><h2 className="text-xl font-black text-[#4b2b20]">Scheduled spotlights</h2><div className="mt-4 space-y-3">{spots.length === 0 ? <p className="rounded-xl border border-dashed border-[#d8c8b5] bg-white p-6 text-sm text-[#78675c]">No spotlights scheduled yet.</p> : spots.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#eadfcf] bg-white p-5"><div><h3 className="font-extrabold text-[#4b2b20]">{modelName(item.model_id)}</h3>{item.headline && <p className="mt-1 text-sm text-[#78675c]">{item.headline}</p>}<p className="mt-2 text-xs text-[#78675c]">{new Date(item.starts_at).toLocaleString()} — {new Date(item.ends_at).toLocaleString()}</p><p className="mt-1 text-xs font-bold uppercase tracking-wide">{item.is_active ? "Enabled" : "Disabled"}</p></div><div className="flex gap-2"><button disabled={busy} onClick={() => void toggle(item)} className="rounded-lg border border-[#d8c8b5] px-3 py-2 text-xs font-bold">{item.is_active ? "Disable" : "Enable"}</button><button disabled={busy} onClick={() => void remove(item)} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700">Delete</button></div></article>)}</div></section>
    </>}
  </div></main>;
}

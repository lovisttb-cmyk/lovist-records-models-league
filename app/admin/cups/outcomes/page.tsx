"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Edition = { id: string; cup_type_slug: string; season_id: string; seasons: { name: string } | null; cup_types: { name: string } | null };
type Model = { id: string; public_name: string };
type Outcome = { id: string; competition_id: string; winner_model_id: string; runner_up_model_id: string; outcome_notes: string; declared_at: string; models_winner: { public_name: string } | null; models_runner_up: { public_name: string } | null; cup_competitions: { cup_types: { name: string } | null; seasons: { name: string } | null } | null };

const field = "mt-2 w-full rounded-xl border border-[#365575] bg-[#081426] px-4 py-3 text-sm text-[#eaf2fc]";

export default function CupOutcomesPage() {
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [editions, setEditions] = useState<Edition[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [competitionId, setCompetitionId] = useState("");
  const [winnerId, setWinnerId] = useState("");
  const [runnerUpId, setRunnerUpId] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const db = getSupabaseBrowserClient();
      const { data: auth, error: authError } = await db.auth.getUser();
      if (authError) throw authError;
      if (!auth.user) { setAuthorized(false); return; }
      const { data: profile, error: profileError } = await db.from("profiles").select("account_role").eq("id", auth.user.id).maybeSingle();
      if (profileError) throw profileError;
      const allowed = profile?.account_role === "commissioner";
      setAuthorized(allowed);
      if (!allowed) return;
      const [editionResult, modelResult, outcomeResult] = await Promise.all([
        db.from("cup_competitions").select("id,cup_type_slug,season_id,seasons(name),cup_types(name)").eq("status", "completed").order("updated_at", { ascending: false }),
        db.from("models").select("id,public_name").eq("status", "approved").eq("adult_eligibility_confirmed", true).not("eligibility_verified_at", "is", null).order("public_name"),
        db.from("cup_official_outcomes").select("id,competition_id,winner_model_id,runner_up_model_id,outcome_notes,declared_at,models_winner:models!cup_official_outcomes_winner_model_id_fkey(public_name),models_runner_up:models!cup_official_outcomes_runner_up_model_id_fkey(public_name),cup_competitions(cup_types(name),seasons(name))").order("declared_at", { ascending: false }),
      ]);
      if (editionResult.error) throw editionResult.error;
      if (modelResult.error) throw modelResult.error;
      if (outcomeResult.error) throw outcomeResult.error;
      setEditions((editionResult.data ?? []) as unknown as Edition[]);
      setModels((modelResult.data ?? []) as Model[]);
      setOutcomes((outcomeResult.data ?? []) as unknown as Outcome[]);
      setCompetitionId(current => current || (editionResult.data ?? []).find(e => !(outcomeResult.data ?? []).some(o => o.competition_id === e.id))?.id || editionResult.data?.[0]?.id || "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load official cup outcomes.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function submit() {
    setError(""); setNotice("");
    if (!competitionId || !winnerId || !runnerUpId || winnerId === runnerUpId || notes.trim().length < 10) {
      setError("Choose a completed cup, two different eligible models, and provide an official note of at least 10 characters.");
      return;
    }
    setBusy(true);
    try {
      const { error: rpcError } = await getSupabaseBrowserClient().rpc("lrml_declare_cup_official_outcome", {
        p_competition_id: competitionId,
        p_winner_model_id: winnerId,
        p_runner_up_model_id: runnerUpId,
        p_outcome_notes: notes.trim(),
      });
      if (rpcError) throw rpcError;
      setNotice("Official cup outcome recorded. The declaration is attributed to the Commissioner and timestamped.");
      setWinnerId(""); setRunnerUpId(""); setNotes("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The official cup outcome could not be recorded.");
    } finally { setBusy(false); }
  }

  return <main className="min-h-screen bg-[#081426] px-5 py-10 text-[#eaf2fc] sm:px-8">
    <div className="mx-auto max-w-5xl">
      <Link href="/admin/cups/" className="text-sm font-bold text-[#00d9ff]">← Cups management</Link>
      <p className="mt-8 text-xs font-black tracking-[.25em] text-[#ffb52e]">LRML · COMMISSIONER WORKSPACE</p>
      <h1 className="mt-3 text-4xl font-black">Official cup outcomes</h1>
      <p className="mt-4 max-w-3xl leading-7 text-[#a9bfd8]">Declare the verified winner and runner-up for a completed cup edition. These are explicit Commissioner attestations with an audit timestamp; the system never guesses cup outcomes from league positions.</p>
      {loading ? <p className="mt-8">Checking Commissioner access…</p> : !authorized ? <section className="mt-8 rounded-2xl border border-[#805f35] bg-[#10233d] p-6"><h2 className="font-bold text-[#ffb52e]">Commissioner access required.</h2><Link href="/register/" className="mt-3 inline-block text-sm text-[#00d9ff]">Sign in →</Link></section> : <>
        {error && <p role="alert" className="mt-5 rounded-xl border border-red-500/40 p-4 text-sm text-red-200">{error}</p>}
        {notice && <p role="status" className="mt-5 rounded-xl border border-[#00d9ff]/30 p-4 text-sm text-[#9eeeff]">{notice}</p>}
        <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
          <h2 className="text-xl font-black">Declare a completed cup result</h2>
          <label className="mt-5 block text-sm font-bold">Completed cup edition
            <select value={competitionId} onChange={e => setCompetitionId(e.target.value)} className={field}><option value="">Select completed edition</option>{editions.map(e => <option key={e.id} value={e.id}>{e.cup_types?.name ?? e.cup_type_slug} · {e.seasons?.name ?? "Season"}</option>)}</select>
          </label>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-bold">Winner<select value={winnerId} onChange={e => setWinnerId(e.target.value)} className={field}><option value="">Select winner</option>{models.map(m => <option key={m.id} value={m.id}>{m.public_name}</option>)}</select></label>
            <label className="block text-sm font-bold">Runner-up<select value={runnerUpId} onChange={e => setRunnerUpId(e.target.value)} className={field}><option value="">Select runner-up</option>{models.map(m => <option key={m.id} value={m.id}>{m.public_name}</option>)}</select></label>
          </div>
          <label className="mt-4 block text-sm font-bold">Official result record / evidence note<textarea value={notes} onChange={e => setNotes(e.target.value)} rows={4} maxLength={4000} className={field} placeholder="Record the official final result, source reference, and any relevant adjudication." /></label>
          <p className="mt-2 text-xs leading-5 text-[#8ca9c8]">Only completed editions and approved models with verified adult eligibility are accepted. A later correction replaces the declaration while retaining a fresh Commissioner and timestamp; keep the source reference in the note.</p>
          <button type="button" disabled={busy || !competitionId || !winnerId || !runnerUpId} onClick={() => void submit()} className="mt-5 rounded-full bg-[#00d9ff] px-6 py-3 text-sm font-black text-[#081426] disabled:opacity-50">{busy ? "Recording…" : "Record official outcome"}</button>
        </section>
        <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
          <h2 className="text-xl font-black">Outcome register</h2>
          {outcomes.length === 0 ? <p className="mt-4 text-sm text-[#a9bfd8]">No official cup outcomes have been declared.</p> : outcomes.map(o => <article key={o.id} className="mt-4 rounded-xl border border-[#365575] p-4"><h3 className="font-black">{o.cup_competitions?.cup_types?.name ?? "Cup edition"} · {o.cup_competitions?.seasons?.name ?? "Season"}</h3><p className="mt-2 text-sm text-[#b8cbe0]">Winner: <strong className="text-[#8ee7b0]">{o.models_winner?.public_name ?? "Model"}</strong></p><p className="mt-1 text-sm text-[#b8cbe0]">Runner-up: <strong className="text-[#ffcf70]">{o.models_runner_up?.public_name ?? "Model"}</strong></p><p className="mt-2 text-xs leading-5 text-[#8ca9c8]">{o.outcome_notes}</p><p className="mt-2 text-xs text-[#8ca9c8]">Declared {new Date(o.declared_at).toLocaleString()}</p></article>)}
        </section>
      </>}
    </div>
  </main>;
}

"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Model = { id: string; public_name: string; status: string; adult_eligibility_confirmed: boolean; eligibility_verified_at: string | null };
type Edition = { id: string; season_id: string; status: string; opens_at: string | null; seasons: { name: string } | null };
type Entry = { id: string; competition_id: string; model_id: string; status: string; submitted_at: string; review_notes: string | null };

export default function ChallengeCupEntryPage() {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [models, setModels] = useState<Model[]>([]);
  const [editions, setEditions] = useState<Edition[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [modelId, setModelId] = useState("");
  const [competitionId, setCompetitionId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const db = getSupabaseBrowserClient();
      const { data: auth, error: authError } = await db.auth.getUser();
      if (authError) throw authError;
      setSignedIn(Boolean(auth.user));
      if (!auth.user) { setModels([]); setEditions([]); setEntries([]); return; }
      const [modelResult, editionResult, entryResult] = await Promise.all([
        db.from("models").select("id,public_name,status,adult_eligibility_confirmed,eligibility_verified_at").eq("user_id", auth.user.id).order("created_at", { ascending: false }),
        db.from("cup_competitions").select("id,season_id,status,opens_at,seasons(name)").eq("cup_type_slug", "models-challenge-cup").eq("status", "registration").order("created_at", { ascending: false }),
        db.from("cup_external_entries").select("id,competition_id,model_id,status,submitted_at,review_notes").eq("applicant_user_id", auth.user.id).order("submitted_at", { ascending: false }),
      ]);
      if (modelResult.error) throw modelResult.error;
      if (editionResult.error) throw editionResult.error;
      if (entryResult.error) throw entryResult.error;
      const modelRows = (modelResult.data ?? []) as Model[];
      setModels(modelRows);
      setModelId(current => modelRows.some(x => x.id === current) ? current : modelRows[0]?.id ?? "");
      setEditions((editionResult.data ?? []) as unknown as Edition[]);
      setEntries((entryResult.data ?? []) as Entry[]);
      setCompetitionId(current => (editionResult.data ?? []).some((x: any) => x.id === current) ? current : (editionResult.data?.[0]?.id ?? ""));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load Challenge Cup registration.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function submit() {
    if (!competitionId || !modelId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { error: rpcError } = await getSupabaseBrowserClient().rpc("lrml_submit_challenge_cup_entry", {
        p_competition_id: competitionId,
        p_model_id: modelId,
      });
      if (rpcError) throw rpcError;
      setNotice("Your Challenge Cup external-entry application has been submitted. It remains pending until the Commissioner reviews it.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The Challenge Cup entry could not be submitted.");
    } finally { setBusy(false); }
  }

  const eligibleModels = models.filter(m => m.status === "approved" && m.adult_eligibility_confirmed && Boolean(m.eligibility_verified_at));
  const modelName = (id: string) => models.find(m => m.id === id)?.public_name ?? "Model profile";
  const editionName = (id: string) => {
    const edition = editions.find(x => x.id === id);
    return edition?.seasons?.name ?? "Challenge Cup season";
  };

  return <main className="min-h-screen bg-[#081426] px-5 py-10 text-[#eaf2fc] sm:px-8">
    <div className="mx-auto max-w-4xl">
      <Link href="/cups/" className="text-sm font-bold text-[#00d9ff]">← Official Cups</Link>
      <p className="mt-8 text-xs font-black tracking-[.25em] text-[#ffb52e]">LRML · MODEL REGISTRATION</p>
      <h1 className="mt-3 text-4xl font-black">Model's Challenge Cup</h1>
      <p className="mt-4 max-w-3xl leading-7 text-[#a9bfd8]">Approved non-league models may apply for an external place in a Challenge Cup edition that is accepting registrations. League-registered models enter through the official league qualification pathway instead.</p>

      {loading ? <p className="mt-8">Loading your registration options…</p> : !signedIn ? <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6"><h2 className="font-bold">Sign in to register</h2><Link href="/register/" className="mt-3 inline-block text-sm text-[#00d9ff]">Register / sign in →</Link></section> : <>
        <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
          <h2 className="text-xl font-black">External entry application</h2>
          {editions.length === 0 ? <p className="mt-3 text-sm leading-6 text-[#a9bfd8]">There are currently no Challenge Cup editions accepting external registrations. Check again when the Commissioner opens an edition.</p> : <>
            <label htmlFor="challenge-edition" className="mt-5 block text-sm font-bold">Competition edition</label>
            <select id="challenge-edition" value={competitionId} onChange={e => setCompetitionId(e.target.value)} className="mt-2 w-full rounded-xl border border-[#365575] bg-[#081426] px-4 py-3">
              {editions.map(e => <option key={e.id} value={e.id}>{e.seasons?.name ?? "Season"} · Challenge Cup</option>)}
            </select>
            <label htmlFor="challenge-model" className="mt-5 block text-sm font-bold">Your approved model profile</label>
            <select id="challenge-model" value={modelId} onChange={e => setModelId(e.target.value)} className="mt-2 w-full rounded-xl border border-[#365575] bg-[#081426] px-4 py-3">
              {models.map(m => <option key={m.id} value={m.id}>{m.public_name} · {m.status}</option>)}
            </select>
            {eligibleModels.length === 0 && <p className="mt-3 text-sm text-[#ffcf70]">No eligible model profile is currently linked to this account. A model must be approved and have independently verified adult eligibility before applying.</p>}
            <button type="button" disabled={busy || !competitionId || !eligibleModels.some(m => m.id === modelId)} onClick={() => void submit()} className="mt-5 rounded-full bg-[#00d9ff] px-6 py-3 text-sm font-black text-[#081426] disabled:opacity-50">{busy ? "Submitting…" : "Submit external entry"}</button>
          </>}
          <p className="mt-4 text-xs leading-5 text-[#8ca9c8]">Submission is not acceptance. The Commissioner reviews eligibility again before approving an external entry. A model already assigned to a division in the same season cannot use this route.</p>
        </section>

        {error && <p role="alert" className="mt-5 rounded-xl border border-red-500/40 p-4 text-sm text-red-200">{error}</p>}
        {notice && <p role="status" className="mt-5 rounded-xl border border-[#00d9ff]/30 p-4 text-sm text-[#9eeeff]">{notice}</p>}

        <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
          <h2 className="text-xl font-black">Your submitted entries</h2>
          {entries.length === 0 ? <p className="mt-3 text-sm text-[#a9bfd8]">You have not submitted an external Challenge Cup entry.</p> : <div className="mt-4 space-y-3">{entries.map(entry => <article key={entry.id} className="rounded-xl border border-[#365575] p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{modelName(entry.model_id)}</strong><span className="text-xs font-black uppercase text-[#00d9ff]">{entry.status}</span></div><p className="mt-1 text-xs text-[#8ca9c8]">{editionName(entry.competition_id)} · Submitted {new Date(entry.submitted_at).toLocaleDateString()}</p>{entry.review_notes && <p className="mt-3 text-sm text-[#a9bfd8]">Commissioner note: {entry.review_notes}</p>}</article>)}</div>}
        </section>
      </>}
    </div>
  </main>;
}

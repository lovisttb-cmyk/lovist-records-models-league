"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Run = { id: string; season_id: string; status: string; generated_at: string; seasons: { name: string } | null };
type Entry = { id: string; target_cup_type_slug: string; qualification_route: string; model_id: string; source_competition_id: string; models: { public_name: string } | null; cup_competitions: { cup_type_slug: string; cup_types: { name: string } | null } | null };
type Report = { champions_cup_source_outcomes: number; champions_cup_distinct_winners: number; champions_cup_duplicate_winner_routes: number; champions_cup_missing_sources: string[]; duel_cup_source_outcomes: number; duel_cup_distinct_runners_up: number; duel_cup_duplicate_runner_up_routes: number; duel_cup_missing_sources: string[] };

export default function CupOutcomeQualificationsPage() {
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [runs, setRuns] = useState<Run[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [runId, setRunId] = useState("");
  const [report, setReport] = useState<Report | null>(null);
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
      const { data, error: runError } = await db.from("cup_qualification_runs").select("id,season_id,status,generated_at,seasons(name)").eq("status", "approved").order("generated_at", { ascending: false });
      if (runError) throw runError;
      const list = (data ?? []) as unknown as Run[];
      setRuns(list);
      setRunId(current => current || list[0]?.id || "");
      if (list.length) {
        const selected = list.find(item => item.id === runId) ?? list[0];
        const { data: rows, error: entryError } = await db.from("cup_outcome_qualification_entries").select("id,target_cup_type_slug,qualification_route,model_id,source_competition_id,models(public_name),cup_competitions(cup_type_slug,cup_types(name))").eq("run_id", selected.id).order("created_at");
        if (entryError) throw entryError;
        setEntries((rows ?? []) as unknown as Entry[]);
      } else setEntries([]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load cup outcome qualification pathways.");
    } finally { setLoading(false); }
  }, [runId]);

  useEffect(() => { void load(); }, [load]);

  async function generate() {
    if (!runId) return;
    setBusy(true); setError(""); setNotice(""); setReport(null);
    try {
      const { data, error: rpcError } = await getSupabaseBrowserClient().rpc("lrml_generate_cup_outcome_qualifications", { p_run_id: runId });
      if (rpcError) throw rpcError;
      setReport(data as Report);
      setNotice("Cup-outcome qualification pathways refreshed from official Commissioner declarations.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to generate outcome qualification pathways.");
    } finally { setBusy(false); }
  }

  const champions = entries.filter(entry => entry.target_cup_type_slug === "models-champions-cup");
  const duel = entries.filter(entry => entry.target_cup_type_slug === "models-duel-cup");

  return <main className="min-h-screen bg-[#081426] px-5 py-10 text-[#eaf2fc] sm:px-8"><div className="mx-auto max-w-6xl">
    <Link href="/admin/cups/" className="text-sm font-bold text-[#00d9ff]">← Cups management</Link>
    <p className="mt-8 text-xs font-black tracking-[.25em] text-[#ffb52e]">LRML · COMMISSIONER WORKSPACE</p>
    <h1 className="mt-3 text-4xl font-black">Cup winner & runner-up pathways</h1>
    <p className="mt-4 max-w-3xl leading-7 text-[#a9bfd8]">Create traceable Champions Cup winner entries and Duel Cup runner-up entries from official outcomes. Each source is tied to a completed cup edition in the same season. The target cup itself is excluded to prevent circular self-qualification.</p>
    {loading ? <p className="mt-8">Checking Commissioner access…</p> : !authorized ? <section className="mt-8 rounded-2xl border border-[#805f35] bg-[#10233d] p-6"><h2 className="font-bold text-[#ffb52e]">Commissioner access required.</h2><Link href="/register/" className="mt-3 inline-block text-sm text-[#00d9ff]">Sign in →</Link></section> : <>
      {error && <p role="alert" className="mt-5 rounded-xl border border-red-500/40 p-4 text-sm text-red-200">{error}</p>}
      {notice && <p role="status" className="mt-5 rounded-xl border border-[#00d9ff]/30 p-4 text-sm text-[#9eeeff]">{notice}</p>}
      <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
        <label className="block text-sm font-bold">Approved league qualification snapshot<select value={runId} onChange={event => setRunId(event.target.value)} className="mt-2 w-full rounded-xl border border-[#365575] bg-[#081426] px-4 py-3">{runs.map(run => <option key={run.id} value={run.id}>{run.seasons?.name ?? "Season"} · {new Date(run.generated_at).toLocaleString()}</option>)}</select></label>
        <p className="mt-3 text-xs leading-5 text-[#8ca9c8]">Only approved league qualification snapshots can receive cup-outcome pathways. Refreshing replaces the outcome-derived rows for this run, so corrected official declarations are reflected.</p>
        <button type="button" disabled={!runId || busy} onClick={() => void generate()} className="mt-5 rounded-full bg-[#00d9ff] px-6 py-3 text-sm font-black text-[#081426] disabled:opacity-50">{busy ? "Refreshing…" : "Generate winner / runner-up pathways"}</button>
      </section>
      {report && <section className="mt-6 grid gap-4 sm:grid-cols-2"><article className="rounded-2xl border border-[#365575] bg-[#10233d] p-5"><h2 className="font-black">Champions Cup</h2><p className="mt-3 text-sm text-[#b8cbe0]">Source winner declarations: <strong>{report.champions_cup_source_outcomes}</strong></p><p className="mt-1 text-sm text-[#b8cbe0]">Distinct winning models: <strong>{report.champions_cup_distinct_winners}</strong></p><p className="mt-1 text-sm text-[#b8cbe0]">Duplicate routes: <strong>{report.champions_cup_duplicate_winner_routes}</strong></p><p className="mt-3 text-xs text-[#ffcf70]">Missing source outcomes: {report.champions_cup_missing_sources.join(", ") || "None"}</p></article><article className="rounded-2xl border border-[#365575] bg-[#10233d] p-5"><h2 className="font-black">Duel Cup</h2><p className="mt-3 text-sm text-[#b8cbe0]">Source runner-up declarations: <strong>{report.duel_cup_source_outcomes}</strong></p><p className="mt-1 text-sm text-[#b8cbe0]">Distinct runner-up models: <strong>{report.duel_cup_distinct_runners_up}</strong></p><p className="mt-1 text-sm text-[#b8cbe0]">Duplicate routes: <strong>{report.duel_cup_duplicate_runner_up_routes}</strong></p><p className="mt-3 text-xs text-[#ffcf70]">Missing source outcomes: {report.duel_cup_missing_sources.join(", ") || "None"}</p></article></section>}
      <section className="mt-8 grid gap-6 lg:grid-cols-2">{[{title:"Champions Cup · cup winners",rows:champions},{title:"Duel Cup · cup runners-up",rows:duel}].map(group => <article key={group.title} className="rounded-2xl border border-[#24415f] bg-[#10233d] p-6"><h2 className="text-xl font-black">{group.title}</h2>{group.rows.length === 0 ? <p className="mt-4 text-sm text-[#a9bfd8]">No outcome-derived entries recorded for this snapshot.</p> : group.rows.map(row => <div key={row.id} className="mt-3 rounded-xl border border-[#365575] p-4"><p className="font-bold">{row.models?.public_name ?? "Approved model"}</p><p className="mt-1 text-xs text-[#8ca9c8]">Source: {row.cup_competitions?.cup_types?.name ?? row.cup_competitions?.cup_type_slug ?? "Cup edition"}</p></div>)}</article>)}</section>
    </>}
  </div></main>;
}

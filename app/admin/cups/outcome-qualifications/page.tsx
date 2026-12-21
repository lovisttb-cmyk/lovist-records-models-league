"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Run = { id: string; season_id: string; status: string; generated_at: string; seasons: { name: string } | null };
type Entry = { id: string; target_cup_type_slug: string; qualification_route: string; model_id: string; source_competition_id: string | null; source_division_id: number | null; models: { public_name: string; status: string; adult_eligibility_confirmed: boolean | null; eligibility_verified_at: string | null } | null; cup_competitions: { cup_type_slug: string; cup_types: { name: string } | null } | null; divisions: { name: string } | null };
type Report = { champions_cup_source_outcomes: number; champions_cup_distinct_winners: number; champions_cup_duplicate_winner_routes: number; champions_cup_missing_sources: string[]; duel_cup_source_outcomes: number; duel_cup_distinct_runners_up: number; duel_cup_duplicate_runner_up_routes: number; duel_cup_missing_sources: string[]; season_raiser_divisions?: { division_champions_qualified: number; divisions_ready: number; divisions_unresolved: string[]; division_details: { division_name: string; status: string }[] } };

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
        const { data: rows, error: entryError } = await db.from("cup_outcome_qualification_entries").select("id,target_cup_type_slug,qualification_route,model_id,source_competition_id,source_division_id,models(public_name,status,adult_eligibility_confirmed,eligibility_verified_at),cup_competitions(cup_type_slug,cup_types(name)),divisions(name)").eq("run_id", selected.id).order("created_at");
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
      const { data, error: rpcError } = await getSupabaseBrowserClient().rpc("lrml_refresh_all_cup_qualification_pathways", { p_run_id: runId });
      if (rpcError) throw rpcError;
      setReport(data as Report);
      setNotice("Cup qualification pathways refreshed. Division champions qualify only from complete, uniquely led final standings.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to generate outcome qualification pathways.");
    } finally { setBusy(false); }
  }

  const champions = entries.filter(entry => entry.target_cup_type_slug === "models-champions-cup");
  const duel = entries.filter(entry => entry.target_cup_type_slug === "models-duel-cup");
  const seasonRaiser = entries.filter(entry => entry.target_cup_type_slug === "models-season-raiser-shield");

  const cupLabels: Record<string, string> = {
    "models-champions-cup": "Champions Cup",
    "models-duel-cup": "Duel Cup",
    "models-super-cup": "Super Cup",
    "models-international-proshield": "International Proshield",
    "models-season-raiser-shield": "Season Raiser Shield",
  };

  const eligibilityReview = entries.filter(entry =>
    !entry.models ||
    entry.models.status !== "approved" ||
    entry.models.adult_eligibility_confirmed !== true ||
    !entry.models.eligibility_verified_at
  );
  function exportEligibilityReview() {
    const columns = ["Qualification entry ID", "Model ID", "Model name", "Target cup", "Qualification route", "Current model status", "Adult eligibility confirmed", "Eligibility verified at", "Review reasons"];
    const csvCell = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const rows = eligibilityReview.map(entry => {
      const reasons = [
        !entry.models ? "Model record could not be loaded" : "",
        entry.models && entry.models.status !== "approved" ? `Current model status: ${entry.models.status}` : "",
        entry.models && entry.models.adult_eligibility_confirmed !== true ? "Adult eligibility is not currently confirmed" : "",
        entry.models && !entry.models.eligibility_verified_at ? "No eligibility verification timestamp" : "",
      ].filter(Boolean).join("; ");
      return [
        entry.id,
        entry.model_id,
        entry.models?.public_name ?? "",
        cupLabels[entry.target_cup_type_slug] ?? entry.target_cup_type_slug,
        entry.qualification_route,
        entry.models?.status ?? "model record unavailable",
        entry.models?.adult_eligibility_confirmed ?? "",
        entry.models?.eligibility_verified_at ?? "",
        reasons,
      ].map(csvCell).join(",");
    });
    const csv = [columns.map(csvCell).join(","), ...rows].join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "lrml-cup-eligibility-review.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportRepeatedPathways() {
    const columns = ["Model ID", "Model name", "Total routes", "Qualification entry ID", "Target cup", "Qualification route", "Source competition", "Source division"];
    const csvCell = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const rows = repeatedModels.flatMap(routes => routes.map(route => [
      route.model_id,
      route.models?.public_name ?? "",
      routes.length,
      route.id,
      cupLabels[route.target_cup_type_slug] ?? route.target_cup_type_slug,
      route.qualification_route,
      route.cup_competitions?.cup_types?.name ?? route.cup_competitions?.cup_type_slug ?? "",
      route.divisions?.name ?? "",
    ].map(csvCell).join(",")));
    const csv = [columns.map(csvCell).join(","), ...rows].join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "lrml-repeated-cup-pathways.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  const repeatedModels = Object.values(entries.reduce<Record<string, Entry[]>>((groups, entry) => {
    (groups[entry.model_id] ??= []).push(entry);
    return groups;
  }, {})).filter(routes => routes.length > 1).sort((a, b) =>
    (a[0].models?.public_name ?? "").localeCompare(b[0].models?.public_name ?? "")
  );

  return <main className="min-h-screen bg-[#081426] px-5 py-10 text-[#eaf2fc] sm:px-8"><div className="mx-auto max-w-6xl">
    <Link href="/admin/cups/" className="text-sm font-bold text-[#00d9ff]">← Cups management</Link>
    <p className="mt-8 text-xs font-black tracking-[.25em] text-[#ffb52e]">LRML · COMMISSIONER WORKSPACE</p>
    <h1 className="mt-3 text-4xl font-black">Cup qualification pathways</h1>
    <p className="mt-4 max-w-3xl leading-7 text-[#a9bfd8]">Refresh traceable cup-winner and runner-up routes from official Commissioner declarations, plus the six Season Raiser Shield division champions from completed league standings. A points tie is left unresolved until formal tie-break regulations are approved.</p>
    {loading ? <p className="mt-8">Checking Commissioner access…</p> : !authorized ? <section className="mt-8 rounded-2xl border border-[#805f35] bg-[#10233d] p-6"><h2 className="font-bold text-[#ffb52e]">Commissioner access required.</h2><Link href="/register/" className="mt-3 inline-block text-sm text-[#00d9ff]">Sign in →</Link></section> : <>
      {error && <p role="alert" className="mt-5 rounded-xl border border-red-500/40 p-4 text-sm text-red-200">{error}</p>}
      {notice && <p role="status" className="mt-5 rounded-xl border border-[#00d9ff]/30 p-4 text-sm text-[#9eeeff]">{notice}</p>}
      <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
        <label className="block text-sm font-bold">Approved league qualification snapshot<select value={runId} onChange={event => setRunId(event.target.value)} className="mt-2 w-full rounded-xl border border-[#365575] bg-[#081426] px-4 py-3">{runs.map(run => <option key={run.id} value={run.id}>{run.seasons?.name ?? "Season"} · {new Date(run.generated_at).toLocaleString()}</option>)}</select></label>
        <p className="mt-3 text-xs leading-5 text-[#8ca9c8]">Only approved league qualification snapshots can receive these pathways. Refreshing replaces outcome-derived entries and recalculates division champions. A division must have ten assigned models, all with 18 completed matches, and one unique highest-points model.</p>
        <button type="button" disabled={!runId || busy} onClick={() => void generate()} className="mt-5 rounded-full bg-[#00d9ff] px-6 py-3 text-sm font-black text-[#081426] disabled:opacity-50">{busy ? "Refreshing…" : "Generate winner / runner-up pathways"}</button>
      </section>
      {report && <section className="mt-6 grid gap-4 sm:grid-cols-2"><article className="rounded-2xl border border-[#365575] bg-[#10233d] p-5"><h2 className="font-black">Champions Cup</h2><p className="mt-3 text-sm text-[#b8cbe0]">Source winner declarations: <strong>{report.champions_cup_source_outcomes}</strong></p><p className="mt-1 text-sm text-[#b8cbe0]">Distinct winning models: <strong>{report.champions_cup_distinct_winners}</strong></p><p className="mt-1 text-sm text-[#b8cbe0]">Duplicate routes: <strong>{report.champions_cup_duplicate_winner_routes}</strong></p><p className="mt-3 text-xs text-[#ffcf70]">Missing source outcomes: {report.champions_cup_missing_sources.join(", ") || "None"}</p></article><article className="rounded-2xl border border-[#365575] bg-[#10233d] p-5"><h2 className="font-black">Duel Cup</h2><p className="mt-3 text-sm text-[#b8cbe0]">Source runner-up declarations: <strong>{report.duel_cup_source_outcomes}</strong></p><p className="mt-1 text-sm text-[#b8cbe0]">Distinct runner-up models: <strong>{report.duel_cup_distinct_runners_up}</strong></p><p className="mt-1 text-sm text-[#b8cbe0]">Duplicate routes: <strong>{report.duel_cup_duplicate_runner_up_routes}</strong></p><p className="mt-3 text-xs text-[#ffcf70]">Missing source outcomes: {report.duel_cup_missing_sources.join(", ") || "None"}</p></article></section>}
      <section className="mt-8 grid gap-6 lg:grid-cols-2">{[{title:"Champions Cup · cup winners",rows:champions},{title:"Duel Cup · cup runners-up",rows:duel},{title:"Season Raiser Shield · cup and division winners",rows:seasonRaiser}].map(group => <article key={group.title} className="rounded-2xl border border-[#24415f] bg-[#10233d] p-6"><h2 className="text-xl font-black">{group.title}</h2>{group.rows.length === 0 ? <p className="mt-4 text-sm text-[#a9bfd8]">No qualification entries recorded for this snapshot.</p> : group.rows.map(row => <div key={row.id} className="mt-3 rounded-xl border border-[#365575] p-4"><p className="font-bold">{row.models?.public_name ?? "Approved model"}</p><p className="mt-1 text-xs text-[#8ca9c8]">Source: {row.divisions?.name ?? row.cup_competitions?.cup_types?.name ?? row.cup_competitions?.cup_type_slug ?? "Cup edition"}</p></div>)}</article>)}</section>


      <section className="mt-8 rounded-2xl border border-red-500/30 bg-[#10233d] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-black">Current model eligibility recheck</h2>
          <div className="flex items-center gap-3"><span className="rounded-full border border-red-400/40 px-3 py-1 text-xs font-bold text-red-200">{eligibilityReview.length} entries need review</span><button type="button" onClick={exportEligibilityReview} disabled={eligibilityReview.length === 0} className="rounded-full border border-[#00d9ff]/50 px-4 py-2 text-xs font-bold text-[#9eeeff] disabled:cursor-not-allowed disabled:opacity-40">Export review CSV</button></div>
        </div>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#a9bfd8]">Compares each saved cup-outcome qualification entry with the model's current approval and adult-eligibility verification fields. This is a read-only warning for the Commissioner; it does not erase a historical qualification, suspend a model, or decide whether a competition entry must be withdrawn.</p>
        {eligibilityReview.length === 0 ? <p className="mt-4 text-sm text-[#9eeeff]">All loaded cup-outcome entries currently point to approved models with adult eligibility confirmed and a verification timestamp.</p> : <div className="mt-4 space-y-3">{eligibilityReview.map(entry => <article key={entry.id} className="rounded-xl border border-red-400/30 bg-[#0b1b30] p-4"><h3 className="font-bold">{entry.models?.public_name ?? "Model record unavailable"}</h3><p className="mt-1 text-xs text-[#8ca9c8]">{cupLabels[entry.target_cup_type_slug] ?? entry.target_cup_type_slug} · {entry.qualification_route === "cup_runner_up" ? "Runner-up" : "Winner"}</p><ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-200">{!entry.models && <li>Model record could not be loaded.</li>}{entry.models && entry.models.status !== "approved" && <li>Current model status: {entry.models.status}.</li>}{entry.models && entry.models.adult_eligibility_confirmed !== true && <li>Adult eligibility is not currently confirmed.</li>}{entry.models && !entry.models.eligibility_verified_at && <li>No current eligibility verification timestamp is recorded.</li>}</ul></article>)}</div>}
      </section>
      <section className="mt-8 rounded-2xl border border-[#805f35] bg-[#10233d] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-black">Repeated model pathways audit</h2>
          <div className="flex items-center gap-3"><span className="rounded-full border border-[#ffb52e]/40 px-3 py-1 text-xs font-bold text-[#ffcf70]">{repeatedModels.length} models with multiple routes</span><button type="button" onClick={exportRepeatedPathways} disabled={repeatedModels.length === 0} className="rounded-full border border-[#00d9ff]/50 px-4 py-2 text-xs font-bold text-[#9eeeff] disabled:cursor-not-allowed disabled:opacity-40">Export pathways CSV</button></div>
        </div>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#a9bfd8]">This read-only audit identifies models appearing through more than one official cup-outcome route in this approved snapshot. A repeated route is not automatically an error: the Commissioner should review the competition regulations before deciding whether any entry needs action. No qualification records are changed here.</p>
        {repeatedModels.length === 0 ? <p className="mt-4 text-sm text-[#9eeeff]">No repeated model pathways found in the currently loaded cup-outcome entries.</p> : <div className="mt-4 space-y-3">{repeatedModels.map(routes => <article key={routes[0].model_id} className="rounded-xl border border-[#365575] bg-[#0b1b30] p-4"><h3 className="font-bold">{routes[0].models?.public_name ?? "Approved model"}</h3><p className="mt-1 text-xs text-[#8ca9c8]">{routes.length} qualification routes</p><ul className="mt-3 space-y-2 text-sm text-[#b8cbe0]">{routes.map(route => <li key={route.id} className="border-t border-[#24415f] pt-2"><strong className="text-[#eaf2fc]">{cupLabels[route.target_cup_type_slug] ?? route.target_cup_type_slug}</strong> · {route.qualification_route === "cup_runner_up" ? "Runner-up" : "Winner"} · {route.divisions?.name ?? route.cup_competitions?.cup_types?.name ?? route.cup_competitions?.cup_type_slug ?? "Cup edition"}</li>)}</ul></article>)}</div>}
      </section>
      {report?.season_raiser_divisions && <section className="mt-6 rounded-2xl border border-[#365575] bg-[#10233d] p-6"><h2 className="text-xl font-black">Season Raiser Shield · division standings audit</h2><p className="mt-3 text-sm text-[#b8cbe0]">Qualified divisions: <strong>{report.season_raiser_divisions.divisions_ready}/6</strong></p>{report.season_raiser_divisions.divisions_unresolved.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-[#ffcf70]">{report.season_raiser_divisions.divisions_unresolved.map(item => <li key={item}>{item}</li>)}</ul>}</section>}
    </>}
  </div></main>;
}

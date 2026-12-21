"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Season = { id: string; name: string; status: string };
type Run = { id: string; season_id: string; status: string; generated_at: string; notes: string | null; reviewed_at: string | null; approved_at: string | null };
type Entry = { id: string; cup_type_slug: string; model_id: string; qualification_source: string; finishing_position: number | null; division_id: number | null; models: { public_name: string } | null };

const cupNames: Record<string, string> = {
  "models-league-cup": "Model's League Cup",
  "models-challenge-cup": "Model's Challenge Cup",
  "models-champions-cup": "Model's Champions Cup",
  "models-duel-cup": "Model's Duel Cup",
};

export default function CupQualificationsPage() {
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [seasonId, setSeasonId] = useState("");
  const [runs, setRuns] = useState<Run[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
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
      const { data, error: seasonError } = await db.from("seasons").select("id,name,status").eq("status", "completed").order("created_at", { ascending: false });
      if (seasonError) throw seasonError;
      const list = (data ?? []) as Season[];
      setSeasons(list);
      setSeasonId(current => list.some(item => item.id === current) ? current : list[0]?.id ?? "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load cup qualification workspace.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRuns = useCallback(async (id: string) => {
    if (!id) { setRuns([]); setEntries([]); return; }
    const db = getSupabaseBrowserClient();
    const { data, error: runError } = await db.from("cup_qualification_runs").select("id,season_id,status,generated_at,notes,reviewed_at,approved_at").eq("season_id", id).order("generated_at", { ascending: false });
    if (runError) throw runError;
    const history = (data ?? []) as Run[];
    setRuns(history);
    if (!history[0]) { setEntries([]); return; }
    const { data: rows, error: entryError } = await db.from("cup_qualification_entries").select("id,cup_type_slug,model_id,qualification_source,finishing_position,division_id,models(public_name)").eq("run_id", history[0].id).order("cup_type_slug").order("division_id").order("finishing_position");
    if (entryError) throw entryError;
    setEntries((rows ?? []) as unknown as Entry[]);
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!authorized || !seasonId) { setRuns([]); setEntries([]); return; }
    void loadRuns(seasonId).catch(cause => setError(cause instanceof Error ? cause.message : "Unable to load qualification history."));
  }, [authorized, seasonId, loadRuns]);

  async function transition(run: Run, action: "review" | "approve") {
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, error: rpcError } = await getSupabaseBrowserClient().rpc("lrml_transition_cup_qualification_run", {
        p_run_id: run.id,
        p_action: action,
        p_note: null,
      });
      if (rpcError) throw rpcError;
      const result = data as { status: string };
      setNotice(result.status === "reviewed"
        ? "Qualification snapshot marked reviewed. It is not yet approved for use."
        : "Qualification snapshot approved after the database rechecked completeness and current model eligibility.");
      await loadRuns(seasonId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Qualification review action failed.");
    } finally {
      setBusy(false);
    }
  }

  async function generate() {
    if (!seasonId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, error: rpcError } = await getSupabaseBrowserClient().rpc("lrml_generate_cup_qualifications", { p_season_id: seasonId });
      if (rpcError) throw rpcError;
      const result = data as { league_cup_qualifiers: number; challenge_cup_league_qualifiers: number; challenge_cup_external_qualifiers: number; challenge_cup_total_qualifiers: number; champions_cup_league_qualifiers: number; duel_cup_league_qualifiers: number };
      setNotice(`Generated ${result.league_cup_qualifiers} League Cup qualifiers; ${result.challenge_cup_total_qualifiers} Challenge Cup qualifiers (${result.challenge_cup_league_qualifiers} league + ${result.challenge_cup_external_qualifiers} approved external); ${result.champions_cup_league_qualifiers} Champions Cup and ${result.duel_cup_league_qualifiers} Duel Cup league-position qualifiers. Other official pathways remain pending.`);
      await loadRuns(seasonId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Cup qualification could not be generated.");
    } finally {
      setBusy(false);
    }
  }

  const grouped = entries.reduce<Record<string, Entry[]>>((acc, entry) => {
    (acc[entry.cup_type_slug] ??= []).push(entry);
    return acc;
  }, {});

  return (
    <main className="min-h-screen bg-[#081426] px-5 py-10 text-[#eaf2fc] sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/admin/cups/" className="text-sm font-bold text-[#00d9ff]">← Cups management</Link>
        <p className="mt-8 text-xs font-black tracking-[.25em] text-[#ffb52e]">LRML · COMMISSIONER WORKSPACE</p>
        <h1 className="mt-3 text-4xl font-black">Cup qualification engine</h1>
        <p className="mt-4 max-w-3xl leading-7 text-[#a9bfd8]">Generate an auditable qualification snapshot from a completed season. This stage records League Cup, Challenge Cup (all eligible league models plus approved external registrations), Champions Cup and Duel Cup league-position pathways. A separate Commissioner review and approval is required before the snapshot can be used. It does not create draws, fixtures or results.</p>

        {loading && <p className="mt-8">Checking Commissioner access…</p>}
        {!loading && !authorized && <section className="mt-8 rounded-2xl border border-[#805f35] bg-[#10233d] p-6"><h2 className="font-bold text-[#ffb52e]">Commissioner access required.</h2><Link href="/register/" className="mt-3 inline-block text-sm text-[#00d9ff]">Sign in →</Link></section>}

        {authorized && <>
          <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
            <label htmlFor="qualification-season" className="block text-sm font-bold">Completed source season</label>
            <select id="qualification-season" value={seasonId} onChange={event => setSeasonId(event.target.value)} className="mt-3 w-full max-w-xl rounded-xl border border-[#365575] bg-[#081426] px-4 py-3">
              <option value="">Select completed season</option>
              {seasons.map(season => <option key={season.id} value={season.id}>{season.name}</option>)}
            </select>
            <button type="button" disabled={!seasonId || busy} onClick={() => void generate()} className="mt-5 block rounded-full bg-[#00d9ff] px-6 py-3 text-sm font-black text-[#081426] disabled:opacity-50">{busy ? "Generating…" : "Generate qualification snapshot"}</button>
            <p className="mt-3 text-xs leading-5 text-[#8ca9c8]">Requires six divisions, 60 registered models and all 60 final standings rows. Only approved models with independently verified adult eligibility are included.</p>
          </section>

          {error && <p role="alert" className="mt-5 rounded-xl border border-red-500/40 p-4 text-sm text-red-200">{error}</p>}
          {notice && <p role="status" className="mt-5 rounded-xl border border-[#00d9ff]/30 p-4 text-sm text-[#9eeeff]">{notice}</p>}

          <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
            <h2 className="text-xl font-black">Qualification history</h2><p className="mt-2 text-sm text-[#a9bfd8]">Generated snapshots must be reviewed and then approved. Approval rechecks the 60 League Cup, 60 Challenge Cup league entries, every currently approved external Challenge Cup entry, 18 Champions Cup and 18 Duel Cup entries, and verifies current eligibility.</p>
            {runs.length === 0 ? <p className="mt-4 text-sm text-[#a9bfd8]">No qualification snapshots have been generated for this season.</p> : runs.map(run => <div key={run.id} className="mt-4 rounded-xl border border-[#365575] p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{new Date(run.generated_at).toLocaleString()}</strong><span className="text-xs font-bold uppercase text-[#00d9ff]">{run.status}</span></div><p className="mt-2 text-xs text-[#8ca9c8]">{run.notes}</p>
              {run.reviewed_at && <p className="mt-2 text-xs text-[#8ca9c8]">Reviewed: {new Date(run.reviewed_at).toLocaleString()}</p>}
              {run.approved_at && <p className="mt-1 text-xs text-[#8ca9c8]">Approved: {new Date(run.approved_at).toLocaleString()}</p>}
              {run.id === runs[0]?.id && <div className="mt-4 flex flex-wrap gap-3">
                {run.status === "generated" && <button type="button" disabled={busy} onClick={() => void transition(run, "review")} className="rounded-full border border-[#ffb52e]/60 px-4 py-2 text-xs font-black text-[#ffcf70] disabled:opacity-50">{busy ? "Working…" : "Mark as reviewed"}</button>}
                {run.status === "reviewed" && <button type="button" disabled={busy} onClick={() => void transition(run, "approve")} className="rounded-full bg-[#00d9ff] px-4 py-2 text-xs font-black text-[#081426] disabled:opacity-50">{busy ? "Working…" : "Approve qualification snapshot"}</button>}
                {run.status === "approved" && <span className="text-xs font-bold text-[#8ee7b0]">Approved snapshot · ready for downstream cup setup</span>}
              </div>}
            </div>)}
          </section>

          {Object.entries(grouped).map(([slug, rows]) => <section key={slug} className="mt-6 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-black">{cupNames[slug] ?? slug}</h2><span className="text-sm font-bold text-[#00d9ff]">{rows.length} qualifiers</span></div>
            <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[540px] text-left text-sm"><thead className="text-[#55bfff]"><tr><th className="py-3 pr-4">Model</th><th className="py-3 pr-4">Division ID</th><th className="py-3 pr-4">League position</th><th className="py-3">Source</th></tr></thead><tbody>{rows.map(row => <tr key={row.id} className="border-t border-[#24415f] text-[#a9bfd8]"><td className="py-3 pr-4 font-bold text-[#eaf2fc]">{row.models?.public_name ?? "Approved model"}</td><td className="py-3 pr-4">{row.division_id ?? "—"}</td><td className="py-3 pr-4">{row.finishing_position ?? "—"}</td><td className="py-3">{row.qualification_source.replaceAll("_", " ")}</td></tr>)}</tbody></table></div>
          </section>)}

          <section className="mt-8 rounded-2xl border border-[#805f35] bg-[#10233d] p-6">
            <h2 className="font-black text-[#ffcf70]">Qualification pathways still pending</h2>
            <p className="mt-3 text-sm leading-6 text-[#a9bfd8]">Cup-winner and runner-up routes, country and continent qualification, worldwide entries, Super Cup, International Proshield and Season Raiser Shield still require their own approved source records and are deliberately not guessed or auto-filled in this stage.</p>
          </section>
        </>}
      </div>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Season = { id: string; name: string; status: string };
type Division = { id: number; name: string; sort_order: number };
type FixtureCount = { division_id: number; round_number: number };

const fieldClass = "mt-2 w-full rounded-xl border border-[#dfd2c2] bg-white px-4 py-3 text-sm text-[#35271f] outline-none focus:border-[#d18a28]";

export default function CommissionerFixtureGenerationPage() {
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [selectedSeason, setSelectedSeason] = useState("");
  const [memberships, setMemberships] = useState<{ division_id: number }[]>([]);
  const [fixtures, setFixtures] = useState<FixtureCount[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) { setAuthorized(false); return; }
      const { data: profile, error: profileError } = await supabase.from("profiles").select("account_role").eq("id", authData.user.id).maybeSingle();
      if (profileError) throw profileError;
      const isCommissioner = profile?.account_role === "commissioner";
      setAuthorized(isCommissioner);
      if (!isCommissioner) return;
      const [seasonResult, divisionResult] = await Promise.all([
        supabase.from("seasons").select("id,name,status").in("status", ["draft", "registration"]).order("created_at", { ascending: false }),
        supabase.from("divisions").select("id,name,sort_order").order("sort_order"),
      ]);
      if (seasonResult.error) throw seasonResult.error;
      if (divisionResult.error) throw divisionResult.error;
      setSeasons((seasonResult.data ?? []) as Season[]);
      setDivisions((divisionResult.data ?? []) as Division[]);
      setSelectedSeason((current) => current || seasonResult.data?.[0]?.id || "");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load fixture generation data.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSeasonDetails = useCallback(async (seasonId: string) => {
    if (!seasonId) { setMemberships([]); setFixtures([]); return; }
    const supabase = getSupabaseBrowserClient();
    const [memberResult, fixtureResult] = await Promise.all([
      supabase.from("division_memberships").select("division_id").eq("season_id", seasonId),
      supabase.from("fixtures").select("division_id,round_number").eq("season_id", seasonId),
    ]);
    if (memberResult.error) throw memberResult.error;
    if (fixtureResult.error) throw fixtureResult.error;
    setMemberships((memberResult.data ?? []) as { division_id: number }[]);
    setFixtures((fixtureResult.data ?? []) as FixtureCount[]);
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (authorized && selectedSeason) {
      void loadSeasonDetails(selectedSeason).catch((caught) => setError(caught instanceof Error ? caught.message : "Unable to load season readiness."));
    } else { setMemberships([]); setFixtures([]); }
  }, [authorized, selectedSeason, loadSeasonDetails]);

  const assignedCount = memberships.length;
  const readiness = divisions.map((division) => ({
    ...division,
    count: memberships.filter((item) => item.division_id === division.id).length,
    fixtureCount: fixtures.filter((item) => item.division_id === division.id).length,
  }));
  const ready = divisions.length === 6 && readiness.every((division) => division.count === 10) && assignedCount === 60 && fixtures.length === 0;

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error: rpcError } = await supabase.rpc("lrml_generate_season_fixtures", { p_season_id: selectedSeason });
      if (rpcError) throw rpcError;
      const result = data as { fixtures_created?: number; participants_created?: number; rounds_per_division?: number; divisions?: number };
      setNotice(`Successfully generated ${result.fixtures_created ?? 540} fixtures across ${result.divisions ?? 6} divisions, with ${result.rounds_per_division ?? 18} rounds per division.`);
      await loadSeasonDetails(selectedSeason);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The fixture schedule could not be generated.");
    } finally { setSaving(false); }
  }

  return (
    <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="border-b border-[#eadfcf] pb-6">
          <Link href="/admin/" className="text-xs font-black tracking-[0.2em] text-[#a56d20]">LOVIST RECORDS · COMMISSIONER DASHBOARD</Link>
          <p className="mt-3 text-xs font-bold tracking-[0.2em] text-[#d87925]">COMPETITION MANAGEMENT</p>
          <h1 className="mt-1 text-3xl font-black text-[#4b2b20] sm:text-4xl">Fixture generation</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-[#78675c]">Generate the complete double round-robin schedule after all 60 models have been assigned to their six divisions. The system creates the fixtures and both participant records in one database transaction.</p>
        </header>

        {loading ? <p className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8 text-[#78675c]">Verifying Commissioner access and loading seasons…</p>
        : !authorized ? <section className="mt-8 max-w-2xl rounded-2xl border border-[#eadfcf] bg-white p-8"><h2 className="text-xl font-extrabold text-[#4b2b20]">Commissioner access required</h2><p className="mt-3 text-sm leading-7 text-[#78675c]">Only an account with the Commissioner role assigned in the LRML database can generate fixtures.</p><Link href="/register/" className="mt-5 inline-flex rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white">Sign in to LRML</Link></section>
        : <>
          <section className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-6 sm:p-8">
            <h2 className="text-xl font-black text-[#4b2b20]">Season schedule</h2>
            <label className="mt-5 block text-xs font-bold tracking-wide text-[#78675c]">SELECT SEASON
              <select value={selectedSeason} onChange={(event) => { setSelectedSeason(event.target.value); setNotice(""); setError(""); }} className={fieldClass}>
                <option value="">Choose a draft or registration season</option>
                {seasons.map((season) => <option key={season.id} value={season.id}>{season.name} · {season.status}</option>)}
              </select>
            </label>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl bg-[#4b2b20] p-5 text-white"><p className="text-xs font-bold tracking-wide text-[#f2cf83]">MODEL PLACES FILLED</p><p className="mt-2 text-3xl font-black">{assignedCount}/60</p></div>
              <div className="rounded-xl border border-[#eadfcf] p-5"><p className="text-xs font-bold tracking-wide text-[#a56d20]">FIXTURES CREATED</p><p className="mt-2 text-3xl font-black text-[#4b2b20]">{fixtures.length}/540</p></div>
              <div className="rounded-xl border border-[#eadfcf] p-5"><p className="text-xs font-bold tracking-wide text-[#a56d20]">DIVISIONS READY</p><p className="mt-2 text-3xl font-black text-[#4b2b20]">{readiness.filter((item) => item.count === 10).length}/6</p></div>
            </div>
            <div className="mt-6 grid gap-3 md:grid-cols-2">
              {readiness.map((division) => <div key={division.id} className="flex items-center justify-between rounded-xl border border-[#eadfcf] bg-[#fffdf9] px-4 py-3"><span className="text-sm font-bold text-[#4b2b20]">{division.name}</span><span className="text-xs font-semibold text-[#78675c]">{division.count}/10 models · {division.fixtureCount}/90 fixtures</span></div>)}
            </div>
            {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
            {notice && <p role="status" className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
            {fixtures.length > 0 ? <p className="mt-6 rounded-xl border border-[#eadfcf] bg-[#fff8ed] p-4 text-sm text-[#70452d]">A fixture schedule already exists for this season. Duplicate generation is disabled.</p>
            : <form onSubmit={generate} className="mt-6">
              <p className="mb-4 text-sm leading-6 text-[#78675c]">The schedule contains 18 rounds per division, five fixtures per round, and two meetings between every pair of models. Fixture dates and venues remain unassigned until the league schedules them.</p>
              <button type="submit" disabled={!ready || saving || !selectedSeason} className="rounded-xl bg-[#4b2b20] px-6 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">{saving ? "Generating 540 fixtures…" : "Generate complete 540-fixture schedule"}</button>
              {!ready && selectedSeason && <p className="mt-3 text-xs text-[#8a786b]">Complete all six divisions with 10 ranked model assignments each, and ensure no fixtures already exist.</p>}
            </form>}
          </section>
        </>}
      </div>
    </main>
  );
}

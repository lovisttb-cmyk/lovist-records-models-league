"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Season = { id: string; name: string; status: string };
type Division = { id: number; name: string; sort_order: number };
type Participant = { model_id: string; participant_slot: number; models: { public_name: string } | null };
type Fixture = {
  id: string; season_id: string; division_id: number; round_number: number;
  scheduled_at: string | null; venue: string | null; status: "scheduled" | "in_progress" | "completed" | "postponed" | "cancelled";
  fixture_participants: Participant[];
};
type FixtureEdit = { scheduled_at: string; venue: string; status: "scheduled" | "postponed" | "cancelled" };

function toLocalInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
function toIso(value: string) {
  return value ? new Date(value).toISOString() : null;
}

const fieldClass = "mt-2 w-full rounded-xl border border-[#dfd2c2] bg-white px-3 py-2.5 text-sm text-[#35271f] outline-none focus:border-[#d18a28]";
const labelClass = "block text-[11px] font-bold tracking-wide text-[#78675c]";

export default function CommissionerFixtureSchedulingPage() {
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [seasonId, setSeasonId] = useState("");
  const [divisionId, setDivisionId] = useState("all");
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [edits, setEdits] = useState<Record<string, FixtureEdit>>({});
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(0);
  const pageSize = 25;

  const load = useCallback(async () => {
    setLoading(true); setError("");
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
        supabase.from("seasons").select("id,name,status").order("created_at", { ascending: false }),
        supabase.from("divisions").select("id,name,sort_order").order("sort_order"),
      ]);
      if (seasonResult.error) throw seasonResult.error;
      if (divisionResult.error) throw divisionResult.error;
      setSeasons((seasonResult.data ?? []) as Season[]);
      setDivisions((divisionResult.data ?? []) as Division[]);
      setSeasonId((current) => current || seasonResult.data?.[0]?.id || "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load scheduling data.");
    } finally { setLoading(false); }
  }, []);

  const loadFixtures = useCallback(async (selectedSeason: string) => {
    if (!selectedSeason) { setFixtures([]); setEdits({}); return; }
    const supabase = getSupabaseBrowserClient();
    const { data, error: queryError } = await supabase.from("fixtures")
      .select("id,season_id,division_id,round_number,scheduled_at,venue,status,fixture_participants(model_id,participant_slot,models(public_name))")
      .eq("season_id", selectedSeason)
      .order("division_id").order("round_number").order("created_at");
    if (queryError) throw queryError;
    const rows = (data ?? []) as unknown as Fixture[];
    setFixtures(rows);
    setEdits(Object.fromEntries(rows.map((fixture) => [fixture.id, {
      scheduled_at: toLocalInput(fixture.scheduled_at),
      venue: fixture.venue ?? "",
      status: fixture.status === "postponed" || fixture.status === "cancelled" ? fixture.status : "scheduled",
    }])));
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (authorized && seasonId) void loadFixtures(seasonId).catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to load fixtures."));
    else { setFixtures([]); setEdits({}); }
  }, [authorized, seasonId, loadFixtures]);

  const filtered = useMemo(() => fixtures.filter((fixture) => divisionId === "all" || String(fixture.division_id) === divisionId), [fixtures, divisionId]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);
  const divisionName = (id: number) => divisions.find((item) => item.id === id)?.name ?? "Division";
  const modelNames = (fixture: Fixture) => [...fixture.fixture_participants].sort((a,b) => a.participant_slot-b.participant_slot).map((p) => p.models?.public_name ?? "Model").join(" vs ");

  function updateEdit(id: string, patch: Partial<FixtureEdit>) {
    setEdits((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }

  async function saveFixture(fixture: Fixture) {
    const edit = edits[fixture.id];
    if (!edit) return;
    setBusyId(fixture.id); setError(""); setNotice("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: rpcError } = await supabase.rpc("lrml_schedule_fixture", {
        p_fixture_id: fixture.id,
        p_scheduled_at: toIso(edit.scheduled_at),
        p_venue: edit.venue.trim() || null,
        p_status: edit.status,
      });
      if (rpcError) throw rpcError;
      setNotice(`Fixture updated: ${modelNames(fixture)}.`);
      await loadFixtures(seasonId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The fixture could not be saved.");
    } finally { setBusyId(""); }
  }

  return (
    <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#eadfcf] pb-6">
          <div>
            <Link href="/admin/" className="text-xs font-black tracking-[0.2em] text-[#a56d20]">LOVIST RECORDS · COMMISSIONER DASHBOARD</Link>
            <p className="mt-3 text-xs font-bold tracking-[0.2em] text-[#d87925]">COMPETITION MANAGEMENT</p>
            <h1 className="mt-1 text-3xl font-black text-[#4b2b20] sm:text-4xl">Fixture scheduling & venues</h1>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-[#78675c]">Assign kick-off dates, times and venues to generated fixtures. Reschedule or postpone upcoming fixtures. The database prevents model and venue clashes at the same scheduled time.</p>
          </div>
          <Link href="/admin/fixtures/" className="rounded-xl border border-[#d8c8b5] bg-white px-4 py-2 text-sm font-bold text-[#4b2b20]">Fixture generation</Link>
        </header>

        {loading ? <p className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8 text-[#78675c]">Verifying Commissioner access…</p>
        : !authorized ? <section className="mt-8 max-w-2xl rounded-2xl border border-[#eadfcf] bg-white p-8"><h2 className="text-xl font-extrabold text-[#4b2b20]">Commissioner access required</h2><p className="mt-3 text-sm leading-7 text-[#78675c]">Only an account with the Commissioner role assigned in the LRML database can schedule fixtures.</p><Link href="/register/" className="mt-5 inline-flex rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white">Sign in to LRML</Link></section>
        : <>
          <section className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-6">
            <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
              <label className={labelClass}>SEASON
                <select value={seasonId} onChange={(e) => { setSeasonId(e.target.value); setPage(0); setNotice(""); }} className={fieldClass}>
                  <option value="">Select a season</option>{seasons.map((season) => <option key={season.id} value={season.id}>{season.name} · {season.status}</option>)}
                </select>
              </label>
              <label className={labelClass}>DIVISION FILTER
                <select value={divisionId} onChange={(e) => { setDivisionId(e.target.value); setPage(0); }} className={fieldClass}>
                  <option value="all">All divisions</option>{divisions.map((division) => <option key={division.id} value={division.id}>{division.name}</option>)}
                </select>
              </label>
              <button type="button" onClick={() => void loadFixtures(seasonId)} disabled={!seasonId || loading} className="rounded-xl border border-[#d8c8b5] px-5 py-3 text-sm font-bold text-[#4b2b20]">Refresh fixtures</button>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-[#4b2b20] p-4 text-white"><p className="text-xs font-bold text-[#f2cf83]">TOTAL FIXTURES</p><p className="mt-1 text-2xl font-black">{fixtures.length}</p></div>
              <div className="rounded-xl border border-[#eadfcf] p-4"><p className="text-xs font-bold text-[#a56d20]">DATES ASSIGNED</p><p className="mt-1 text-2xl font-black text-[#4b2b20]">{fixtures.filter((f) => f.scheduled_at).length}</p></div>
              <div className="rounded-xl border border-[#eadfcf] p-4"><p className="text-xs font-bold text-[#a56d20]">VENUES ASSIGNED</p><p className="mt-1 text-2xl font-black text-[#4b2b20]">{fixtures.filter((f) => f.venue).length}</p></div>
            </div>
          </section>
          {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
          {notice && <p role="status" className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
          {!seasonId ? <p className="mt-8 rounded-2xl border border-dashed border-[#d8c8b5] bg-white p-8 text-center text-sm text-[#78675c]">Create a season and generate its fixtures before scheduling matches.</p>
          : fixtures.length === 0 ? <p className="mt-8 rounded-2xl border border-dashed border-[#d8c8b5] bg-white p-8 text-center text-sm text-[#78675c]">No fixtures exist for this season yet. <Link href="/admin/fixtures/" className="font-bold text-[#a56d20] underline">Generate the fixture schedule</Link>.</p>
          : <>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#78675c]">Showing {filtered.length ? page * pageSize + 1 : 0}–{Math.min((page + 1) * pageSize, filtered.length)} of {filtered.length} fixtures</p>
              <div className="flex items-center gap-2"><button type="button" disabled={page===0} onClick={() => setPage((p)=>Math.max(0,p-1))} className="rounded-lg border border-[#d8c8b5] bg-white px-3 py-2 text-sm font-bold disabled:opacity-40">Previous</button><span className="text-xs text-[#78675c]">Page {page+1} / {pageCount}</span><button type="button" disabled={page+1>=pageCount} onClick={() => setPage((p)=>Math.min(pageCount-1,p+1))} className="rounded-lg border border-[#d8c8b5] bg-white px-3 py-2 text-sm font-bold disabled:opacity-40">Next</button></div>
            </div>
            <div className="mt-4 space-y-4">
              {visible.map((fixture) => {
                const edit = edits[fixture.id];
                const locked = fixture.status === "in_progress" || fixture.status === "completed";
                return <article key={fixture.id} className="rounded-2xl border border-[#eadfcf] bg-white p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div><p className="text-xs font-black tracking-wide text-[#d18a28]">{divisionName(fixture.division_id)} · ROUND {fixture.round_number}</p><h2 className="mt-1 text-lg font-extrabold text-[#4b2b20]">{modelNames(fixture)}</h2><p className="mt-1 text-xs text-[#8a786b]">Fixture ID: {fixture.id}</p></div>
                    <span className="rounded-full bg-[#f5ead7] px-3 py-1 text-xs font-bold capitalize text-[#70452d]">{fixture.status.replaceAll("_"," ")}</span>
                  </div>
                  {locked ? <p className="mt-4 rounded-lg bg-[#f8f3eb] p-3 text-sm text-[#78675c]">Scheduling is locked because this fixture has started or finished.</p>
                  : edit && <div className="mt-5 grid gap-4 md:grid-cols-3">
                    <label className={labelClass}>DATE & KICK-OFF TIME<input type="datetime-local" value={edit.scheduled_at} onChange={(e)=>updateEdit(fixture.id,{scheduled_at:e.target.value})} className={fieldClass}/></label>
                    <label className={labelClass}>VENUE<input maxLength={200} value={edit.venue} onChange={(e)=>updateEdit(fixture.id,{venue:e.target.value})} className={fieldClass} placeholder="Enter venue or stadium"/></label>
                    <label className={labelClass}>FIXTURE STATUS<select value={edit.status} onChange={(e)=>updateEdit(fixture.id,{status:e.target.value as FixtureEdit["status"]})} className={fieldClass}><option value="scheduled">Scheduled</option><option value="postponed">Postponed</option><option value="cancelled">Cancelled</option></select></label>
                    <div className="md:col-span-3 flex flex-wrap items-center gap-3"><button type="button" onClick={()=>void saveFixture(fixture)} disabled={busyId===fixture.id || !edit.scheduled_at && edit.status==="scheduled"} className="rounded-xl bg-[#4b2b20] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-40">{busyId===fixture.id ? "Saving…" : "Save schedule"}</button><span className="text-xs text-[#8a786b]">Date and time are interpreted in your device's local time zone.</span></div>
                  </div>}
                </article>;
              })}
            </div>
          </>}
        </>}
      </div>
    </main>
  );
}

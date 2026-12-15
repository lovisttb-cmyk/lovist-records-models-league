"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Season = { id: string; name: string };
type Participant = {
  model_id: string;
  participant_slot: number;
  models: { public_name: string } | null;
};
type Fixture = {
  id: string;
  season_id: string;
  round_number: number;
  status: string;
  scheduled_at: string | null;
  divisions: { name: string } | null;
  fixture_participants: Participant[];
};

const fieldClass = "mt-2 w-full rounded-xl border border-[#dfd2c2] bg-white px-4 py-3 text-sm text-[#35271f] outline-none focus:border-[#d18a28]";

export default function CommissionerResultsPage() {
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [seasonId, setSeasonId] = useState("");
  const [fixtureId, setFixtureId] = useState("");
  const [score1, setScore1] = useState("");
  const [score2, setScore2] = useState("");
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

      const [seasonResult, fixtureResult] = await Promise.all([
        supabase.from("seasons").select("id,name").eq("status", "active").order("created_at", { ascending: false }),
        supabase.from("fixtures").select("id,season_id,round_number,status,scheduled_at,divisions(name),fixture_participants(model_id,participant_slot,models(public_name))").in("status", ["scheduled", "in_progress", "completed"]).order("round_number"),
      ]);
      if (seasonResult.error) throw seasonResult.error;
      if (fixtureResult.error) throw fixtureResult.error;
      const activeSeasons = (seasonResult.data ?? []) as Season[];
      const availableFixtures = (fixtureResult.data ?? []) as unknown as Fixture[];
      setSeasons(activeSeasons);
      setFixtures(availableFixtures);
      setSeasonId((current) => activeSeasons.some((season) => season.id === current) ? current : activeSeasons[0]?.id ?? "");
      setFixtureId((current) => availableFixtures.some((fixture) => fixture.id === current) ? current : "");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load match administration.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const seasonFixtures = fixtures.filter((fixture) => fixture.season_id === seasonId);
  const selectedFixture = seasonFixtures.find((fixture) => fixture.id === fixtureId);
  const orderedParticipants = [...(selectedFixture?.fixture_participants ?? [])].sort((a, b) => a.participant_slot - b.participant_slot);
  const modelName = (participant: Participant | undefined) => participant?.models?.public_name ?? `Model slot ${participant?.participant_slot ?? ""}`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setNotice("");
    const first = Number(score1);
    const second = Number(score2);
    if (!fixtureId || !score1.trim() || !score2.trim() || !Number.isFinite(first) || !Number.isFinite(second) || first < 0 || second < 0) {
      setError("Select a fixture and enter two valid scores of zero or greater.");
      return;
    }
    if (orderedParticipants.length !== 2) {
      setError("This fixture does not have exactly two registered participants.");
      return;
    }
    setSaving(true);
    try {
      const { data, error: rpcError } = await getSupabaseBrowserClient().rpc("lrml_record_fixture_result", {
        p_fixture_id: fixtureId,
        p_score_slot_1: first,
        p_score_slot_2: second,
      });
      if (rpcError) throw rpcError;
      const result = data as { points_1: number; points_2: number };
      setNotice(`Official result published: ${modelName(orderedParticipants[0])} ${first}–${second} ${modelName(orderedParticipants[1])}. League points awarded: ${result.points_1}–${result.points_2}. Standings have been recalculated.`);
      setScore1(""); setScore2("");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The official result could not be recorded.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="border-b border-[#eadfcf] pb-6">
          <Link href="/admin/" className="text-xs font-black tracking-[0.2em] text-[#a56d20]">LOVIST RECORDS · COMMISSIONER DASHBOARD</Link>
          <p className="mt-3 text-xs font-bold tracking-[0.2em] text-[#d87925]">COMPETITION MANAGEMENT</p>
          <h1 className="mt-1 text-3xl font-black text-[#4b2b20] sm:text-4xl">Match results & standings</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-[#78675c]">Enter and confirm the official scores for a completed fixture. The system publishes both model results, awards league points, marks the fixture completed and recalculates the division table in one database transaction.</p>
        </header>

        {loading ? <p className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8 text-[#78675c]">Verifying Commissioner access and loading active fixtures…</p>
        : !authorized ? <section className="mt-8 max-w-2xl rounded-2xl border border-[#eadfcf] bg-white p-8"><h2 className="text-xl font-extrabold text-[#4b2b20]">Commissioner access required</h2><p className="mt-3 text-sm leading-7 text-[#78675c]">Only an account with the Commissioner role assigned in the LRML database can publish official match results.</p><Link href="/register/" className="mt-5 inline-flex rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white">Sign in to LRML</Link></section>
        : <section className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-6 sm:p-8">
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block text-xs font-bold tracking-wide text-[#78675c]">ACTIVE SEASON
              <select value={seasonId} onChange={(event) => { setSeasonId(event.target.value); setFixtureId(""); setScore1(""); setScore2(""); }} className={fieldClass}>
                <option value="">Select an active season</option>
                {seasons.map((season) => <option key={season.id} value={season.id}>{season.name}</option>)}
              </select>
            </label>
            <label className="block text-xs font-bold tracking-wide text-[#78675c]">FIXTURE
              <select required value={fixtureId} onChange={(event) => { setFixtureId(event.target.value); setScore1(""); setScore2(""); }} disabled={!seasonId} className={fieldClass}>
                <option value="">Select fixture</option>
                {seasonFixtures.map((fixture) => {
                  const pair = [...fixture.fixture_participants].sort((a, b) => a.participant_slot - b.participant_slot);
                  return <option key={fixture.id} value={fixture.id}>{fixture.divisions?.name ?? "Division"} · Round {fixture.round_number} · {pair.map((p) => p.models?.public_name ?? "Model").join(" vs ")} · {fixture.status}</option>;
                })}
              </select>
            </label>
          </div>

          {selectedFixture && <div className="mt-7 rounded-xl bg-[#fff8ed] p-4 text-sm text-[#70452d]">
            <p className="font-bold">{selectedFixture.divisions?.name ?? "LRML Division"} · Round {selectedFixture.round_number}</p>
            <p className="mt-1">{selectedFixture.scheduled_at ? new Date(selectedFixture.scheduled_at).toLocaleString() : "Date not scheduled"} · Current status: {selectedFixture.status}</p>
            {selectedFixture.status === "completed" && <p className="mt-2 text-xs font-semibold">An existing result is present. Submitting revised scores will replace the official result and recalculate the table.</p>}
          </div>}

          {selectedFixture && <form onSubmit={submit} className="mt-6">
            <p className="text-xs font-black tracking-[0.18em] text-[#a56d20]">OFFICIAL FINAL SCORES</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {orderedParticipants.map((participant, index) => <label key={participant.model_id} className="block text-sm font-bold text-[#4b2b20]">{modelName(participant)}
                <input type="number" min="0" step="0.01" required value={index === 0 ? score1 : score2} onChange={(event) => index === 0 ? setScore1(event.target.value) : setScore2(event.target.value)} className={fieldClass} placeholder="Enter official score" />
              </label>)}
            </div>
            <div className="mt-5 rounded-xl border border-[#eadfcf] p-4 text-sm text-[#78675c]">
              <strong>League points:</strong> Win = 3 · Draw = 1 each · Loss = 0. A draw is determined by equal official scores.
            </div>
            {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
            {notice && <p role="status" className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
            <button type="submit" disabled={saving} className="mt-6 rounded-xl bg-[#4b2b20] px-6 py-3 text-sm font-bold text-white disabled:opacity-50">{saving ? "Publishing official result…" : "Confirm & publish official result"}</button>
            <p className="mt-3 text-xs leading-5 text-[#78675c]">Publishing is immediate. If a score is entered incorrectly, the Commissioner can submit the corrected scores again; the standings are recalculated from all published results.</p>
          </form>}

          {!selectedFixture && <div className="mt-7 rounded-xl border border-dashed border-[#d8c8b5] p-8 text-center">
            <h2 className="font-extrabold text-[#4b2b20]">{seasons.length === 0 ? "No active season yet" : seasonFixtures.length === 0 ? "No fixtures in this season" : "Select a fixture"}</h2>
            <p className="mt-2 text-sm text-[#78675c]">{seasons.length === 0 ? "Activate a season and generate its fixtures before recording results." : "Choose a fixture above to enter its official scores."}</p>
          </div>}
        </section>}
      </div>
    </main>
  );
}

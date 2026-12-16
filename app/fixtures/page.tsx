"use client";

import Link from "next/link";
import LrmlEditorialBanner from "@/components/lrml-editorial-banner";
import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Participant = {
  model_id: string;
  participant_slot: number;
  models: { public_name: string } | null;
};

type Fixture = {
  id: string;
  round_number: number;
  scheduled_at: string | null;
  venue: string | null;
  status: string;
  divisions: { name: string } | null;
  seasons: { name: string; status: string } | null;
  fixture_participants: Participant[];
};

function formatKickoff(value: string | null) {
  if (!value) return "Date to be announced";
  return new Date(value).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }) + " WAT";
}

export default function FixturesPage() {
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [roundFilter, setRoundFilter] = useState("all");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error: queryError } = await getSupabaseBrowserClient()
          .from("fixtures")
          .select("id,round_number,scheduled_at,venue,status,divisions(name),seasons(name,status),fixture_participants(model_id,participant_slot,models(public_name))")
          .order("scheduled_at", { ascending: true, nullsFirst: false })
          .order("round_number", { ascending: true });
        if (queryError) throw queryError;
        if (active) setFixtures((data ?? []) as unknown as Fixture[]);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load fixtures.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  const divisions = useMemo(
    () => [...new Set(fixtures.map((fixture) => fixture.divisions?.name).filter((name): name is string => Boolean(name)))].sort(),
    [fixtures],
  );
  const rounds = useMemo(
    () => [...new Set(fixtures.filter((fixture) => divisionFilter === "all" || fixture.divisions?.name === divisionFilter).map((fixture) => fixture.round_number))].sort((a, b) => a - b),
    [fixtures, divisionFilter],
  );
  const visibleFixtures = useMemo(
    () => fixtures.filter((fixture) =>
      (divisionFilter === "all" || fixture.divisions?.name === divisionFilter) &&
      (roundFilter === "all" || String(fixture.round_number) === roundFilter),
    ),
    [fixtures, divisionFilter, roundFilter],
  );

  function matchup(fixture: Fixture) {
    const participants = [...(fixture.fixture_participants ?? [])].sort((a, b) => a.participant_slot - b.participant_slot);
    return [0, 1].map((slot) => participants[slot]?.models?.public_name || `Participant ${slot + 1}`);
  }

  return (
    <main className="min-h-screen bg-[#081426]">
      <header className="border-b border-[#24415f] bg-[#10233d] px-6 py-5">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link href="/" className="font-black tracking-[0.18em] text-[#eaf2fc]">LRML</Link>
          <nav className="flex flex-wrap gap-4 text-sm font-semibold text-[#eaf2fc]">
            <Link href="/divisions/">Divisions</Link><Link href="/models/">Models</Link><Link href="/results/">Results</Link><Link href="/standings/">Standings</Link>
          </nav>
        </div>
      </header>
      <section className="mx-auto max-w-6xl px-6 py-16">
        <p className="text-xs font-black tracking-[0.28em] text-[#ffb52e]">COMPETITION CALENDAR</p>
        <h1 className="mt-3 text-4xl font-black text-[#eaf2fc] md:text-5xl">Fixtures</h1>
        <p className="mt-5 max-w-2xl leading-7 text-[#a9bfd8]">Explore official LRML matchups, rounds, divisions, kick-off times and venues. Dates and times are displayed in West Africa Time (WAT).</p>
        <LrmlEditorialBanner variant="fixtures" />

        {loading && <p className="mt-10 text-sm text-[#a9bfd8]">Loading fixtures…</p>}
        {error && <p role="alert" className="mt-10 rounded-xl border border-[#805f35] bg-[#10233d] p-5 text-sm text-[#ffb52e]">Fixtures could not be loaded. {error}</p>}
        {!loading && !error && fixtures.length === 0 && <div className="mt-10 rounded-2xl border border-[#24415f] bg-[#10233d] p-8"><h2 className="text-xl font-extrabold text-[#eaf2fc]">Fixtures have not been published yet.</h2><p className="mt-3 text-sm leading-6 text-[#a9bfd8]">The league schedule will appear here after the season fixtures are released.</p></div>}

        {!loading && !error && fixtures.length > 0 && <>
          <div className="mt-10 rounded-2xl border border-[#24415f] bg-[#10233d] p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-bold tracking-wide text-[#a9bfd8]">FILTER BY DIVISION
                <select value={divisionFilter} onChange={(event) => { setDivisionFilter(event.target.value); setRoundFilter("all"); }} className="mt-2 w-full rounded-xl border border-[#355575] bg-[#081426] px-4 py-3 text-sm text-white outline-none focus:border-[#00d9ff]">
                  <option value="all">All divisions</option>
                  {divisions.map((division) => <option key={division} value={division}>{division}</option>)}
                </select>
              </label>
              <label className="text-xs font-bold tracking-wide text-[#a9bfd8]">FILTER BY ROUND
                <select value={roundFilter} onChange={(event) => setRoundFilter(event.target.value)} className="mt-2 w-full rounded-xl border border-[#355575] bg-[#081426] px-4 py-3 text-sm text-white outline-none focus:border-[#00d9ff]">
                  <option value="all">All rounds</option>
                  {rounds.map((round) => <option key={round} value={round}>Round {round}</option>)}
                </select>
              </label>
            </div>
            <p className="mt-4 text-xs text-[#8ca9c8]">Showing {visibleFixtures.length} of {fixtures.length} fixtures</p>
          </div>

          <div className="mt-6 space-y-4">
            {visibleFixtures.map((fixture) => {
              const [home, away] = matchup(fixture);
              return <article key={fixture.id} className="rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-black tracking-[0.18em] text-[#ffb52e]">{fixture.divisions?.name ?? "LRML DIVISION"} · ROUND {fixture.round_number}</p>
                    <p className="mt-2 text-xs font-semibold text-[#8ca9c8]">{fixture.seasons?.name ?? "League season"}</p>
                  </div>
                  <span className="rounded-full bg-[#173553] px-4 py-2 text-xs font-bold capitalize text-[#ffb52e]">{fixture.status.replaceAll("_", " ")}</span>
                </div>
                <div className="mt-5 grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
                  <div className="rounded-xl border border-[#24415f] bg-[#081426] p-4 text-center">
                    <p className="text-[10px] font-black tracking-[0.18em] text-[#55bfff]">MODEL 1</p>
                    <p className="mt-2 text-lg font-black text-[#eaf2fc]">{home}</p>
                  </div>
                  <span className="text-center text-sm font-black tracking-[0.18em] text-[#ffb52e]">VS</span>
                  <div className="rounded-xl border border-[#24415f] bg-[#081426] p-4 text-center">
                    <p className="text-[10px] font-black tracking-[0.18em] text-[#55bfff]">MODEL 2</p>
                    <p className="mt-2 text-lg font-black text-[#eaf2fc]">{away}</p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#a9bfd8]">
                  <span><strong className="text-[#eaf2fc]">Kick-off:</strong> {formatKickoff(fixture.scheduled_at)}</span>
                  <span><strong className="text-[#eaf2fc]">Venue:</strong> {fixture.venue || "To be announced"}</span>
                </div>
              </article>;
            })}
            {visibleFixtures.length === 0 && <p className="rounded-xl border border-[#24415f] bg-[#10233d] p-6 text-sm text-[#a9bfd8]">No fixtures match these filters.</p>}
          </div>
        </>}
      </section>
    </main>
  );
}

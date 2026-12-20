"use client";

import Link from "next/link";
import LrmlEditorialBanner from "@/components/lrml-editorial-banner";
import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Result = {
  id: string;
  fixture_id: string;
  model_id: string;
  score: number | null;
  points: number;
  placement: number | null;
  published_at: string | null;
  models: { public_name: string } | null;
  fixtures: {
    round_number: number;
    scheduled_at: string | null;
    venue: string | null;
    divisions: { name: string } | null;
    seasons: { name: string } | null;
  } | null;
};

type MatchResult = {
  fixtureId: string;
  season: string;
  division: string;
  round: number | null;
  scheduledAt: string | null;
  venue: string | null;
  publishedAt: string | null;
  entries: Result[];
};

function formatDate(value: string | null, includeTime = false) {
  if (!value) return "Date not recorded";
  return new Date(value).toLocaleString("en-GB", {
    dateStyle: "medium",
    ...(includeTime ? { timeStyle: "short" as const } : {}),
    timeZone: "Africa/Lagos",
  }) + (includeTime ? " WAT" : "");
}

export default function ResultsPage() {
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [seasonFilter, setSeasonFilter] = useState("all");
  const [divisionFilter, setDivisionFilter] = useState("all");

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const { data, error: queryError } = await getSupabaseBrowserClient()
          .from("results")
          .select("id,fixture_id,model_id,score,points,placement,published_at,models(public_name),fixtures(round_number,scheduled_at,venue,divisions(name),seasons(name))")
          .eq("is_final", true)
          .not("published_at", "is", null)
          .order("published_at", { ascending: false });

        if (queryError) throw queryError;
        if (active) setResults((data ?? []) as unknown as Result[]);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load results.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => { active = false; };
  }, []);

  const matches = useMemo(() => {
    const grouped = new Map<string, MatchResult>();

    for (const result of results) {
      const fixture = result.fixtures;
      const existing = grouped.get(result.fixture_id);

      if (existing) {
        existing.entries.push(result);
        if (result.published_at && (!existing.publishedAt || result.published_at > existing.publishedAt)) {
          existing.publishedAt = result.published_at;
        }
      } else {
        grouped.set(result.fixture_id, {
          fixtureId: result.fixture_id,
          season: fixture?.seasons?.name ?? "Published league season",
          division: fixture?.divisions?.name ?? "Division not available",
          round: fixture?.round_number ?? null,
          scheduledAt: fixture?.scheduled_at ?? null,
          venue: fixture?.venue ?? null,
          publishedAt: result.published_at,
          entries: [result],
        });
      }
    }

    return [...grouped.values()].map((match) => ({
      ...match,
      entries: [...match.entries].sort((a, b) => {
        if (a.placement === null) return 1;
        if (b.placement === null) return -1;
        return a.placement - b.placement;
      }),
    }));
  }, [results]);

  const seasons = useMemo(
    () => [...new Set(matches.map((match) => match.season))].sort(),
    [matches],
  );
  const divisions = useMemo(
    () => [...new Set(matches.filter((match) => seasonFilter === "all" || match.season === seasonFilter).map((match) => match.division))].sort(),
    [matches, seasonFilter],
  );
  const visibleMatches = useMemo(
    () => matches.filter((match) =>
      (seasonFilter === "all" || match.season === seasonFilter) &&
      (divisionFilter === "all" || match.division === divisionFilter),
    ),
    [matches, seasonFilter, divisionFilter],
  );

  return (
    <main className="min-h-screen bg-[#081426]">
      <header className="border-b border-[#24415f] bg-[#10233d] px-6 py-5">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <Link href="/" className="font-black tracking-[0.18em] text-[#eaf2fc]">LRML</Link>
          <nav aria-label="Main navigation" className="flex flex-wrap gap-4 text-sm font-semibold text-[#eaf2fc]">
            <Link href="/divisions/">Divisions</Link>
            <Link href="/models/">Models</Link>
            <Link href="/fixtures/">Fixtures</Link>
            <Link href="/standings/">Standings</Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-16">
        <p className="text-xs font-black tracking-[0.28em] text-[#ffb52e]">OFFICIAL COMPETITION RECORD</p>
        <h1 className="mt-3 text-4xl font-black text-[#eaf2fc] md:text-5xl">Results</h1>
        <p className="mt-5 max-w-2xl leading-7 text-[#a9bfd8]">
          Published final match records, official model scores, placements and league points.
          Wins earn 3 points, draws 1 point each, and losses 0 points.
        </p>
        <LrmlEditorialBanner variant="results" />

        {loading && <p className="mt-10 text-sm text-[#a9bfd8]">Loading published results…</p>}
        {error && <p role="alert" className="mt-10 rounded-xl border border-[#805f35] bg-[#10233d] p-5 text-sm text-[#ffb52e]">Results could not be loaded. {error}</p>}

        {!loading && !error && results.length === 0 && (
          <div className="mt-10 rounded-2xl border border-[#24415f] bg-[#10233d] p-8">
            <h2 className="text-xl font-extrabold text-[#eaf2fc]">No final results published yet.</h2>
            <p className="mt-3 text-sm leading-6 text-[#a9bfd8]">Official match records will appear here after the Commissioner confirms and publishes final results.</p>
          </div>
        )}

        {!loading && !error && matches.length > 0 && (
          <>
            <div className="mt-10 rounded-2xl border border-[#24415f] bg-[#10233d] p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-bold tracking-wide text-[#a9bfd8]">
                  FILTER BY SEASON
                  <select
                    value={seasonFilter}
                    onChange={(event) => { setSeasonFilter(event.target.value); setDivisionFilter("all"); }}
                    className="mt-2 w-full rounded-xl border border-[#355575] bg-[#081426] px-4 py-3 text-sm text-white outline-none focus:border-[#00d9ff]"
                  >
                    <option value="all">All seasons</option>
                    {seasons.map((season) => <option key={season} value={season}>{season}</option>)}
                  </select>
                </label>
                <label className="text-xs font-bold tracking-wide text-[#a9bfd8]">
                  FILTER BY DIVISION
                  <select
                    value={divisionFilter}
                    onChange={(event) => setDivisionFilter(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-[#355575] bg-[#081426] px-4 py-3 text-sm text-white outline-none focus:border-[#00d9ff]"
                  >
                    <option value="all">All divisions</option>
                    {divisions.map((division) => <option key={division} value={division}>{division}</option>)}
                  </select>
                </label>
              </div>
              <p className="mt-4 text-xs text-[#8ca9c8]" aria-live="polite">
                Showing {visibleMatches.length} of {matches.length} published matches
              </p>
            </div>

            <div className="mt-6 space-y-5">
              {visibleMatches.map((match) => (
                <article key={match.fixtureId} className="overflow-hidden rounded-2xl border border-[#24415f] bg-[#10233d]">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#24415f] px-5 py-4">
                    <div>
                      <p className="text-xs font-black tracking-[0.16em] text-[#ffb52e]">{match.division}{match.round ? ` · ROUND ${match.round}` : ""}</p>
                      <p className="mt-1 text-sm font-semibold text-[#eaf2fc]">{match.season}</p>
                      <p className="mt-1 text-xs text-[#8ca9c8]">
                        {match.scheduledAt ? formatDate(match.scheduledAt, true) : "Fixture date not available"}
                        {match.venue ? ` · ${match.venue}` : ""}
                      </p>
                    </div>
                    <span className="rounded-full border border-[#00d9ff]/30 bg-[#00d9ff]/10 px-3 py-1.5 text-[10px] font-black tracking-[0.14em] text-[#55bfff]">FINAL · PUBLISHED</span>
                  </div>

                  <div className="divide-y divide-[#24415f]">
                    {match.entries.map((result) => (
                      <div key={result.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-center sm:gap-6">
                        <p className="font-bold text-[#eaf2fc]">{result.models?.public_name ?? "Model profile not publicly listed"}</p>
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wide text-[#8ca9c8]">Official score</p>
                          <p className="mt-1 font-black tabular-nums text-[#55bfff]">{result.score === null ? "—" : Number(result.score).toLocaleString()}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wide text-[#8ca9c8]">Points</p>
                          <p className="mt-1 font-bold tabular-nums text-[#eaf2fc]">{Number(result.points).toLocaleString()}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wide text-[#8ca9c8]">Placement</p>
                          <p className="mt-1 font-bold text-[#ffb52e]">{result.placement ? `#${result.placement}` : "Draw"}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="px-5 pb-4 text-[11px] text-[#8099b5]">Published {formatDate(match.publishedAt)}</p>
                </article>
              ))}

              {visibleMatches.length === 0 && (
                <p className="rounded-xl border border-[#24415f] bg-[#10233d] p-6 text-sm text-[#a9bfd8]">No published matches match these filters.</p>
              )}
            </div>
          </>
        )}
      </section>
    </main>
  );
}

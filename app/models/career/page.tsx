"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type RecordRow = {
  id: string;
  season_id: string;
  division_id: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  score_for: number;
  score_against: number;
  seasons: { name: string } | null;
  divisions: { name: string } | null;
};

export default function ModelCareerPage() {
  const [modelId, setModelId] = useState("");
  const [modelName, setModelName] = useState("");
  const [rows, setRows] = useState<RecordRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const id = new URLSearchParams(window.location.search).get("id");
        if (!id) throw new Error("Model career record not found.");

        const db = getSupabaseBrowserClient();
        const { data: model, error: modelError } = await db
          .from("models")
          .select("id,public_name")
          .eq("id", id)
          .eq("status", "approved")
          .eq("is_public", true)
          .maybeSingle();

        if (modelError) throw modelError;
        if (!model) throw new Error("This model record is not available for public viewing.");

        const { data, error: recordError } = await db
          .from("league_standings")
          .select("id,season_id,division_id,played,wins,draws,losses,points,score_for,score_against,seasons(name),divisions(name)")
          .eq("model_id", id);

        if (recordError) throw recordError;
        if (active) {
          setModelId(id);
          setModelName(model.public_name);
          setRows((data ?? []) as unknown as RecordRow[]);
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load career records.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  const totals = useMemo(() => rows.reduce((acc, row) => ({
    played: acc.played + Number(row.played),
    wins: acc.wins + Number(row.wins),
    draws: acc.draws + Number(row.draws),
    losses: acc.losses + Number(row.losses),
    points: acc.points + Number(row.points),
    scored: acc.scored + Number(row.score_for),
    conceded: acc.conceded + Number(row.score_against),
  }), { played: 0, wins: 0, draws: 0, losses: 0, points: 0, scored: 0, conceded: 0 }), [rows]);

  const seasons = useMemo(() => {
    const groups = new Map<string, RecordRow[]>();
    for (const row of rows) {
      const group = groups.get(row.season_id) ?? [];
      group.push(row);
      groups.set(row.season_id, group);
    }
    return [...groups.entries()].map(([id, records]) => ({ id, records }));
  }, [rows]);

  const winRate = totals.played ? Math.round((totals.wins / totals.played) * 100) : 0;
  const scoreDifference = totals.scored - totals.conceded;
  const stats = [
    { label: "Appearances", value: totals.played, note: "Official matches" },
    { label: "Wins", value: totals.wins, note: "Matches won" },
    { label: "League points", value: totals.points, note: "Points earned" },
    { label: "Win rate", value: totals.played ? `${winRate}%` : "—", note: "Wins per appearance" },
    { label: "Draws", value: totals.draws, note: "Matches drawn" },
    { label: "Losses", value: totals.losses, note: "Matches lost" },
    { label: "Scores for", value: totals.scored.toFixed(1), note: "Official score total" },
    { label: "Score difference", value: totals.played ? `${scoreDifference > 0 ? "+" : ""}${scoreDifference.toFixed(1)}` : "—", note: `${totals.conceded.toFixed(1)} against` },
  ];

  return (
    <main className="min-h-screen bg-[#081426] text-[#eaf2fc]">
      <header className="border-b border-[#24415f] bg-[#10233d] px-5 py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <Link href="/" className="font-black tracking-[0.18em] text-[#eaf2fc]">LOVIST RECORDS · LRML</Link>
          <nav aria-label="Career navigation" className="flex items-center gap-5 text-sm font-semibold">
            <Link href="/models/" className="text-[#a9bfd8] transition hover:text-[#00d9ff]">Model directory</Link>
            {modelId && <Link href={`/models/profile/?id=${encodeURIComponent(modelId)}`} className="text-[#ffb52e] transition hover:text-[#00d9ff]">Model profile</Link>}
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
        <div className="relative overflow-hidden rounded-[2rem] border border-[#24415f] bg-[#10233d] p-7 shadow-2xl shadow-black/20 sm:p-10">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_0%,rgba(0,217,255,.17),transparent_42%),radial-gradient(ellipse_at_0%_100%,rgba(255,181,46,.09),transparent_42%)]" />
          <div className="relative">
            <p className="text-xs font-black tracking-[0.28em] text-[#ffb52e]">OFFICIAL LRML RECORD</p>
            <h1 className="mt-3 text-4xl font-black tracking-tight text-[#eaf2fc] sm:text-5xl">Career statistics</h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-[#a9bfd8]">
              A season-by-season record of published league appearances, results and points.
            </p>
            {modelName && <div className="mt-7 inline-flex items-center gap-3 rounded-full border border-[#426080] bg-[#081426]/65 px-4 py-2">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-[#00d9ff]/15 text-sm font-black text-[#00d9ff]">{modelName.trim().charAt(0).toUpperCase()}</span>
              <span className="text-sm font-bold text-[#eaf2fc]">{modelName}</span>
              <span className="text-[10px] font-black tracking-wider text-[#55bfff]">MODEL</span>
            </div>}
          </div>
        </div>

        {loading && <p className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6 text-sm text-[#a9bfd8]" role="status">Loading official career record…</p>}

        {!loading && error && (
          <section className="mt-8 rounded-2xl border border-[#805f35] bg-[#10233d] p-8" role="alert">
            <h2 className="text-2xl font-black text-[#eaf2fc]">Career record unavailable</h2>
            <p className="mt-3 text-sm leading-6 text-[#a9bfd8]">{error}</p>
            <Link href="/models/" className="mt-6 inline-flex rounded-full bg-[#00d9ff] px-5 py-3 text-sm font-black text-[#081426]">Return to model directory</Link>
          </section>
        )}

        {!loading && !error && (
          <>
            <section aria-label="Career totals" className="mt-8">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-black tracking-[0.22em] text-[#55bfff]">CAREER OVERVIEW</p>
                  <h2 className="mt-2 text-2xl font-black text-[#eaf2fc]">Performance at a glance</h2>
                </div>
                <span className="text-xs text-[#8ca9c8]">{seasons.length} {seasons.length === 1 ? "season" : "seasons"} recorded</span>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {stats.map((stat, index) => (
                  <article key={stat.label} className={`rounded-2xl border p-5 ${index === 1 || index === 2 ? "border-[#00d9ff]/35 bg-[#0d2943]" : "border-[#24415f] bg-[#10233d]"}`}>
                    <p className="text-[10px] font-black uppercase tracking-[0.15em] text-[#8ca9c8]">{stat.label}</p>
                    <p className="mt-3 text-3xl font-black tabular-nums text-[#eaf2fc]">{stat.value}</p>
                    <p className="mt-2 text-xs text-[#8ca9c8]">{stat.note}</p>
                  </article>
                ))}
              </div>
            </section>

            <section className="mt-12">
              <div>
                <p className="text-xs font-black tracking-[0.22em] text-[#ffb52e]">COMPETITION HISTORY</p>
                <h2 className="mt-2 text-2xl font-black text-[#eaf2fc]">Season-by-season record</h2>
              </div>

              {!rows.length ? (
                <div className="mt-5 rounded-2xl border border-dashed border-[#355575] bg-[#10233d]/75 p-8 sm:p-10">
                  <p className="text-xs font-black tracking-[0.2em] text-[#55bfff]">NO OFFICIAL MATCH RECORD YET</p>
                  <h3 className="mt-3 text-xl font-black text-[#eaf2fc]">The career record will grow here.</h3>
                  <p className="mt-3 max-w-2xl text-sm leading-7 text-[#a9bfd8]">
                    Published league standings will appear once this model has taken part in an official LRML season. Only approved public model records are shown.
                  </p>
                  <Link href="/fixtures/" className="mt-6 inline-flex rounded-full border border-[#426080] px-5 py-3 text-sm font-bold text-[#55bfff] transition hover:border-[#00d9ff] hover:text-[#00d9ff]">
                    Explore league fixtures
                  </Link>
                </div>
              ) : (
                <div className="mt-6 space-y-6">
                  {seasons.map((season) => {
                    const seasonTotals = season.records.reduce((acc, row) => ({
                      played: acc.played + Number(row.played),
                      wins: acc.wins + Number(row.wins),
                      draws: acc.draws + Number(row.draws),
                      losses: acc.losses + Number(row.losses),
                      points: acc.points + Number(row.points),
                      scored: acc.scored + Number(row.score_for),
                      conceded: acc.conceded + Number(row.score_against),
                    }), { played: 0, wins: 0, draws: 0, losses: 0, points: 0, scored: 0, conceded: 0 });
                    const seasonWinRate = seasonTotals.played ? Math.round(seasonTotals.wins / seasonTotals.played * 100) : 0;
                    return (
                      <article key={season.id} className="overflow-hidden rounded-2xl border border-[#24415f] bg-[#10233d] shadow-lg shadow-black/15">
                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#24415f] bg-[#0d2038] px-5 py-5 sm:px-7">
                          <div>
                            <p className="text-[10px] font-black tracking-[0.2em] text-[#ffb52e]">SEASON RECORD</p>
                            <h3 className="mt-1 text-xl font-black text-[#eaf2fc]">{season.records[0].seasons?.name ?? "LRML Season"}</h3>
                          </div>
                          <div className="text-right">
                            <p className="text-2xl font-black text-[#00d9ff]">{seasonTotals.points} <span className="text-xs font-bold text-[#8ca9c8]">PTS</span></p>
                            <p className="text-xs text-[#8ca9c8]">{seasonWinRate}% win rate</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-px bg-[#24415f] sm:grid-cols-4">
                          {[
                            ["Played", seasonTotals.played],
                            ["Won", seasonTotals.wins],
                            ["Drawn", seasonTotals.draws],
                            ["Lost", seasonTotals.losses],
                          ].map(([label, value]) => (
                            <div key={label} className="bg-[#10233d] px-5 py-4">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8ca9c8]">{label}</p>
                              <p className="mt-1 text-xl font-black tabular-nums text-[#eaf2fc]">{value}</p>
                            </div>
                          ))}
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[620px] text-left text-sm">
                            <caption className="sr-only">{season.records[0].seasons?.name ?? "LRML Season"} division performance</caption>
                            <thead className="bg-[#173553] text-[10px] uppercase tracking-wider text-[#b8cbe0]">
                              <tr>{["Division", "P", "W", "D", "L", "SF", "SA", "Pts"].map((heading) => <th key={heading} scope="col" className="px-4 py-3">{heading}</th>)}</tr>
                            </thead>
                            <tbody>
                              {season.records.map((row) => (
                                <tr key={row.id} className="border-t border-[#24415f] text-[#c6d5e6]">
                                  <th scope="row" className="px-4 py-4 font-bold text-[#eaf2fc]">{row.divisions?.name ?? "Division"}</th>
                                  <td className="px-4 py-4 tabular-nums">{row.played}</td>
                                  <td className="px-4 py-4 tabular-nums">{row.wins}</td>
                                  <td className="px-4 py-4 tabular-nums">{row.draws}</td>
                                  <td className="px-4 py-4 tabular-nums">{row.losses}</td>
                                  <td className="px-4 py-4 tabular-nums">{Number(row.score_for).toFixed(1)}</td>
                                  <td className="px-4 py-4 tabular-nums">{Number(row.score_against).toFixed(1)}</td>
                                  <td className="px-4 py-4 font-black tabular-nums text-[#00d9ff]">{row.points}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <p className="mt-9 border-t border-[#24415f] pt-6 text-xs leading-6 text-[#819ab6]">
              Statistics are calculated from official LRML league standings. Only approved public model records are displayed. Historical totals may change if an authorised correction is made to official competition records. Individual judge assessments and private weighted scores are not displayed here.
            </p>
          </>
        )}
      </section>
    </main>
  );
}

"use client";

import Link from "next/link";
import LrmlEditorialBanner from "@/components/lrml-editorial-banner";
import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Row = {
  id: string; season_id: string; division_id: number; model_id: string;
  played: number; wins: number; draws: number; losses: number;
  points: number; score_for: number; score_against: number;
  models: { public_name: string } | null;
  divisions: { name: string; sort_order: number } | null;
  seasons: { name: string } | null;
};
type Metric = "points" | "wins" | "win_rate" | "difference" | "score_for";

const metrics: { key: Metric; label: string; description: string }[] = [
  { key: "points", label: "Points", description: "Total league points earned" },
  { key: "wins", label: "Wins", description: "Official match victories" },
  { key: "win_rate", label: "Win rate", description: "Wins as a percentage of matches played" },
  { key: "difference", label: "Score difference", description: "Scores for minus scores against" },
  { key: "score_for", label: "Scores for", description: "Total official scores recorded" },
];

export default function RankingsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [seasonId, setSeasonId] = useState("");
  const [divisionId, setDivisionId] = useState("");
  const [metric, setMetric] = useState<Metric>("points");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error: queryError } = await getSupabaseBrowserClient()
          .from("league_standings")
          .select("id,season_id,division_id,model_id,played,wins,draws,losses,points,score_for,score_against,models(public_name),divisions(name,sort_order),seasons(name)");
        if (queryError) throw queryError;
        const records = (data ?? []) as unknown as Row[];
        if (active) {
          setRows(records);
          const seasons = [...new Set(records.map((r) => r.season_id))];
          const firstSeason = records.find((r) => r.season_id === seasons[0]);
          setSeasonId(seasons[0] ?? "");
          setDivisionId(firstSeason ? String(firstSeason.division_id) : "");
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load official performance rankings.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  const seasons = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of rows) if (!map.has(row.season_id)) map.set(row.season_id, row.seasons?.name ?? "LRML Season");
    return [...map.entries()];
  }, [rows]);

  const divisions = useMemo(() => {
    const map = new Map<number, { name: string; order: number }>();
    for (const row of rows.filter((r) => r.season_id === seasonId)) {
      map.set(row.division_id, { name: row.divisions?.name ?? "Division", order: row.divisions?.sort_order ?? row.division_id });
    }
    return [...map.entries()].sort((a, b) => a[1].order - b[1].order);
  }, [rows, seasonId]);

  const ranked = useMemo(() => {
    const selected = rows.filter((r) => r.season_id === seasonId && String(r.division_id) === divisionId);
    const value = (r: Row) => {
      if (metric === "wins") return Number(r.wins);
      if (metric === "win_rate") return r.played ? Number(r.wins) / Number(r.played) : 0;
      if (metric === "difference") return Number(r.score_for) - Number(r.score_against);
      if (metric === "score_for") return Number(r.score_for);
      return Number(r.points);
    };
    return selected.sort((a, b) => value(b) - value(a)
      || Number(b.points) - Number(a.points)
      || (Number(b.score_for) - Number(b.score_against)) - (Number(a.score_for) - Number(a.score_against))
      || Number(b.score_for) - Number(a.score_for)
      || (a.models?.public_name ?? "").localeCompare(b.models?.public_name ?? ""));
  }, [rows, seasonId, divisionId, metric]);

  const activeMetric = metrics.find((m) => m.key === metric)!;
  const divisionName = divisions.find(([id]) => String(id) === divisionId)?.[1].name ?? "Division";

  return (
    <main className="min-h-screen bg-[#081426] text-[#eaf2fc]">
      <header className="border-b border-[#24415f] bg-[#10233d] px-5 py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <Link href="/" className="font-black tracking-[0.18em] text-[#eaf2fc]">LOVIST RECORDS · LRML</Link>
          <nav className="flex flex-wrap gap-4 text-sm font-semibold text-[#eaf2fc]"><Link href="/standings/">Standings</Link><Link href="/history/">History</Link><Link href="/awards/">Awards</Link></nav>
        </div>
      </header>
      <section className="bg-[#10233d] px-5 py-14 text-white sm:py-16">
        <div className="mx-auto max-w-6xl">
          <p className="text-xs font-black tracking-[0.25em] text-[#f0c75d]">OFFICIAL LEAGUE PERFORMANCE</p>
          <h1 className="mt-3 text-4xl font-black sm:text-5xl">Performance Rankings</h1>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-[#a9bfd8]">Compare official match performance within each LRML division and season. Rankings are calculated from published league standings—not private judging assessments.</p>
      <LrmlEditorialBanner variant="rankings" />
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 py-10">
        {loading && <p className="rounded-xl border border-[#24415f] bg-[#10233d] p-6 text-sm text-[#a9bfd8]">Loading official rankings…</p>}
        {error && <p role="alert" className="rounded-xl border border-[#805f35] bg-[#10233d] p-5 text-sm text-[#ffb52e]">{error}</p>}
        {!loading && !error && rows.length === 0 && <div className="rounded-2xl border border-dashed border-[#355675] bg-[#10233d] p-9"><h2 className="text-xl font-black text-[#eaf2fc]">Rankings are not available yet</h2><p className="mt-2 text-sm leading-6 text-[#a9bfd8]">Official rankings will appear after a season has recorded league standings.</p></div>}
        {!loading && !error && rows.length > 0 && <>
          <div className="grid gap-4 rounded-2xl border border-[#24415f] bg-[#10233d] p-5 sm:grid-cols-2">
            <label className="text-xs font-black tracking-wide text-[#a9bfd8]">SEASON
              <select value={seasonId} onChange={(e) => { const nextSeason = e.target.value; setSeasonId(nextSeason); const first = rows.filter((r) => r.season_id === nextSeason).sort((a, b) => (a.divisions?.sort_order ?? a.division_id) - (b.divisions?.sort_order ?? b.division_id))[0]; setDivisionId(first ? String(first.division_id) : ""); }} className="mt-2 w-full rounded-xl border border-[#355675] bg-[#081426] px-4 py-3 text-sm font-semibold text-[#eaf2fc]">
                {seasons.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label className="text-xs font-black tracking-wide text-[#a9bfd8]">DIVISION
              <select value={divisionId} onChange={(e) => setDivisionId(e.target.value)} className="mt-2 w-full rounded-xl border border-[#355675] bg-[#081426] px-4 py-3 text-sm font-semibold text-[#eaf2fc]">
                {divisions.map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
            <div><p className="text-xs font-black tracking-[0.2em] text-[#ffb52e]">RANKING CATEGORY</p><h2 className="mt-1 text-2xl font-black text-[#eaf2fc]">{divisionName}</h2><p className="mt-1 text-sm text-[#a9bfd8]">{activeMetric.description}</p></div>
            <label className="text-xs font-black tracking-wide text-[#a9bfd8]">RANK BY
              <select value={metric} onChange={(e) => setMetric(e.target.value as Metric)} className="mt-2 block min-w-52 rounded-xl border border-[#355675] bg-[#10233d] px-4 py-3 text-sm font-semibold text-[#eaf2fc]">
                {metrics.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-5 overflow-hidden rounded-2xl border border-[#24415f] bg-[#10233d]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-[#10233d] text-white"><tr><th className="px-4 py-4">Rank</th><th className="px-4 py-4">Model</th><th className="px-3 py-4">P</th><th className="px-3 py-4">W</th><th className="px-3 py-4">D</th><th className="px-3 py-4">L</th><th className="px-3 py-4">Win rate</th><th className="px-3 py-4">Difference</th><th className="px-4 py-4">Points</th></tr></thead>
                <tbody>{ranked.map((r, i) => <tr key={r.id} className="border-t border-[#24415f]"><td className="px-4 py-4 font-black text-[#ffb52e]">{i + 1}</td><td className="px-4 py-4 font-bold text-[#eaf2fc]"><Link className="hover:underline" href={`/models/career?id=${encodeURIComponent(r.model_id)}`}>{r.models?.public_name ?? "Model profile not publicly listed"}</Link></td><td className="px-3 py-4">{r.played}</td><td className="px-3 py-4">{r.wins}</td><td className="px-3 py-4">{r.draws}</td><td className="px-3 py-4">{r.losses}</td><td className="px-3 py-4 tabular-nums">{r.played ? (Number(r.wins) / Number(r.played) * 100).toFixed(1) + "%" : "—"}</td><td className="px-3 py-4 tabular-nums">{(Number(r.score_for) - Number(r.score_against)).toFixed(1)}</td><td className="px-4 py-4 font-black text-[#eaf2fc]">{r.points}</td></tr>)}</tbody>
              </table>
            </div>
          </div>
          <p className="mt-4 text-xs leading-6 text-[#8ca9c8]">Rankings compare models within the selected division and season only. Sorting by another metric does not change official division standings or promotion/relegation positions. Scores, assessments and judge identities are not published here.</p>
        </>}
      </section>
    </main>
  );
}

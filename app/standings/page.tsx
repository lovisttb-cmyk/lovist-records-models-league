"use client";

import Link from "next/link";
import LrmlEditorialBanner from "@/components/lrml-editorial-banner";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Standing = {
  id: string;
  season_id: string;
  division_id: number;
  model_id: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  score_for: number;
  score_against: number;
  models: { public_name: string } | null;
  divisions: { name: string } | null;
  seasons: { name: string } | null;
};

export default function StandingsPage() {
  const [rows, setRows] = useState<Standing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error: queryError } = await getSupabaseBrowserClient()
          .from("league_standings")
          .select("id,season_id,division_id,model_id,played,wins,draws,losses,points,score_for,score_against,models(public_name),divisions(name),seasons(name)")
          .order("points", { ascending: false })
          .order("score_for", { ascending: false });
        if (queryError) throw queryError;
        if (active) setRows((data ?? []) as unknown as Standing[]);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load standings.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  const groups = rows.reduce<Record<string, Standing[]>>((acc, row) => {
    const key = `${row.season_id}:${row.division_id}`;
    (acc[key] ??= []).push(row);
    return acc;
  }, {});
  for (const group of Object.values(groups)) {
    group.sort((a, b) => Number(b.points) - Number(a.points)
      || (Number(b.score_for) - Number(b.score_against)) - (Number(a.score_for) - Number(a.score_against))
      || Number(b.score_for) - Number(a.score_for));
  }

  return (
    <main className="min-h-screen bg-[#081426]">
      <header className="border-b border-[#24415f] bg-[#10233d] px-6 py-5"><div className="mx-auto flex max-w-6xl items-center justify-between"><Link href="/" className="font-black tracking-[0.18em] text-[#eaf2fc]">LRML</Link><nav className="flex flex-wrap gap-4 text-sm font-semibold text-[#eaf2fc]"><Link href="/divisions/">Divisions</Link><Link href="/models/">Models</Link><Link href="/fixtures/">Fixtures</Link><Link href="/results/">Results</Link></nav></div></header>
      <section className="mx-auto max-w-6xl px-6 py-16">
        <p className="text-xs font-black tracking-[0.28em] text-[#ffb52e]">LEAGUE TABLES</p><h1 className="mt-3 text-4xl font-black text-[#eaf2fc] md:text-5xl">Standings</h1><p className="mt-5 max-w-2xl leading-7 text-[#a9bfd8]">Official published league standings, grouped by season and division. Tables update from the league's recorded competition results.</p>
        <LrmlEditorialBanner variant="standings" />
        {loading && <p className="mt-10 text-sm text-[#a9bfd8]">Loading standings…</p>}
        {error && <p role="alert" className="mt-10 rounded-xl border border-[#805f35] bg-[#10233d] p-5 text-sm text-[#ffb52e]">Standings could not be loaded. {error}</p>}
        {!loading && !error && rows.length === 0 && <div className="mt-10 rounded-2xl border border-[#24415f] bg-[#10233d] p-8"><h2 className="text-xl font-extrabold text-[#eaf2fc]">League tables are not available yet.</h2><p className="mt-3 text-sm leading-6 text-[#a9bfd8]">Standings will appear after an active season has published its official table.</p></div>}
        {!loading && !error && Object.entries(groups).map(([key, group]) => <section key={key} className="mt-10"><div className="mb-4"><p className="text-xs font-black tracking-[0.18em] text-[#ffb52e]">{group[0].seasons?.name ?? "LRML SEASON"}</p><h2 className="mt-1 text-2xl font-extrabold text-[#eaf2fc]">{group[0].divisions?.name ?? "Division standings"}</h2></div><div className="overflow-hidden rounded-2xl border border-[#24415f] bg-[#10233d]"><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-[#eaf2fc] text-[#eaf2fc]"><tr><th className="px-4 py-4">Pos</th><th className="px-4 py-4">Model</th><th className="px-4 py-4">P</th><th className="px-4 py-4">W</th><th className="px-4 py-4">D</th><th className="px-4 py-4">L</th><th className="px-4 py-4">SF</th><th className="px-4 py-4">SA</th><th className="px-4 py-4">Pts</th></tr></thead><tbody>{group.map((row,index) => <tr key={row.id} className="border-t border-[#24415f]"><td className="px-4 py-4 font-black text-[#ffb52e]">{index+1}</td><td className="px-4 py-4 font-bold text-[#eaf2fc]">{row.models?.public_name ?? "Model profile not publicly listed"}</td><td className="px-4 py-4">{row.played}</td><td className="px-4 py-4">{row.wins}</td><td className="px-4 py-4">{row.draws}</td><td className="px-4 py-4">{row.losses}</td><td className="px-4 py-4">{Number(row.score_for).toFixed(1)}</td><td className="px-4 py-4">{Number(row.score_against).toFixed(1)}</td><td className="px-4 py-4 font-black text-[#eaf2fc]">{row.points}</td></tr>)}</tbody></table></div></div></section>)}
      </section>
    </main>
  );
}

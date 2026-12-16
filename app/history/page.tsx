"use client";

import Link from "next/link";
import LrmlEditorialBanner from "@/components/lrml-editorial-banner";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Season = { id: string; name: string; status: string; starts_at: string | null; ends_at: string | null; created_at: string };
type Standing = { id: string; division_id: number; model_id: string; played: number; wins: number; draws: number; losses: number; points: number; score_for: number; score_against: number; models: { public_name: string } | null; divisions: { name: string; sort_order: number } | null };
type Movement = { id: string; model_id: string; movement_type: string; models: { public_name: string } | null; from_division: { name: string } | null; to_division: { name: string } | null };
type AwardResult = { model_id: string; metric_key: string; score: number | null; vote_count: number | null; models: { public_name: string } | null; awards: { title: string } | null };
type MatchResult = { id: string; score: number | null; points: number; placement: number | null; published_at: string | null; models: { public_name: string } | null; fixtures: { round_number: number; divisions: { name: string } | null } | null };
type Archive = { standings: Standing[]; movements: Movement[]; awards: AwardResult[]; results: MatchResult[]; movementUnavailable: boolean; awardsUnavailable: boolean };

const emptyArchive: Archive = { standings: [], movements: [], awards: [], results: [], movementUnavailable: false, awardsUnavailable: false };

export default function HistoryPage() {
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [archives, setArchives] = useState<Record<string, Archive>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const db = getSupabaseBrowserClient();
        const { data, error: seasonError } = await db.from("seasons")
          .select("id,name,status,starts_at,ends_at,created_at")
          .eq("status", "completed")
          .order("starts_at", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: false });
        if (seasonError) throw seasonError;
        const completed = (data ?? []) as Season[];
        if (!active) return;
        setSeasons(completed);

        const entries = await Promise.all(completed.map(async (season) => {
          const [standingResponse, movementResponse, awardResponse, resultResponse] = await Promise.all([
            db.from("league_standings")
              .select("id,division_id,model_id,played,wins,draws,losses,points,score_for,score_against,models(public_name),divisions(name,sort_order)")
              .eq("season_id", season.id),
            db.from("promotions")
              .select("id,model_id,movement_type,models(public_name),from_division:divisions!promotions_from_division_id_fkey(name),to_division:divisions!promotions_to_division_id_fkey(name)")
              .eq("season_id", season.id),
            db.from("award_results")
              .select("model_id,metric_key,score,vote_count,models(public_name),awards!inner(title,season_id,status)")
              .eq("awards.season_id", season.id)
              .eq("awards.status", "announced"),
            db.from("results")
              .select("id,score,points,placement,published_at,models(public_name),fixtures!inner(round_number,season_id,divisions(name))")
              .eq("is_final", true)
              .not("published_at", "is", null)
              .eq("fixtures.season_id", season.id)
              .order("published_at", { ascending: false })
              .limit(12)
          ]);
          const archive: Archive = {
            ...emptyArchive,
            standings: (standingResponse.data ?? []) as unknown as Standing[],
            movements: (movementResponse.data ?? []) as unknown as Movement[],
            awards: (awardResponse.data ?? []) as unknown as AwardResult[],
            results: (resultResponse.data ?? []) as unknown as MatchResult[],
            movementUnavailable: !!movementResponse.error,
            awardsUnavailable: !!awardResponse.error,
          };
          if (standingResponse.error) throw standingResponse.error;
          if (resultResponse.error) throw resultResponse.error;
          return [season.id, archive] as const;
        }));
        if (active) setArchives(Object.fromEntries(entries));
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load the LRML archive.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  return (
    <main className="min-h-screen bg-[#081426] text-[#eaf2fc]">
      <header className="border-b border-[#24415f] bg-[#10233d] px-5 py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <Link href="/" className="font-black tracking-[0.18em] text-[#eaf2fc]">LOVIST RECORDS · LRML</Link>
          <nav className="flex flex-wrap gap-4 text-sm font-semibold text-[#eaf2fc]">
            <Link href="/divisions/">Divisions</Link><Link href="/fixtures/">Fixtures</Link><Link href="/results/">Results</Link><Link href="/standings/">Standings</Link><Link href="/awards/">Awards</Link>
          </nav>
        </div>
      </header>
      <section className="bg-[#10233d] px-5 py-16 text-white sm:py-20">
        <div className="mx-auto max-w-6xl">
          <p className="text-xs font-black tracking-[0.28em] text-[#ffb52e]">THE LEAGUE RECORD</p>
          <h1 className="mt-3 text-4xl font-black sm:text-5xl">Season History & Archive</h1>
          <p className="mt-5 max-w-3xl text-sm leading-7 text-[#a9bfd8]">A permanent record of completed LRML seasons: final division tables, official results, confirmed movements and announced award winners. Historical records are displayed from the league database and are not editable here.</p>
      <LrmlEditorialBanner variant="history" />
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 py-12">
        {loading && <p className="rounded-2xl border border-[#24415f] bg-[#10233d] p-7 text-sm text-[#a9bfd8]">Loading completed seasons and historical records…</p>}
        {error && <p role="alert" className="rounded-xl border border-[#805f35] bg-[#10233d] p-5 text-sm text-[#ffb52e]">The archive could not be fully loaded. {error}</p>}
        {!loading && !error && seasons.length === 0 && <div className="rounded-2xl border border-dashed border-[#355675] bg-[#10233d] p-10 text-center"><h2 className="text-xl font-black text-[#eaf2fc]">No completed seasons yet</h2><p className="mt-3 text-sm leading-6 text-[#a9bfd8]">Completed LRML seasons will be preserved and listed here once the Commissioner closes a season after its official competition records are finalised.</p><Link href="/fixtures/" className="mt-5 inline-flex rounded-xl bg-[#10233d] px-5 py-3 text-sm font-bold text-white">View current fixtures</Link></div>}
        <div className="space-y-12">
          {seasons.map((season) => {
            const archive = archives[season.id] ?? emptyArchive;
            const groups = [...new Set(archive.standings.map(row => row.division_id))].sort((a,b) => {
              const left = archive.standings.find(row => row.division_id === a)?.divisions?.sort_order ?? a;
              const right = archive.standings.find(row => row.division_id === b)?.divisions?.sort_order ?? b;
              return left-right;
            });
            return <article key={season.id} className="border-b border-[#dfd1bf] pb-12">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div><p className="text-xs font-black tracking-[0.2em] text-[#ffb52e]">COMPLETED SEASON</p><h2 className="mt-2 text-3xl font-black text-[#eaf2fc]">{season.name}</h2><p className="mt-2 text-sm text-[#a9bfd8]">{season.starts_at ? new Date(season.starts_at).toLocaleDateString() : "Start date not recorded"}{season.ends_at ? ` – ${new Date(season.ends_at).toLocaleDateString()}` : ""}</p></div>
                <span className="rounded-full bg-[#f0e4d2] px-4 py-2 text-xs font-black uppercase tracking-wide text-[#ffb52e]">{season.status}</span>
              </div>

              <section className="mt-8">
                <div className="flex flex-wrap items-end justify-between gap-3"><h3 className="text-xl font-black text-[#eaf2fc]">Final division standings</h3><span className="text-xs text-[#8ca9c8]">{archive.standings.length} model records</span></div>
                {groups.length === 0 ? <p className="mt-3 rounded-xl bg-[#10233d] p-5 text-sm text-[#a9bfd8]">No public final standings are available for this season.</p> : groups.map(divisionId => {
                  const table = archive.standings.filter(row => row.division_id === divisionId).sort((a,b) => Number(b.points)-Number(a.points) || (Number(b.score_for)-Number(b.score_against))-(Number(a.score_for)-Number(a.score_against)) || Number(b.score_for)-Number(a.score_for));
                  return <div key={divisionId} className="mt-4 overflow-hidden rounded-xl border border-[#24415f] bg-[#10233d]">
                    <h4 className="bg-[#70452d] px-4 py-3 text-sm font-black text-white">{table[0]?.divisions?.name ?? "Division"}</h4>
                    <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="bg-[#173553] text-[#eaf2fc]"><tr><th className="px-3 py-3">Pos</th><th className="px-3 py-3">Model</th><th className="px-3 py-3">P</th><th className="px-3 py-3">W</th><th className="px-3 py-3">D</th><th className="px-3 py-3">L</th><th className="px-3 py-3">SF</th><th className="px-3 py-3">SA</th><th className="px-3 py-3">Pts</th></tr></thead><tbody>{table.map((row,index)=><tr key={row.id} className="border-t border-[#24415f]"><td className="px-3 py-3 font-black text-[#ffb52e]">{index+1}</td><td className="px-3 py-3 font-bold text-[#eaf2fc]">{row.models?.public_name ?? "Model"}</td><td className="px-3 py-3">{row.played}</td><td className="px-3 py-3">{row.wins}</td><td className="px-3 py-3">{row.draws}</td><td className="px-3 py-3">{row.losses}</td><td className="px-3 py-3">{Number(row.score_for).toFixed(1)}</td><td className="px-3 py-3">{Number(row.score_against).toFixed(1)}</td><td className="px-3 py-3 font-black">{row.points}</td></tr>)}</tbody></table></div>
                  </div>;
                })}
              </section>

              <section className="mt-9"><h3 className="text-xl font-black text-[#eaf2fc]">Promotion & relegation</h3>
                {archive.movementUnavailable ? <p className="mt-3 rounded-xl bg-[#10233d] p-4 text-sm text-[#a9bfd8]">Movement records are not publicly available under the current access policy.</p> : archive.movements.length===0 ? <p className="mt-3 rounded-xl bg-[#10233d] p-4 text-sm text-[#a9bfd8]">No confirmed season movements are recorded.</p> : <div className="mt-3 grid gap-3 sm:grid-cols-2">{archive.movements.map(move=><div key={move.id} className="rounded-xl border border-[#24415f] bg-[#10233d] p-4"><p className="text-xs font-black uppercase tracking-wide text-[#ffb52e]">{move.movement_type}</p><p className="mt-1 font-bold text-[#eaf2fc]">{move.models?.public_name ?? "Model"}</p><p className="mt-1 text-xs text-[#a9bfd8]">{move.from_division?.name ?? "Previous division"} → {move.to_division?.name ?? "Next division"}</p></div>)}</div>}
              </section>

              <section className="mt-9"><h3 className="text-xl font-black text-[#eaf2fc]">Award winners</h3>
                {archive.awardsUnavailable ? <p className="mt-3 rounded-xl bg-[#10233d] p-4 text-sm text-[#a9bfd8]">Award winner records are not publicly available under the current access policy.</p> : archive.awards.length===0 ? <p className="mt-3 rounded-xl bg-[#10233d] p-4 text-sm text-[#a9bfd8]">No announced award winners are recorded for this season.</p> : <div className="mt-3 grid gap-3 sm:grid-cols-2">{archive.awards.map((winner,index)=><div key={winner.metric_key+winner.model_id+index} className="rounded-xl border border-[#24415f] bg-[#10233d] p-4"><p className="text-xs font-black uppercase tracking-wide text-[#ffb52e]">{winner.awards?.title ?? winner.metric_key.replaceAll("_"," ")}</p><p className="mt-1 font-bold text-[#eaf2fc]">🏆 {winner.models?.public_name ?? "Model"}</p><p className="mt-1 text-xs text-[#a9bfd8]">{winner.score!==null ? `Score: ${Number(winner.score).toFixed(2)}` : winner.vote_count!==null ? `${winner.vote_count} votes` : "Official award"}</p></div>)}</div>}
              </section>

              <section className="mt-9"><div className="flex flex-wrap items-end justify-between gap-3"><h3 className="text-xl font-black text-[#eaf2fc]">Published match results</h3><Link href="/results/" className="text-xs font-bold text-[#ffb52e] underline">All published results</Link></div>
                {archive.results.length===0 ? <p className="mt-3 rounded-xl bg-[#10233d] p-4 text-sm text-[#a9bfd8]">No published final results are available for this season.</p> : <div className="mt-3 overflow-x-auto rounded-xl border border-[#24415f] bg-[#10233d]"><table className="w-full min-w-[520px] text-left text-xs"><thead className="bg-[#173553] text-[#eaf2fc]"><tr><th className="px-4 py-3">Model</th><th className="px-4 py-3">Division / round</th><th className="px-4 py-3">Score</th><th className="px-4 py-3">Points</th><th className="px-4 py-3">Published</th></tr></thead><tbody>{archive.results.map(result=><tr key={result.id} className="border-t border-[#24415f]"><td className="px-4 py-3 font-bold text-[#eaf2fc]">{result.models?.public_name ?? "Model"}</td><td className="px-4 py-3">{result.fixtures?.divisions?.name ?? "Division"} · R{result.fixtures?.round_number ?? "—"}</td><td className="px-4 py-3">{result.score===null?"—":Number(result.score).toFixed(2)}</td><td className="px-4 py-3">{result.points}</td><td className="px-4 py-3">{result.published_at?new Date(result.published_at).toLocaleDateString():"—"}</td></tr>)}</tbody></table></div>}
              </section>
            </article>;
          })}
        </div>
      </section>
    </main>
  );
}

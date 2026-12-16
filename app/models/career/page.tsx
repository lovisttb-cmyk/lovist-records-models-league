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
        const { data: model, error: modelError } = await db.from("models")
          .select("id,public_name").eq("id", id).eq("status", "approved").eq("is_public", true).maybeSingle();
        if (modelError) throw modelError;
        if (!model) throw new Error("This model record is not available for public viewing.");
        const { data, error: recordError } = await db.from("league_standings")
          .select("id,season_id,division_id,played,wins,draws,losses,points,score_for,score_against,seasons(name),divisions(name)")
          .eq("model_id", id);
        if (recordError) throw recordError;
        if (active) {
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
    return () => { active = false; };
  }, []);

  const totals = useMemo(() => rows.reduce((a, r) => ({
    played: a.played + Number(r.played), wins: a.wins + Number(r.wins),
    draws: a.draws + Number(r.draws), losses: a.losses + Number(r.losses),
    points: a.points + Number(r.points), scored: a.scored + Number(r.score_for),
    conceded: a.conceded + Number(r.score_against),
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

  return (
    <main className="min-h-screen bg-[#081426] text-[#eaf2fc]">
      <header className="border-b border-[#24415f] bg-[#10233d] px-5 py-5">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <Link href="/" className="font-black tracking-[0.18em] text-[#eaf2fc]">LOVIST RECORDS · LRML</Link>
          <Link href="/models/" className="text-sm font-semibold text-[#ffb52e]">All models</Link>
        </div>
      </header>
      <section className="mx-auto max-w-5xl px-5 py-12">
        <p className="text-xs font-black tracking-[0.25em] text-[#ffb52e]">OFFICIAL MODEL RECORD</p>
        <h1 className="mt-3 text-4xl font-black text-[#eaf2fc]">Career Statistics</h1>
        {loading && <p className="mt-8 text-sm text-[#a9bfd8]">Loading official career record…</p>}
        {error && <p role="alert" className="mt-8 rounded-xl border border-[#805f35] bg-[#10233d] p-5 text-sm text-[#ffb52e]">{error}</p>}
        {!loading && !error && <>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-black text-[#eaf2fc]">{modelName}</h2>
            <Link href={`/models/profile?id=${encodeURIComponent(new URLSearchParams(window.location.search).get("id") ?? "")}`} className="text-sm font-bold text-[#ffb52e]">View model profile</Link>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Appearances", totals.played], ["Wins", totals.wins], ["Points", totals.points], ["Win rate", totals.played ? `${Math.round(totals.wins / totals.played * 100)}%` : "—"],
              ["Draws", totals.draws], ["Losses", totals.losses], ["Scores for", totals.scored.toFixed(1)], ["Scores against", totals.conceded.toFixed(1)],
            ].map(([label, value]) => <div key={label} className="rounded-2xl border border-[#24415f] bg-[#10233d] p-5"><p className="text-xs font-bold uppercase tracking-wide text-[#8ca9c8]">{label}</p><p className="mt-2 text-2xl font-black text-[#eaf2fc]">{value}</p></div>)}
          </div>
          <section className="mt-12">
            <h3 className="text-2xl font-black text-[#eaf2fc]">Season-by-season record</h3>
            {!rows.length ? <p className="mt-4 rounded-xl border border-dashed border-[#355675] bg-[#10233d] p-7 text-sm text-[#a9bfd8]">No official league standings have been recorded for this model yet. Career statistics will appear after the model participates in a season with published standings.</p> :
              <div className="mt-5 space-y-6">{seasons.map(season => <article key={season.id} className="overflow-hidden rounded-2xl border border-[#24415f] bg-[#10233d]">
                <div className="bg-[#10233d] px-5 py-4 text-white"><h4 className="font-black">{season.records[0].seasons?.name ?? "LRML Season"}</h4></div>
                <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-[#173553] text-[#eaf2fc]"><tr>{["Division","P","W","D","L","SF","SA","Pts"].map(h => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead><tbody>{season.records.map(r => <tr key={r.id} className="border-t border-[#24415f]"><td className="px-4 py-3 font-bold">{r.divisions?.name ?? "Division"}</td><td className="px-4 py-3">{r.played}</td><td className="px-4 py-3">{r.wins}</td><td className="px-4 py-3">{r.draws}</td><td className="px-4 py-3">{r.losses}</td><td className="px-4 py-3">{Number(r.score_for).toFixed(1)}</td><td className="px-4 py-3">{Number(r.score_against).toFixed(1)}</td><td className="px-4 py-3 font-black text-[#eaf2fc]">{r.points}</td></tr>)}</tbody></table></div>
              </article>)}</div>}
          </section>
          <p className="mt-8 text-xs leading-6 text-[#8ca9c8]">Statistics are calculated from official LRML league standings. Only approved public model records are displayed. Historical totals may change if an authorised correction is made to official competition records.</p>
        </>}
      </section>
    </main>
  );
}

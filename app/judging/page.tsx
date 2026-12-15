"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Criterion = { criterion_key: string; criterion_name: string; weight: number; display_order: number };

export default function JudgingStandardsPage() {
  const [criteria, setCriteria] = useState<Criterion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error: queryError } = await getSupabaseBrowserClient()
          .from("lrml_judging_criteria")
          .select("criterion_key,criterion_name,weight,display_order")
          .order("display_order");
        if (queryError) throw queryError;
        if (active) setCriteria((data ?? []) as Criterion[]);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load the official judging standard.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);
  const total = criteria.reduce((sum, criterion) => sum + Number(criterion.weight), 0);
  return (
    <main className="min-h-screen bg-[#fffaf2] px-4 py-12 text-[#211a17] sm:px-6">
      <div className="mx-auto max-w-4xl">
        <Link href="/" className="text-xs font-black tracking-[0.22em] text-[#a56d20]">LOVIST RECORDS · LRML</Link>
        <p className="mt-10 text-xs font-bold tracking-[0.2em] text-[#d87925]">TRANSPARENT COMPETITION STANDARD</p>
        <h1 className="mt-2 text-4xl font-black text-[#4b2b20]">Official judging framework</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-[#78675c]">Every judge scores each criterion from 0 to 100. The six criteria are weighted to calculate a model’s overall judging performance for the season.</p>
        {loading && <p className="mt-8 rounded-xl border border-[#eadfcf] bg-white p-6 text-sm text-[#78675c]">Loading official criteria…</p>}
        {error && <p role="alert" className="mt-8 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{error}</p>}
        {!loading && !error && <section className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-6 sm:p-8">
          <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-black text-[#4b2b20]">Scoring criteria</h2><span className="rounded-full bg-[#f5ead7] px-4 py-2 text-sm font-black text-[#70452d]">{total}% total</span></div>
          <div className="mt-6 space-y-4">{criteria.map((criterion) => <div key={criterion.criterion_key}>
            <div className="flex items-center justify-between gap-4"><span className="text-sm font-bold text-[#4b2b20]">{criterion.criterion_name}</span><span className="text-lg font-black tabular-nums text-[#a56d20]">{Number(criterion.weight)}%</span></div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#f0e6da]"><div className="h-full rounded-full bg-[#d87925]" style={{ width: Number(criterion.weight) + "%" }} /></div>
          </div>)}</div>
        </section>}
        <section className="mt-6 rounded-2xl bg-[#4b2b20] p-6 text-white sm:p-8">
          <h2 className="text-xl font-black text-[#f0c75d]">How the weighted score works</h2>
          <p className="mt-3 text-sm leading-7 text-[#f2e8df]">For each criterion, LRML calculates the average of the submitted assessments. Each average is multiplied by its approved weight, and the six weighted values are added to produce a score out of 100.</p>
          <p className="mt-3 text-sm leading-7 text-[#f2e8df]">A season score remains provisional until all fixtures involving the model are completed and every judge assigned to those fixtures has submitted an assessment.</p>
        </section>
        <p className="mt-6 text-xs leading-6 text-[#78675c]">Judging scores are separate from match results, points, wins, losses and division standings. Official award decisions remain subject to LRML competition regulations and Commissioner approval.</p>
      </div>
    </main>
  );
}

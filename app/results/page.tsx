"use client";

import Link from "next/link";
import LrmlEditorialBanner from "@/components/lrml-editorial-banner";
import { useEffect, useState } from "react";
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
};

export default function ResultsPage() {
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error: queryError } = await getSupabaseBrowserClient()
          .from("results")
          .select("id,fixture_id,model_id,score,points,placement,published_at,models(public_name)")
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

  return (
    <main className="min-h-screen bg-[#081426]">
      <header className="border-b border-[#24415f] bg-[#10233d] px-6 py-5"><div className="mx-auto flex max-w-6xl items-center justify-between"><Link href="/" className="font-black tracking-[0.18em] text-[#eaf2fc]">LRML</Link><nav className="flex flex-wrap gap-4 text-sm font-semibold text-[#eaf2fc]"><Link href="/divisions/">Divisions</Link><Link href="/models/">Models</Link><Link href="/fixtures/">Fixtures</Link><Link href="/standings/">Standings</Link></nav></div></header>
      <section className="mx-auto max-w-6xl px-6 py-16">
        <p className="text-xs font-black tracking-[0.28em] text-[#ffb52e]">OFFICIAL COMPETITION RECORD</p><h1 className="mt-3 text-4xl font-black text-[#eaf2fc] md:text-5xl">Results</h1><p className="mt-5 max-w-2xl leading-7 text-[#a9bfd8]">Published final scores and the league points awarded for each fixture. Wins earn 3 points, draws 1 point each, and losses 0 points.</p>
        <LrmlEditorialBanner variant="results" />
        {loading && <p className="mt-10 text-sm text-[#a9bfd8]">Loading published results…</p>}
        {error && <p role="alert" className="mt-10 rounded-xl border border-[#805f35] bg-[#10233d] p-5 text-sm text-[#ffb52e]">Results could not be loaded. {error}</p>}
        {!loading && !error && results.length === 0 && <div className="mt-10 rounded-2xl border border-[#24415f] bg-[#10233d] p-8"><h2 className="text-xl font-extrabold text-[#eaf2fc]">No final results published yet.</h2><p className="mt-3 text-sm leading-6 text-[#a9bfd8]">Official results will appear after the Commissioner confirms the final scores.</p></div>}
        {!loading && !error && results.length > 0 && <div className="mt-10 overflow-hidden rounded-2xl border border-[#24415f] bg-[#10233d]"><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-[#eaf2fc] text-[#eaf2fc]"><tr><th className="px-5 py-4">Model</th><th className="px-5 py-4">Official score</th><th className="px-5 py-4">League points</th><th className="px-5 py-4">Placement</th><th className="px-5 py-4">Published</th></tr></thead><tbody>{results.map((result) => <tr key={result.id} className="border-t border-[#24415f]"><td className="px-5 py-4 font-bold text-[#eaf2fc]">{result.models?.public_name ?? "Model profile not publicly listed"}</td><td className="px-5 py-4 font-semibold text-[#55bfff]">{result.score === null ? "—" : Number(result.score).toLocaleString()}</td><td className="px-5 py-4 text-[#a9bfd8]">{Number(result.points).toLocaleString()}</td><td className="px-5 py-4 text-[#a9bfd8]">{result.placement ? `#${result.placement}` : "Draw"}</td><td className="px-5 py-4 text-[#a9bfd8]">{result.published_at ? new Date(result.published_at).toLocaleDateString() : "—"}</td></tr>)}</tbody></table></div></div>}
      </section>
    </main>
  );
}

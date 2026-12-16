"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Vote = {
  id: string;
  award_id: string;
  nominee_model_id: string;
  created_at: string;
};
type Award = { id: string; title: string; status: "draft" | "open" | "closed" | "announced" };
type Model = { id: string; public_name: string };

export default function VotingHistoryPage() {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [votes, setVotes] = useState<Vote[]>([]);
  const [awards, setAwards] = useState<Record<string, Award>>({});
  const [models, setModels] = useState<Record<string, Model>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const db = getSupabaseBrowserClient();
        const { data: auth, error: authError } = await db.auth.getUser();
        if (authError) throw authError;
        if (!auth.user) {
          if (active) setSignedIn(false);
          return;
        }
        if (active) setSignedIn(true);

        const { data: voteRows, error: voteError } = await db
          .from("award_votes")
          .select("id,award_id,nominee_model_id,created_at")
          .eq("voter_id", auth.user.id)
          .order("created_at", { ascending: false });
        if (voteError) throw voteError;
        const rows = (voteRows ?? []) as Vote[];
        if (!active) return;
        setVotes(rows);

        const awardIds = [...new Set(rows.map((vote) => vote.award_id))];
        const modelIds = [...new Set(rows.map((vote) => vote.nominee_model_id))];
        const [awardResult, modelResult] = await Promise.all([
          awardIds.length
            ? db.from("awards").select("id,title,status").in("id", awardIds)
            : Promise.resolve({ data: [], error: null }),
          modelIds.length
            ? db.from("models").select("id,public_name").in("id", modelIds)
            : Promise.resolve({ data: [], error: null }),
        ]);
        if (awardResult.error) throw awardResult.error;
        if (modelResult.error) throw modelResult.error;
        if (active) {
          setAwards(Object.fromEntries((awardResult.data ?? []).map((award) => [award.id, award as Award])));
          setModels(Object.fromEntries((modelResult.data ?? []).map((model) => [model.id, model as Model])));
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "Unable to load your voting history.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  return (
    <main className="min-h-screen bg-[#081426] px-4 py-10 text-[#eaf2fc] sm:px-6">
      <div className="mx-auto max-w-4xl">
        <Link href="/account/" className="text-xs font-black tracking-[0.18em] text-[#55bfff]">← YOUR LRML ACCOUNT</Link>
        <p className="mt-9 text-xs font-black tracking-[0.22em] text-[#ffb52e]">MEMBER VOTING RECORD</p>
        <h1 className="mt-2 text-3xl font-black sm:text-4xl">My People’s Choice votes</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-[#a9bfd8]">A private record of the People’s Choice ballots submitted from your LRML account. Each award permits one vote per member, and submitted votes cannot be changed.</p>

        {loading && <p className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6 text-sm text-[#a9bfd8]">Loading your voting history…</p>}
        {!loading && !signedIn && <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-7">
          <h2 className="text-xl font-extrabold">Sign in to continue</h2>
          <p className="mt-2 text-sm text-[#a9bfd8]">Your voting history is available only to the account that cast the votes.</p>
          <Link href="/register/" className="mt-5 inline-flex rounded-xl bg-[#00d9ff] px-5 py-3 text-sm font-bold text-[#081426]">Sign in to LRML</Link>
        </section>}
        {error && <p role="alert" className="mt-8 rounded-xl border border-[#805f35] bg-[#10233d] p-5 text-sm text-[#ffb52e]">{error}</p>}
        {!loading && signedIn && !error && <section className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-xs font-bold tracking-[0.18em] text-[#55bfff]">YOUR RECORD</p><h2 className="mt-1 text-2xl font-black">{votes.length} {votes.length === 1 ? "vote" : "votes"} submitted</h2></div>
            <Link href="/awards/" className="rounded-xl border border-[#315579] px-4 py-2 text-sm font-bold text-[#eaf2fc] hover:bg-[#173553]">View awards</Link>
          </div>
          {votes.length === 0 ? <div className="mt-5 rounded-2xl border border-dashed border-[#315579] bg-[#10233d] p-9 text-center">
            <h3 className="text-lg font-extrabold">No votes recorded yet</h3>
            <p className="mt-2 text-sm text-[#a9bfd8]">When you vote in an open People’s Choice Award, your receipt will appear here.</p>
            <Link href="/awards/" className="mt-5 inline-flex rounded-xl bg-[#00d9ff] px-5 py-3 text-sm font-bold text-[#081426]">Explore awards</Link>
          </div> : <div className="mt-5 space-y-3">{votes.map((vote) => {
            const award = awards[vote.award_id];
            const model = models[vote.nominee_model_id];
            return <article key={vote.id} className="rounded-2xl border border-[#24415f] bg-[#10233d] p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="text-xs font-bold tracking-wide text-[#55bfff]">PEOPLE’S CHOICE</p><h3 className="mt-2 text-lg font-extrabold">{award?.title ?? "LRML award"}</h3></div>
                <span className="rounded-full bg-[#173553] px-3 py-1 text-xs font-bold capitalize text-[#ffb52e]">{award?.status ?? "recorded"}</span>
              </div>
              <div className="mt-4 rounded-xl bg-[#081426] p-4"><p className="text-xs text-[#a9bfd8]">YOUR SELECTED MODEL</p><p className="mt-1 text-lg font-black">{model?.public_name ?? "Model"}</p></div>
              <p className="mt-4 text-xs text-[#a9bfd8]">Vote submitted {new Date(vote.created_at).toLocaleString()}</p>
            </article>;
          })}</div>}
        </section>}
      </div>
    </main>
  );
}

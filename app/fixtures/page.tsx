"use client";

import Link from "next/link";
import LrmlEditorialBanner from "@/components/lrml-editorial-banner";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Fixture = {
  id: string;
  round_number: number;
  scheduled_at: string | null;
  venue: string | null;
  status: string;
  divisions: { name: string } | null;
  seasons: { name: string; status: string } | null;
  fixture_participants: { model_id: string; participant_slot: number }[];
};

export default function FixturesPage() {
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error: queryError } = await getSupabaseBrowserClient()
          .from("fixtures")
          .select("id,round_number,scheduled_at,venue,status,divisions(name),seasons(name,status),fixture_participants(model_id,participant_slot)")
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
        <p className="mt-5 max-w-2xl leading-7 text-[#a9bfd8]">View scheduled LRML competition fixtures, rounds, divisions and venues. Only fixtures made visible by the league database policies can appear here.</p>
        <LrmlEditorialBanner variant="fixtures" />
        {loading && <p className="mt-10 text-sm text-[#a9bfd8]">Loading fixtures…</p>}
        {error && <p role="alert" className="mt-10 rounded-xl border border-[#805f35] bg-[#10233d] p-5 text-sm text-[#ffb52e]">Fixtures could not be loaded. {error}</p>}
        {!loading && !error && fixtures.length === 0 && <div className="mt-10 rounded-2xl border border-[#24415f] bg-[#10233d] p-8"><h2 className="text-xl font-extrabold text-[#eaf2fc]">Fixtures have not been published yet.</h2><p className="mt-3 text-sm leading-6 text-[#a9bfd8]">The league schedule will appear here after a season and its fixtures have been created and published.</p></div>}
        {!loading && !error && fixtures.length > 0 && <div className="mt-10 space-y-4">{fixtures.map((fixture) => <article key={fixture.id} className="rounded-2xl border border-[#24415f] bg-[#10233d] p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-black tracking-[0.18em] text-[#ffb52e]">{fixture.divisions?.name ?? "LRML DIVISION"} · ROUND {fixture.round_number}</p><h2 className="mt-2 text-xl font-extrabold text-[#eaf2fc]">{fixture.seasons?.name ?? "League season"}</h2><p className="mt-2 text-sm text-[#a9bfd8]">{fixture.scheduled_at ? new Date(fixture.scheduled_at).toLocaleString() : "Date to be announced"}{fixture.venue ? ` · ${fixture.venue}` : ""}</p></div><span className="rounded-full bg-[#173553] px-4 py-2 text-xs font-bold capitalize text-[#ffb52e]">{fixture.status.replaceAll("_", " ")}</span></div><p className="mt-5 text-xs text-[#8ca9c8]">{fixture.fixture_participants?.length ?? 0} registered participant record(s)</p></article>)}</div>}
      </section>
    </main>
  );
}

"use client";

import Link from "next/link";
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
    <main className="min-h-screen bg-[#fffaf2]">
      <header className="border-b border-[#eadfcf] bg-white px-6 py-5">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link href="/" className="font-black tracking-[0.18em] text-[#4b2b20]">LRML</Link>
          <nav className="flex flex-wrap gap-4 text-sm font-semibold text-[#4b2b20]">
            <Link href="/divisions/">Divisions</Link><Link href="/models/">Models</Link><Link href="/results/">Results</Link><Link href="/standings/">Standings</Link>
          </nav>
        </div>
      </header>
      <section className="mx-auto max-w-6xl px-6 py-16">
        <p className="text-xs font-black tracking-[0.28em] text-[#d18a28]">COMPETITION CALENDAR</p>
        <h1 className="mt-3 text-4xl font-black text-[#4b2b20] md:text-5xl">Fixtures</h1>
        <p className="mt-5 max-w-2xl leading-7 text-[#78675c]">View scheduled LRML competition fixtures, rounds, divisions and venues. Only fixtures made visible by the league database policies can appear here.</p>
        {loading && <p className="mt-10 text-sm text-[#78675c]">Loading fixtures…</p>}
        {error && <p role="alert" className="mt-10 rounded-xl border border-[#e8c8b9] bg-white p-5 text-sm text-[#8b3e25]">Fixtures could not be loaded. {error}</p>}
        {!loading && !error && fixtures.length === 0 && <div className="mt-10 rounded-2xl border border-[#eadfcf] bg-white p-8"><h2 className="text-xl font-extrabold text-[#4b2b20]">Fixtures have not been published yet.</h2><p className="mt-3 text-sm leading-6 text-[#78675c]">The league schedule will appear here after a season and its fixtures have been created and published.</p></div>}
        {!loading && !error && fixtures.length > 0 && <div className="mt-10 space-y-4">{fixtures.map((fixture) => <article key={fixture.id} className="rounded-2xl border border-[#eadfcf] bg-white p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-black tracking-[0.18em] text-[#d18a28]">{fixture.divisions?.name ?? "LRML DIVISION"} · ROUND {fixture.round_number}</p><h2 className="mt-2 text-xl font-extrabold text-[#4b2b20]">{fixture.seasons?.name ?? "League season"}</h2><p className="mt-2 text-sm text-[#78675c]">{fixture.scheduled_at ? new Date(fixture.scheduled_at).toLocaleString() : "Date to be announced"}{fixture.venue ? ` · ${fixture.venue}` : ""}</p></div><span className="rounded-full bg-[#f5ead7] px-4 py-2 text-xs font-bold capitalize text-[#70452d]">{fixture.status.replaceAll("_", " ")}</span></div><p className="mt-5 text-xs text-[#9a887b]">{fixture.fixture_participants?.length ?? 0} registered participant record(s)</p></article>)}</div>}
      </section>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Division = {
  id: number;
  name: string;
  sort_order: number;
  models_target: number;
};

export default function DivisionsPage() {
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadDivisions() {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data, error: queryError } = await supabase
          .from("divisions")
          .select("id,name,sort_order,models_target")
          .order("sort_order", { ascending: true });

        if (queryError) throw queryError;
        if (active) setDivisions((data ?? []) as Division[]);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load divisions.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDivisions();
    return () => { active = false; };
  }, []);

  return (
    <main className="min-h-screen bg-[#fffaf2]">
      <header className="border-b border-[#eadfcf] bg-white px-6 py-5">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link href="/" className="font-black tracking-[0.18em] text-[#4b2b20]">LRML</Link>
          <nav className="flex gap-5 text-sm font-semibold text-[#4b2b20]">
            <Link href="/models/" className="hover:text-[#e87524]">Models</Link>
            <Link href="/register/" className="hover:text-[#e87524]">Register / Sign in</Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-16">
        <p className="text-xs font-black tracking-[0.28em] text-[#d18a28]">THE LRML COMPETITION</p>
        <h1 className="mt-3 text-4xl font-black text-[#4b2b20] md:text-5xl">Six divisions. One league.</h1>
        <p className="mt-5 max-w-2xl leading-7 text-[#78675c]">
          Explore the six levels of the Lovist Records Model&apos;s League. Each division is planned for ten model places. Official memberships and standings will appear as seasons are established.
        </p>

        {loading && <p className="mt-10 text-sm text-[#78675c]">Loading divisions…</p>}
        {error && <p role="alert" className="mt-10 rounded-xl border border-[#e8c8b9] bg-white p-5 text-sm text-[#8b3e25]">Divisions could not be loaded. {error}</p>}

        {!loading && !error && (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {divisions.map((division) => (
              <article key={division.id} className="rounded-2xl border border-[#eadfcf] bg-white p-7 shadow-sm">
                <p className="text-xs font-black tracking-[0.2em] text-[#d18a28]">DIVISION {String(division.sort_order).padStart(2, "0")}</p>
                <h2 className="mt-4 text-xl font-extrabold text-[#4b2b20]">{division.name}</h2>
                <p className="mt-3 text-sm text-[#78675c]">{division.models_target} planned model places</p>
                <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-[#f3eadc]">
                  <div className="h-full w-0 rounded-full bg-[#e87524]" />
                </div>
                <p className="mt-3 text-xs text-[#9a887b]">Membership allocation has not yet opened.</p>
              </article>
            ))}
          </div>
        )}

        {!loading && !error && divisions.length === 0 && (
          <p className="mt-10 rounded-xl border border-[#eadfcf] bg-white p-6 text-[#78675c]">The league divisions have not been published yet.</p>
        )}
      </section>
    </main>
  );
}

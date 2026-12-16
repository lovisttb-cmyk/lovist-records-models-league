"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type PublicModel = {
  id: string;
  public_name: string;
  biography: string | null;
  country: string | null;
  gender_category: string | null;
};

export default function ModelsPage() {
  const [models, setModels] = useState<PublicModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadModels() {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data, error: queryError } = await supabase
          .from("models")
          .select("id,public_name,biography,country,gender_category")
          .eq("status", "approved")
          .eq("is_public", true)
          .order("public_name", { ascending: true });

        if (queryError) throw queryError;
        if (active) setModels((data ?? []) as PublicModel[]);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load public models.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadModels();
    return () => { active = false; };
  }, []);

  return (
    <main className="min-h-screen bg-[#081426]">
      <header className="border-b border-[#24415f] bg-[#10233d] px-6 py-5">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link href="/" className="font-black tracking-[0.18em] text-[#eaf2fc]">LRML</Link>
          <nav className="flex gap-5 text-sm font-semibold text-[#eaf2fc]">
            <Link href="/divisions/" className="hover:text-[#00d9ff]">Divisions</Link>
            <Link href="/register/" className="hover:text-[#00d9ff]">Register / Sign in</Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-16">
        <p className="text-xs font-black tracking-[0.28em] text-[#ffb52e]">MEET THE LEAGUE</p>
        <h1 className="mt-3 text-4xl font-black text-[#eaf2fc] md:text-5xl">LRML models</h1>
        <p className="mt-5 max-w-2xl leading-7 text-[#a9bfd8]">
          Discover models who have been approved for public listing. Only profiles explicitly approved and published by the league appear here.
        </p>

        <div className="mt-9 overflow-hidden rounded-2xl border border-[#24415f]"><img src="/lrml-fashion-editorial.svg" alt="LRML fashion editorial campaign illustration; not a registered contestant portrait" className="max-h-[340px] w-full object-cover object-center" /></div>

        {loading && <p className="mt-10 text-sm text-[#a9bfd8]">Loading public model profiles…</p>}
        {error && <p role="alert" className="mt-10 rounded-xl border border-[#805f35] bg-[#10233d] p-5 text-sm text-[#ffb52e]">Public model profiles could not be loaded. {error}</p>}

        {!loading && !error && models.length === 0 && (
          <div className="mt-10 rounded-2xl border border-[#24415f] bg-[#10233d] p-8">
            <h2 className="text-xl font-extrabold text-[#eaf2fc]">Public model profiles are coming soon.</h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#a9bfd8]">No model profile has been approved and published for public viewing yet. Registration applications are reviewed by the LRML Commissioner.</p>
            <Link href="/register/" className="mt-6 inline-flex rounded-full bg-[#00d9ff] px-5 py-3 text-sm font-bold text-white hover:bg-[#55bfff]">Apply to join LRML</Link>
          </div>
        )}

        {!loading && !error && models.length > 0 && (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {models.map((model) => (
              <article key={model.id} className="rounded-2xl border border-[#24415f] bg-[#10233d] p-7 shadow-sm">
                <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[#eaf2fc] text-xl font-black text-[#ffb52e]">
                  {model.public_name.trim().charAt(0).toUpperCase()}
                </div>
                <h2 className="mt-5 text-xl font-extrabold text-[#eaf2fc]"><Link href={`/models/profile/?id=${encodeURIComponent(model.id)}`} className="hover:text-[#00d9ff]">{model.public_name}</Link></h2><Link href={`/models/profile/?id=${encodeURIComponent(model.id)}`} className="mt-4 inline-flex text-xs font-bold text-[#00d9ff] underline">View profile & portfolio</Link>
                {(model.country || model.gender_category) && (
                  <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-[#8ca9c8]">
                    {[model.country, model.gender_category?.replaceAll("_", " ")].filter(Boolean).join(" · ")}
                  </p>
                )}
                {model.biography && <p className="mt-4 text-sm leading-6 text-[#a9bfd8]">{model.biography}</p>}
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

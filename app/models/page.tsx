"use client";

import Link from "next/link";
import LrmlEditorialBanner from "@/components/lrml-editorial-banner";
import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type PublicModel = {
  id: string;
  public_name: string;
  biography: string | null;
  country: string | null;
  gender_category: string | null;
};

type PublicPortfolioImage = {
  id: string;
  model_id: string;
  media_url: string | null;
  storage_path: string | null;
  caption: string | null;
};

export default function ModelsPage() {
  const [models, setModels] = useState<PublicModel[]>([]);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [countryFilter, setCountryFilter] = useState("all");
  const [genderFilter, setGenderFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("name-asc");

  const countries = useMemo(() => [...new Set(models.map((model) => model.country).filter((country): country is string => Boolean(country)))].sort((a, b) => a.localeCompare(b)), [models]);
  const filteredModels = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    const filtered = models.filter((model) => {
      const matchesSearch = !term || [model.public_name, model.country ?? "", model.biography ?? ""].some((value) => value.toLocaleLowerCase().includes(term));
      const matchesCountry = countryFilter === "all" || model.country === countryFilter;
      const matchesGender = genderFilter === "all" || model.gender_category === genderFilter;
      return matchesSearch && matchesCountry && matchesGender;
    });

    return filtered.sort((a, b) => {
      if (sortOrder === "name-desc") return b.public_name.localeCompare(a.public_name);
      if (sortOrder === "country-asc") {
        const countryComparison = (a.country ?? "").localeCompare(b.country ?? "");
        return countryComparison || a.public_name.localeCompare(b.public_name);
      }
      return a.public_name.localeCompare(b.public_name);
    });
  }, [models, search, countryFilter, genderFilter, sortOrder]);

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
        const publicModels = (data ?? []) as PublicModel[];
        const modelIds = publicModels.map((model) => model.id);

        if (modelIds.length) {
          const { data: portfolio, error: portfolioError } = await supabase
            .from("model_portfolios")
            .select("id,model_id,media_url,storage_path,caption")
            .in("model_id", modelIds)
            .eq("is_public", true)
            .eq("media_type", "image")
            .order("display_order", { ascending: true });

          if (portfolioError) throw portfolioError;

          const firstPhoto = new Map<string, PublicPortfolioImage>();
          for (const item of (portfolio ?? []) as PublicPortfolioImage[]) {
            if (!firstPhoto.has(item.model_id)) firstPhoto.set(item.model_id, item);
          }

          const photoEntries = await Promise.all(
            [...firstPhoto.entries()].map(async ([modelId, item]) => {
              if (item.storage_path) {
                const { data: signed, error: signedError } = await supabase.storage
                  .from("lrml-model-portfolios")
                  .createSignedUrl(item.storage_path, 3600);
                if (signedError) throw signedError;
                return [modelId, signed.signedUrl] as const;
              }
              if (item.media_url?.startsWith("https://")) {
                return [modelId, item.media_url] as const;
              }
              return null;
            }),
          );

          if (active) setPhotos(Object.fromEntries(photoEntries.filter((entry): entry is readonly [string, string] => entry !== null)));
        } else if (active) {
          setPhotos({});
        }

        if (active) setModels(publicModels);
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
          Discover models who have been approved for public listing. Profile photography appears only when a model has chosen to publish it and the league has approved the public profile.
        </p>

        <LrmlEditorialBanner variant="models" />

        {!loading && !error && models.length > 0 && (
          <section aria-label="Filter public model profiles" className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-5">
            <div className="grid gap-4 md:grid-cols-[minmax(0,1.5fr)_1fr_1fr_1fr]">
              <label className="text-xs font-bold tracking-wide text-[#a9bfd8]">
                SEARCH MODELS
                <input value={search} onChange={(event) => setSearch(event.target.value)} type="search" placeholder="Search name, country or biography" className="mt-2 w-full rounded-xl border border-[#355575] bg-[#081426] px-4 py-3 text-sm text-white outline-none placeholder:text-[#7892ad] focus:border-[#00d9ff]" />
              </label>
              <label className="text-xs font-bold tracking-wide text-[#a9bfd8]">
                COUNTRY
                <select value={countryFilter} onChange={(event) => setCountryFilter(event.target.value)} className="mt-2 w-full rounded-xl border border-[#355575] bg-[#081426] px-4 py-3 text-sm text-white outline-none focus:border-[#00d9ff]">
                  <option value="all">All countries</option>
                  {countries.map((country) => <option key={country} value={country}>{country}</option>)}
                </select>
              </label>
              <label className="text-xs font-bold tracking-wide text-[#a9bfd8]">
                CATEGORY
                <select value={genderFilter} onChange={(event) => setGenderFilter(event.target.value)} className="mt-2 w-full rounded-xl border border-[#355575] bg-[#081426] px-4 py-3 text-sm text-white outline-none focus:border-[#00d9ff]">
                  <option value="all">All categories</option>
                  {[...new Set(models.map((model) => model.gender_category).filter((value): value is string => Boolean(value)))].sort().map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
                </select>
              </label>
              <label className="text-xs font-bold tracking-wide text-[#a9bfd8]">
                SORT BY
                <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} className="mt-2 w-full rounded-xl border border-[#355575] bg-[#081426] px-4 py-3 text-sm text-white outline-none focus:border-[#00d9ff]">
                  <option value="name-asc">Name (A–Z)</option>
                  <option value="name-desc">Name (Z–A)</option>
                  <option value="country-asc">Country, then name</option>
                </select>
              </label>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#8ca9c8]" aria-live="polite">
              <span>Showing {filteredModels.length} of {models.length} approved public profiles</span>
              {(search || countryFilter !== "all" || genderFilter !== "all" || sortOrder !== "name-asc") && <button type="button" onClick={() => { setSearch(""); setCountryFilter("all"); setGenderFilter("all"); setSortOrder("name-asc"); }} className="font-bold text-[#00d9ff] underline underline-offset-4">Clear filters</button>}
            </div>
          </section>
        )}

        {loading && <p className="mt-10 text-sm text-[#a9bfd8]">Loading public model profiles…</p>}
        {error && <p role="alert" className="mt-10 rounded-xl border border-[#805f35] bg-[#10233d] p-5 text-sm text-[#ffb52e]">Public model profiles could not be loaded. {error}</p>}

        {!loading && !error && models.length === 0 && (
          <div className="mt-10 rounded-2xl border border-[#24415f] bg-[#10233d] p-8">
            <h2 className="text-xl font-extrabold text-[#eaf2fc]">Public model profiles are coming soon.</h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#a9bfd8]">No model profile has been approved and published for public viewing yet. Registration applications are reviewed by the LRML Commissioner.</p>
            <Link href="/register/" className="mt-6 inline-flex rounded-full bg-[#00d9ff] px-5 py-3 text-sm font-bold text-[#081426] hover:bg-[#55bfff]">Apply to join LRML</Link>
          </div>
        )}

        {!loading && !error && models.length > 0 && filteredModels.length === 0 && (
          <p className="mt-8 rounded-2xl border border-dashed border-[#355675] bg-[#10233d] p-8 text-sm text-[#a9bfd8]">No public models match these filters. Try a different search or clear the filters.</p>
        )}

        {!loading && !error && models.length > 0 && (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredModels.map((model) => (
              <article key={model.id} className="group overflow-hidden rounded-2xl border border-[#24415f] bg-[#10233d] shadow-lg shadow-black/20 transition hover:-translate-y-1 hover:border-[#00d9ff]/60">
                <Link href={`/models/profile/?id=${encodeURIComponent(model.id)}`} className="block">
                  <div className="relative aspect-[4/5] overflow-hidden bg-[#0b1b31]">
                    {photos[model.id] ? (
                      <img src={photos[model.id]} alt={`${model.public_name} — published portfolio portrait`} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(ellipse_at_50%_35%,rgba(0,217,255,.18),transparent_55%),linear-gradient(145deg,#10233d,#081426)]">
                        <span className="grid h-24 w-24 place-items-center rounded-full border border-[#55bfff]/40 bg-[#10233d] text-4xl font-black text-[#ffb52e]">{model.public_name.trim().charAt(0).toUpperCase()}</span>
                        <span className="mt-5 text-[10px] font-black tracking-[0.24em] text-[#55bfff]">OFFICIAL MODEL</span>
                      </div>
                    )}
                    <span className="absolute bottom-4 left-4 rounded-full border border-white/20 bg-[#081426]/80 px-3 py-1.5 text-[10px] font-black tracking-[0.16em] text-white backdrop-blur">LRML PROFILE</span>
                  </div>
                  <div className="p-6">
                    <h2 className="text-xl font-extrabold text-[#eaf2fc] group-hover:text-[#00d9ff]">{model.public_name}</h2>
                    {(model.country || model.gender_category) && (
                      <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-[#8ca9c8]">
                        {[model.country, model.gender_category?.replaceAll("_", " ")].filter(Boolean).join(" · ")}
                      </p>
                    )}
                    {model.biography && <p className="mt-4 line-clamp-3 text-sm leading-6 text-[#a9bfd8]">{model.biography}</p>}
                    <span className="mt-5 inline-flex text-xs font-bold text-[#00d9ff] underline underline-offset-4">View profile & portfolio</span>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

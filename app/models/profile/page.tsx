"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Model = {
  id: string;
  public_name: string;
  biography: string | null;
  country: string | null;
  gender_category: string | null;
};

type Item = {
  id: string;
  media_url: string | null;
  storage_path: string | null;
  media_type: string;
  caption: string | null;
};

export default function PublicModelProfile() {
  const [model, setModel] = useState<Model | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const id = new URLSearchParams(window.location.search).get("id");
        if (!id) throw new Error("Model profile not found.");

        const db = getSupabaseBrowserClient();
        const { data: modelData, error: modelError } = await db
          .from("models")
          .select("id,public_name,biography,country,gender_category")
          .eq("id", id)
          .eq("status", "approved")
          .eq("is_public", true)
          .maybeSingle();

        if (modelError) throw modelError;
        if (!modelData) throw new Error("This profile is not available for public viewing.");

        const { data: portfolio, error: portfolioError } = await db
          .from("model_portfolios")
          .select("id,media_url,storage_path,media_type,caption")
          .eq("model_id", id)
          .eq("is_public", true)
          .order("display_order");

        if (portfolioError) throw portfolioError;

        const rows = (portfolio ?? []) as Item[];
        const signedUrls = await Promise.all(
          rows.filter((item) => item.storage_path).map(async (item) => {
            const { data, error: signedError } = await db.storage
              .from("lrml-model-portfolios")
              .createSignedUrl(item.storage_path!, 3600);
            if (signedError) throw signedError;
            return [item.id, data.signedUrl] as const;
          }),
        );

        if (active) {
          setModel(modelData as Model);
          setItems(rows);
          setMediaUrls(Object.fromEntries(signedUrls));
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load profile.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  const featuredImage = items.find((item) => item.media_type === "image");
  const featuredImageUrl = featuredImage
    ? mediaUrls[featuredImage.id] || featuredImage.media_url || ""
    : "";

  return (
    <main className="min-h-screen px-5 py-8 text-[#eaf2fc] sm:px-8 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#24415f] pb-5">
          <Link href="/" className="font-black tracking-[0.2em] text-[#eaf2fc]">LRML</Link>
          <nav aria-label="Profile navigation" className="flex items-center gap-4 text-sm font-semibold">
            <Link href="/models/" className="text-[#00d9ff] transition hover:text-[#55bfff]">← All models</Link>
            <Link href="/divisions/" className="text-[#a9bfd8] transition hover:text-[#00d9ff]">Divisions</Link>
          </nav>
        </header>

        {loading && (
          <p className="mt-12 rounded-2xl border border-[#24415f] bg-[#10233d] p-6 text-sm text-[#a9bfd8]" role="status">
            Loading official model profile…
          </p>
        )}

        {!loading && error && (
          <section className="mt-12 rounded-3xl border border-[#805f35] bg-[#10233d] p-8 sm:p-10" role="alert">
            <p className="text-xs font-black tracking-[0.22em] text-[#ffb52e]">LRML MODEL DIRECTORY</p>
            <h1 className="mt-3 text-3xl font-black text-[#eaf2fc]">Profile unavailable</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#a9bfd8]">{error}</p>
            <Link href="/models/" className="mt-6 inline-flex rounded-full bg-[#00d9ff] px-5 py-3 text-sm font-black text-[#081426] transition hover:bg-[#55bfff]">
              Return to model directory
            </Link>
          </section>
        )}

        {!loading && !error && model && (
          <>
            <section className="relative mt-8 overflow-hidden rounded-[2rem] border border-[#24415f] bg-[#10233d] shadow-2xl shadow-black/25">
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_0%,rgba(0,217,255,.16),transparent_42%),radial-gradient(ellipse_at_0%_100%,rgba(255,181,46,.10),transparent_40%)]" />
              <div className="relative grid gap-8 p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(260px,360px)] lg:items-center lg:p-12">
                <div className="order-2 lg:order-1">
                  <p className="text-xs font-black tracking-[0.28em] text-[#ffb52e]">OFFICIAL LRML MODEL PROFILE</p>
                  <h1 className="mt-4 text-4xl font-black tracking-tight text-[#eaf2fc] sm:text-5xl">{model.public_name}</h1>
                  {(model.country || model.gender_category) && (
                    <p className="mt-4 text-xs font-bold uppercase tracking-[0.16em] text-[#55bfff]">
                      {[model.country, model.gender_category?.replaceAll("_", " ")].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {model.biography && (
                    <p className="mt-6 max-w-2xl whitespace-pre-wrap text-sm leading-7 text-[#b8cbe0]">{model.biography}</p>
                  )}
                  <div className="mt-8 flex flex-wrap gap-3">
                    <Link
                      href={`/models/career?id=${encodeURIComponent(model.id)}`}
                      className="inline-flex items-center rounded-full bg-[#00d9ff] px-6 py-3 text-sm font-black text-[#081426] transition hover:-translate-y-0.5 hover:bg-[#55bfff]"
                    >
                      View career statistics
                    </Link>
                    <a href="#portfolio" className="inline-flex items-center rounded-full border border-[#426080] px-6 py-3 text-sm font-bold text-[#eaf2fc] transition hover:border-[#00d9ff] hover:text-[#00d9ff]">
                      Explore portfolio
                    </a>
                  </div>
                </div>

                <div className="order-1 mx-auto w-full max-w-[300px] lg:order-2 lg:max-w-none">
                  <div className="aspect-[4/5] overflow-hidden rounded-2xl border border-[#55bfff]/30 bg-[#081426] shadow-xl shadow-black/30">
                    {featuredImageUrl ? (
                      <img src={featuredImageUrl} alt={`${model.public_name} — public portfolio portrait`} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center bg-[radial-gradient(ellipse_at_50%_35%,rgba(0,217,255,.20),transparent_55%),linear-gradient(145deg,#10233d,#081426)]">
                        <span className="grid h-28 w-28 place-items-center rounded-full border border-[#55bfff]/40 bg-[#10233d] text-5xl font-black text-[#ffb52e]">
                          {model.public_name.trim().charAt(0).toUpperCase()}
                        </span>
                        <span className="mt-5 text-[10px] font-black tracking-[0.24em] text-[#55bfff]">OFFICIAL MODEL</span>
                        <span className="mt-2 text-xs text-[#8ca9c8]">No featured portrait published</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="relative flex flex-wrap items-center justify-between gap-3 border-t border-[#24415f] bg-[#081426]/55 px-6 py-4 sm:px-10">
                <span className="text-[10px] font-black tracking-[0.2em] text-[#55bfff]">LOVIST RECORDS MODEL’S LEAGUE</span>
                <span className="text-xs text-[#8ca9c8]">{items.length} public portfolio {items.length === 1 ? "item" : "items"}</span>
              </div>
            </section>

            <section id="portfolio" className="scroll-mt-8 py-12">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-black tracking-[0.24em] text-[#ffb52e]">MODEL SHOWCASE</p>
                  <h2 className="mt-2 text-3xl font-black text-[#eaf2fc]">Public portfolio</h2>
                  <p className="mt-2 text-sm text-[#a9bfd8]">Images and videos this model has chosen to publish.</p>
                </div>
                <span className="rounded-full border border-[#355575] bg-[#10233d] px-4 py-2 text-xs font-bold text-[#55bfff]">
                  {items.length} {items.length === 1 ? "item" : "items"}
                </span>
              </div>

              {!items.length ? (
                <p className="mt-6 rounded-2xl border border-dashed border-[#355575] bg-[#10233d]/70 p-8 text-sm text-[#a9bfd8]">
                  This model has not published any portfolio items yet.
                </p>
              ) : (
                <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((item) => {
                    const mediaUrl = mediaUrls[item.id] || item.media_url || "";
                    return (
                      <article key={item.id} className="overflow-hidden rounded-2xl border border-[#24415f] bg-[#10233d] shadow-lg shadow-black/20">
                        {item.media_type === "image" ? (
                          <img
                            src={mediaUrl}
                            alt={item.caption || `${model.public_name} portfolio photograph`}
                            loading="lazy"
                            className="aspect-[4/5] w-full bg-[#081426] object-cover"
                          />
                        ) : (
                          <video src={mediaUrl} controls preload="metadata" aria-label={item.caption || `${model.public_name} portfolio video`} className="aspect-[4/5] w-full bg-black object-contain" />
                        )}
                        {item.caption && <p className="border-t border-[#24415f] px-4 py-3 text-sm leading-6 text-[#a9bfd8]">{item.caption}</p>}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}

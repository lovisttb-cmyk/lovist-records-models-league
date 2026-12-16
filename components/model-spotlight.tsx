"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Spotlight = { id: string; model_id: string; headline: string | null; display_order: number };
type Model = { id: string; public_name: string; biography: string | null; country: string | null; gender_category: string | null };
type Portfolio = { model_id: string; media_url: string | null; storage_path: string | null };

export default function ModelSpotlight() {
  const [items, setItems] = useState<Array<{ spotlight: Spotlight; model: Model; photo: string | null }>>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const db = getSupabaseBrowserClient();
        const { data: spots, error } = await db.from("model_spotlights").select("id,model_id,headline,display_order").eq("is_active", true).order("display_order").limit(6);
        if (error) throw error;
        const ids = (spots ?? []).map((s) => s.model_id);
        if (!ids.length) { if (alive) setItems([]); return; }
        const { data: models, error: modelError } = await db.from("models").select("id,public_name,biography,country,gender_category").in("id", ids).eq("status", "approved").eq("is_public", true).eq("adult_eligibility_confirmed", true);
        if (modelError) throw modelError;
        const { data: portfolio, error: portfolioError } = await db.from("model_portfolios").select("model_id,media_url,storage_path").in("model_id", ids).eq("is_public", true).eq("media_type", "image").order("display_order");
        if (portfolioError) throw portfolioError;
        const first = new Map<string, Portfolio>();
        for (const p of (portfolio ?? []) as Portfolio[]) if (!first.has(p.model_id)) first.set(p.model_id, p);
        const photos = await Promise.all([...first].map(async ([id, p]) => {
          if (p.storage_path) {
            const { data } = await db.storage.from("lrml-model-portfolios").createSignedUrl(p.storage_path, 3600);
            return [id, data?.signedUrl ?? null] as const;
          }
          return [id, p.media_url?.startsWith("https://") ? p.media_url : null] as const;
        }));
        const photoMap = new Map(photos);
        const modelMap = new Map((models ?? []).map((m) => [m.id, m as Model]));
        const visible = (spots ?? []).flatMap((spot) => {
          const model = modelMap.get(spot.model_id);
          return model ? [{ spotlight: spot as Spotlight, model, photo: photoMap.get(model.id) ?? null }] : [];
        });
        if (alive) setItems(visible);
      } catch { if (alive) setItems([]); }
      finally { if (alive) setLoaded(true); }
    }
    void load();
    return () => { alive = false; };
  }, []);
  if (!loaded || items.length === 0) return null;
  return <section className="border-y border-[#24415f] bg-[#10233d]/70">
    <div className="mx-auto max-w-7xl px-6 py-16">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-[11px] font-black tracking-[.25em] text-[#ffb52e]">LRML MODEL SPOTLIGHT</p><h2 className="mt-3 text-3xl font-black text-white md:text-4xl">The faces of the league.</h2><p className="mt-3 max-w-xl text-sm leading-6 text-[#a9bfd8]">Meet officially approved models selected by the Commissioner for the current spotlight.</p></div>
        <Link href="/models/" className="text-xs font-black tracking-wide text-[#00d9ff] hover:text-white">ALL APPROVED MODELS ↗</Link>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(({ spotlight, model, photo }) => <article key={spotlight.id} className="overflow-hidden rounded-2xl border border-[#365575] bg-[#081426]">
          <Link href={`/models/profile/?id=${encodeURIComponent(model.id)}`} className="group block">
            <div className="aspect-[4/5] overflow-hidden bg-[#10233d]">{photo ? <img src={photo} alt={`${model.public_name} official portfolio portrait`} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105"/> : <div className="grid h-full place-items-center text-7xl font-black text-[#ffb52e]">{model.public_name.trim().charAt(0).toUpperCase()}</div>}</div>
            <div className="p-6"><p className="text-[10px] font-black tracking-[.2em] text-[#00d9ff]">FEATURED MODEL</p><h3 className="mt-2 text-2xl font-black text-white group-hover:text-[#00d9ff]">{model.public_name}</h3>{(model.country || model.gender_category) && <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-[#8ca9c8]">{[model.country, model.gender_category?.replaceAll("_", " ")].filter(Boolean).join(" · ")}</p>}{spotlight.headline && <p className="mt-4 text-sm leading-6 text-[#c2d2e5]">{spotlight.headline}</p>}{model.biography && <p className="mt-3 line-clamp-3 text-sm leading-6 text-[#8ca9c8]">{model.biography}</p>}<span className="mt-5 inline-flex text-xs font-bold text-[#00d9ff]">VIEW MODEL PROFILE ↗</span></div>
          </Link>
        </article>)}
      </div>
    </div>
  </section>;
}

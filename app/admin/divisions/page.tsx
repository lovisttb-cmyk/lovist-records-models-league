"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Season = { id: string; name: string; status: string };
type Division = { id: number; name: string; sort_order: number; models_target: number };
type Model = { id: string; public_name: string; country: string | null; eligibility_verified_at: string };
type Membership = { id: string; season_id: string; division_id: number; model_id: string; placement_rank: number | null };
type FormState = { season_id: string; model_id: string; division_id: string; placement_rank: string };

const emptyForm: FormState = { season_id: "", model_id: "", division_id: "1", placement_rank: "1" };
const fieldClass = "mt-2 w-full rounded-xl border border-[#dfd2c2] bg-white px-4 py-3 text-sm text-[#35271f] outline-none focus:border-[#d18a28]";
const labelClass = "block text-xs font-bold tracking-wide text-[#78675c]";

export default function CommissionerDivisionAssignmentsPage() {
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) {
        setAuthorized(false);
        return;
      }
      const { data: profile, error: profileError } = await supabase
        .from("profiles").select("account_role").eq("id", authData.user.id).maybeSingle();
      if (profileError) throw profileError;
      const isCommissioner = profile?.account_role === "commissioner";
      setAuthorized(isCommissioner);
      if (!isCommissioner) return;

      const [seasonResult, divisionResult, modelResult] = await Promise.all([
        supabase.from("seasons").select("id,name,status").in("status", ["draft", "registration"]).order("created_at", { ascending: false }),
        supabase.from("divisions").select("id,name,sort_order,models_target").order("sort_order"),
        supabase.from("models").select("id,public_name,country,eligibility_verified_at").eq("status", "approved").not("eligibility_verified_at", "is", null).order("public_name"),
      ]);
      if (seasonResult.error) throw seasonResult.error;
      if (divisionResult.error) throw divisionResult.error;
      if (modelResult.error) throw modelResult.error;
      setSeasons((seasonResult.data ?? []) as Season[]);
      setDivisions((divisionResult.data ?? []) as Division[]);
      setModels((modelResult.data ?? []) as Model[]);
      const firstSeason = (seasonResult.data ?? [])[0];
      setForm((current) => ({ ...current, season_id: current.season_id || firstSeason?.id || "" }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load division assignment data.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMemberships = useCallback(async (seasonId: string) => {
    if (!seasonId) { setMemberships([]); return; }
    const supabase = getSupabaseBrowserClient();
    const { data, error: queryError } = await supabase
      .from("division_memberships")
      .select("id,season_id,division_id,model_id,placement_rank")
      .eq("season_id", seasonId)
      .order("division_id")
      .order("placement_rank");
    if (queryError) throw queryError;
    setMemberships((data ?? []) as Membership[]);
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);
  useEffect(() => {
    if (authorized && form.season_id) {
      void loadMemberships(form.season_id).catch((caught) => setError(caught instanceof Error ? caught.message : "Unable to load assignments."));
    } else {
      setMemberships([]);
    }
  }, [authorized, form.season_id, loadMemberships]);

  async function assignModel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: rpcError } = await supabase.rpc("lrml_assign_model_to_division", {
        p_season_id: form.season_id,
        p_model_id: form.model_id,
        p_division_id: Number(form.division_id),
        p_placement_rank: Number(form.placement_rank),
      });
      if (rpcError) throw rpcError;
      setNotice("Model placement saved successfully.");
      await loadMemberships(form.season_id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The model could not be assigned.");
    } finally {
      setSaving(false);
    }
  }

  const modelById = new Map(models.map((model) => [model.id, model]));
  const divisionById = new Map(divisions.map((division) => [division.id, division]));
  const countFor = (divisionId: number) => memberships.filter((item) => item.division_id === divisionId).length;

  return (
    <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="border-b border-[#eadfcf] pb-6">
          <Link href="/admin/" className="text-xs font-black tracking-[0.2em] text-[#a56d20]">LOVIST RECORDS · COMMISSIONER DASHBOARD</Link>
          <p className="mt-3 text-xs font-bold tracking-[0.2em] text-[#d87925]">COMPETITION MANAGEMENT</p>
          <h1 className="mt-1 text-3xl font-black text-[#4b2b20] sm:text-4xl">Model-to-division assignments</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-[#78675c]">Place eligible models into one of the six LRML divisions for a selected season. Each division has 10 places, and each model can hold only one division place per season.</p>
        </header>

        {loading ? <p className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8 text-[#78675c]">Verifying Commissioner access and loading league records…</p>
        : !authorized ? <section className="mt-8 max-w-2xl rounded-2xl border border-[#eadfcf] bg-white p-8"><h2 className="text-xl font-extrabold text-[#4b2b20]">Commissioner access required</h2><p className="mt-3 text-sm leading-7 text-[#78675c]">Only an account with the Commissioner role assigned in the LRML database can manage division placements.</p><Link href="/register/" className="mt-5 inline-flex rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white">Sign in to LRML</Link></section>
        : <>
          <section className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-6 sm:p-8">
            <h2 className="text-xl font-black text-[#4b2b20]">Assign or move a model</h2>
            <form onSubmit={assignModel} className="mt-5 grid gap-5 md:grid-cols-2">
              <label className={labelClass}>Competition season
                <select required value={form.season_id} onChange={(e) => setForm((v) => ({ ...v, season_id: e.target.value }))} className={fieldClass}>
                  <option value="">Select a season</option>{seasons.map((season) => <option key={season.id} value={season.id}>{season.name} · {season.status}</option>)}
                </select>
              </label>
              <label className={labelClass}>Eligible model
                <select required value={form.model_id} onChange={(e) => setForm((v) => ({ ...v, model_id: e.target.value }))} className={fieldClass}>
                  <option value="">Select an approved, verified model</option>{models.map((model) => <option key={model.id} value={model.id}>{model.public_name}{model.country ? " · " + model.country : ""}</option>)}
                </select>
              </label>
              <label className={labelClass}>Division
                <select required value={form.division_id} onChange={(e) => setForm((v) => ({ ...v, division_id: e.target.value }))} className={fieldClass}>
                  {divisions.map((division) => <option key={division.id} value={division.id}>{division.name} · {countFor(division.id)}/10 places filled</option>)}
                </select>
              </label>
              <label className={labelClass}>Placement rank
                <select required value={form.placement_rank} onChange={(e) => setForm((v) => ({ ...v, placement_rank: e.target.value }))} className={fieldClass}>
                  {Array.from({ length: 10 }, (_, index) => index + 1).map((rank) => <option key={rank} value={rank}>Rank {rank}</option>)}
                </select>
              </label>
              <div className="md:col-span-2 flex flex-wrap gap-3">
                <button type="submit" disabled={saving || !form.season_id || !form.model_id} className="rounded-xl bg-[#4b2b20] px-6 py-3 text-sm font-bold text-white disabled:opacity-50">{saving ? "Saving placement…" : "Save model placement"}</button>
                <button type="button" onClick={() => { setForm((v) => ({ ...v, model_id: "" })); setNotice(""); setError(""); }} className="rounded-xl border border-[#d8c8b5] px-5 py-3 text-sm font-bold text-[#4b2b20]">Clear selection</button>
              </div>
            </form>
            {!seasons.length && <p className="mt-4 text-sm text-[#78675c]">Create a draft or registration season before assigning models. <Link href="/admin/seasons/" className="font-bold text-[#a56d20] underline">Manage seasons</Link>.</p>}
            {!models.length && <p className="mt-4 text-sm text-[#78675c]">No approved models with verified adult eligibility are currently available for assignment. Model approval and age verification are separate checks.</p>}
            {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
            {notice && <p role="status" className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
          </section>

          <section className="mt-9">
            <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-black tracking-[0.2em] text-[#d87925]">DIVISION REGISTER</p><h2 className="mt-1 text-2xl font-black text-[#4b2b20]">Season placements</h2></div><span className="text-sm text-[#78675c]">{memberships.length} of 60 places filled</span></div>
            {!form.season_id ? <div className="mt-5 rounded-2xl border border-dashed border-[#d8c8b5] bg-white p-8 text-center text-sm text-[#78675c]">No open season is available yet.</div>
            : <div className="mt-5 grid gap-4 lg:grid-cols-2">{divisions.map((division) => {
              const placed = memberships.filter((item) => item.division_id === division.id);
              return <article key={division.id} className="rounded-2xl border border-[#eadfcf] bg-white p-5">
                <div className="flex items-center justify-between gap-3"><h3 className="font-extrabold text-[#4b2b20]">{division.name}</h3><span className="rounded-full bg-[#f5ead7] px-3 py-1 text-xs font-black text-[#70452d]">{placed.length}/10</span></div>
                <ol className="mt-4 space-y-2">{placed.map((item) => <li key={item.id} className="flex items-center justify-between gap-3 border-b border-[#f0e8de] pb-2 text-sm"><span className="text-[#78675c]">#{item.placement_rank ?? "—"} · {modelById.get(item.model_id)?.public_name ?? "Model record"}</span><button type="button" onClick={() => setForm((v) => ({ ...v, model_id: item.model_id, division_id: String(item.division_id), placement_rank: String(item.placement_rank ?? 1) }))} className="text-xs font-bold text-[#a56d20] underline">Edit placement</button></li>)}</ol>
                {!placed.length && <p className="mt-4 text-sm text-[#8a786b]">No models assigned yet.</p>}
              </article>;
            })}</div>}
          </section>
        </>}
      </div>
    </main>
  );
}

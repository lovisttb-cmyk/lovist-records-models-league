"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Model = {
  id: string;
  user_id: string;
  public_name: string;
  country: string | null;
  gender_category: string | null;
  adult_eligibility_confirmed: boolean;
  eligibility_verified_at: string | null;
  status: "pending" | "approved" | "suspended" | "withdrawn";
  is_public: boolean;
  created_at: string;
};

type Draft = { status: Model["status"]; verify: boolean; publish: boolean; notes: string };

export default function ModelApprovalPage() {
  const [models, setModels] = useState<Model[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) { setAuthorized(false); setModels([]); return; }
      const { data: profile, error: profileError } = await supabase.from("profiles").select("account_role").eq("id", auth.user.id).maybeSingle();
      if (profileError) throw profileError;
      const isCommissioner = profile?.account_role === "commissioner";
      setAuthorized(isCommissioner);
      if (!isCommissioner) { setModels([]); return; }
      const { data, error: queryError } = await supabase.from("models")
        .select("id,user_id,public_name,country,gender_category,adult_eligibility_confirmed,eligibility_verified_at,status,is_public,created_at")
        .order("created_at", { ascending: false });
      if (queryError) throw queryError;
      const rows = (data ?? []) as Model[];
      setModels(rows);
      setDrafts(Object.fromEntries(rows.map((model) => [model.id, {
        status: model.status,
        verify: Boolean(model.eligibility_verified_at),
        publish: model.is_public,
        notes: ""
      }])));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load model profiles.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function updateDraft(id: string, patch: Partial<Draft>) {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }

  async function save(model: Model) {
    const draft = drafts[model.id];
    if (!draft) return;
    setBusyId(model.id); setError(""); setNotice("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: rpcError } = await supabase.rpc("lrml_review_model", {
        p_model_id: model.id,
        p_status: draft.status,
        p_verify_adult: draft.verify,
        p_publish_profile: draft.publish,
        p_review_notes: draft.notes.trim() || null
      });
      if (rpcError) throw rpcError;
      setNotice(`Saved Commissioner review for ${model.public_name}.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The model review could not be saved.");
    } finally { setBusyId(""); }
  }

  const counts = {
    pending: models.filter((m) => m.status === "pending").length,
    approved: models.filter((m) => m.status === "approved").length,
    verified: models.filter((m) => Boolean(m.eligibility_verified_at)).length,
    published: models.filter((m) => m.is_public).length
  };

  return <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6 lg:px-8">
    <div className="mx-auto max-w-6xl">
      <header className="border-b border-[#eadfcf] pb-6">
        <Link href="/admin/" className="text-xs font-black tracking-[0.2em] text-[#a56d20]">LRML · COMMISSIONER</Link>
        <h1 className="mt-2 text-3xl font-black text-[#4b2b20]">Model approval & eligibility</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#78675c]">Review model profiles, independently confirm adult eligibility, approve or suspend participation, and control public profile visibility.</p>
      </header>
      {loading ? <p className="mt-8 rounded-2xl bg-white p-8">Loading model records…</p>
      : !authorized ? <section className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8"><h2 className="text-xl font-bold">Commissioner access required</h2><Link className="mt-4 inline-block text-[#a56d20] underline" href="/register/">Sign in to LRML</Link></section>
      : <>
        <div className="mt-7 grid gap-3 sm:grid-cols-4">
          {Object.entries({ "Pending review": counts.pending, "Approved": counts.approved, "Adult eligibility verified": counts.verified, "Public profiles": counts.published }).map(([label, value]) =>
            <div key={label} className="rounded-2xl border border-[#eadfcf] bg-white p-5"><p className="text-xs font-bold uppercase tracking-wide text-[#a56d20]">{label}</p><p className="mt-2 text-3xl font-black text-[#4b2b20]">{value}</p></div>)}
        </div>
        {notice && <p role="status" className="mt-5 rounded-xl bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
        {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        <div className="mt-6 flex justify-end"><button onClick={() => void load()} className="rounded-xl border border-[#d8c8b5] bg-white px-4 py-2 text-sm font-bold">Refresh records</button></div>
        <section className="mt-5 space-y-4">
          {models.length === 0 ? <div className="rounded-2xl border border-dashed border-[#d8c8b5] bg-white p-10 text-center"><h2 className="font-bold text-[#4b2b20]">No model profiles yet</h2><p className="mt-2 text-sm text-[#78675c]">Approved model applications will appear here for independent verification.</p></div>
          : models.map((model) => {
            const draft = drafts[model.id] ?? { status: model.status, verify: Boolean(model.eligibility_verified_at), publish: model.is_public, notes: "" };
            return <article key={model.id} className="rounded-2xl border border-[#eadfcf] bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h2 className="text-xl font-black text-[#4b2b20]">{model.public_name}</h2><p className="mt-1 text-sm text-[#78675c]">{[model.country, model.gender_category].filter(Boolean).join(" · ") || "Country and category not supplied"}</p><p className="mt-1 text-xs text-[#78675c]">Model ID: {model.id}</p></div>
                <span className="rounded-full bg-[#f8f1e8] px-3 py-1 text-xs font-black uppercase text-[#76502b]">{model.status}</span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                <span className="rounded-lg bg-[#f8f1e8] px-3 py-2">Applicant declared 18+: {model.adult_eligibility_confirmed ? "Yes" : "No"}</span>
                <span className="rounded-lg bg-[#f8f1e8] px-3 py-2">Independent verification: {model.eligibility_verified_at ? "Verified" : "Not verified"}</span>
                <span className="rounded-lg bg-[#f8f1e8] px-3 py-2">Public profile: {model.is_public ? "Published" : "Private"}</span>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-bold text-[#4b2b20]">Participation status
                  <select value={draft.status} onChange={(e) => updateDraft(model.id, { status: e.target.value as Model["status"] })} className="mt-2 w-full rounded-xl border border-[#dfd2c2] bg-[#fffdf9] p-3 font-normal">
                    <option value="pending">Pending</option><option value="approved">Approved</option><option value="suspended">Suspended</option><option value="withdrawn">Withdrawn</option>
                  </select>
                </label>
                <div className="space-y-3 rounded-xl bg-[#fffaf2] p-4">
                  <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={draft.verify} disabled={!model.adult_eligibility_confirmed} onChange={(e) => updateDraft(model.id, { verify: e.target.checked, ...(e.target.checked ? {} : { status: "pending", publish: false }) })} className="mt-1" /><span><strong>Adult eligibility independently verified</strong><span className="mt-1 block text-xs font-normal text-[#78675c]">Only check after completing the league's independent age-verification process. Applicant self-declaration alone is not verification.</span></span></label>
                  <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={draft.publish} disabled={draft.status !== "approved" || !draft.verify} onChange={(e) => updateDraft(model.id, { publish: e.target.checked })} /><span>Publish public model profile</span></label>
                </div>
              </div>
              <label className="mt-4 block text-sm font-bold text-[#4b2b20]">Internal review notes
                <textarea value={draft.notes} maxLength={2000} onChange={(e) => updateDraft(model.id, { notes: e.target.value })} rows={2} className="mt-2 w-full rounded-xl border border-[#dfd2c2] bg-[#fffdf9] p-3 text-sm font-normal" placeholder="Record the verification method or administrative decision…" />
              </label>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-[#78675c]">A review record is retained for audit purposes.</p><button disabled={busyId === model.id || (draft.status === "approved" && !draft.verify) || (draft.publish && draft.status !== "approved")} onClick={() => void save(model)} className="rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white disabled:opacity-40">{busyId === model.id ? "Saving…" : "Save review"}</button></div>
            </article>;
          })}
        </section>
      </>}
    </div>
  </main>;
}

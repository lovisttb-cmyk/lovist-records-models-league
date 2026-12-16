"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Judge = { id: string; user_id: string; is_active: boolean; created_at: string };
type Draft = { active: boolean; notes: string };

function getErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === "object") {
    const value = error as { message?: unknown; code?: unknown; details?: unknown; hint?: unknown };
    const message = typeof value.message === "string" ? value.message : fallback;
    const code = typeof value.code === "string" ? value.code : "";
    const details = typeof value.details === "string" ? value.details : "";
    const hint = typeof value.hint === "string" ? value.hint : "";
    return [message, code ? `Code: ${code}` : "", details, hint ? `Hint: ${hint}` : ""].filter(Boolean).join(" · ");
  }
  return error instanceof Error ? error.message : fallback;
}

export default function CommissionerJudgeManagementPage() {
  const [judges,setJudges]=useState<Judge[]>([]);
  const [drafts,setDrafts]=useState<Record<string,Draft>>({});
  const [loading,setLoading]=useState(true);
  const [authorized,setAuthorized]=useState(false);
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  const load=useCallback(async()=>{
    setLoading(true); setError("");
    try {
      const supabase=getSupabaseBrowserClient();
      const {data:auth,error:authError}=await supabase.auth.getUser();
      if(authError) throw authError;
      if(!auth.user){setAuthorized(false);setJudges([]);return;}
      const {data:profile,error:profileError}=await supabase.from("profiles").select("account_role").eq("id",auth.user.id).maybeSingle();
      if(profileError) throw profileError;
      const allowed=profile?.account_role==="commissioner"; setAuthorized(allowed);
      if(!allowed){setJudges([]);return;}
      const {data,error:queryError}=await supabase.from("judges").select("id,user_id,is_active,created_at").order("created_at",{ascending:false});
      if(queryError) throw queryError;
      const rows=(data??[]) as Judge[]; setJudges(rows);
      setDrafts(Object.fromEntries(rows.map(j=>[j.id,{active:j.is_active,notes:""}])));
    } catch(e){setError(getErrorMessage(e,"Unable to load judge records."));}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);

  async function save(judge:Judge){
    const draft=drafts[judge.id]; if(!draft)return;
    setBusy(judge.id);setError("");setNotice("");
    try{
      const supabase=getSupabaseBrowserClient();
      const {error:rpcError}=await supabase.rpc("lrml_set_judge_access",{p_judge_id:judge.id,p_is_active:draft.active,p_review_notes:draft.notes.trim()||null});
      if(rpcError)throw rpcError;
      setNotice(`Judging access updated for account ${judge.user_id.slice(0,8)}…`);
      await load();
    }catch(e){setError(getErrorMessage(e,"Unable to update judge access."));}
    finally{setBusy("");}
  }

  const active=judges.filter(j=>j.is_active).length;
  return <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6 lg:px-8"><div className="mx-auto max-w-5xl">
    <header className="border-b border-[#eadfcf] pb-6"><Link href="/admin/" className="text-xs font-black tracking-[0.2em] text-[#a56d20]">LRML · COMMISSIONER</Link><h1 className="mt-2 text-3xl font-black text-[#4b2b20]">Judge management</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-[#78675c]">Activate or suspend approved judges' access to the official assessment workspace. Every change is recorded for audit.</p></header>
    {loading?<p className="mt-8 rounded-2xl bg-white p-8">Loading judge records…</p>:!authorized?<section className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8"><h2 className="text-xl font-bold">Commissioner access required</h2><Link className="mt-4 inline-block text-[#a56d20] underline" href="/register/">Sign in to LRML</Link></section>:<>
      <div className="mt-7 grid gap-3 sm:grid-cols-3"><div className="rounded-2xl border border-[#eadfcf] bg-white p-5"><p className="text-xs font-bold uppercase text-[#a56d20]">Approved judges</p><p className="mt-2 text-3xl font-black text-[#4b2b20]">{judges.length}</p></div><div className="rounded-2xl border border-[#eadfcf] bg-white p-5"><p className="text-xs font-bold uppercase text-[#a56d20]">Active judges</p><p className="mt-2 text-3xl font-black text-[#4b2b20]">{active}</p></div><div className="rounded-2xl border border-[#eadfcf] bg-white p-5"><p className="text-xs font-bold uppercase text-[#a56d20]">Inactive judges</p><p className="mt-2 text-3xl font-black text-[#4b2b20]">{judges.length-active}</p></div></div>
      {notice&&<p role="status" className="mt-5 rounded-xl bg-green-50 p-4 text-sm text-green-800">{notice}</p>}{error&&<p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      <div className="mt-6 flex justify-end"><button onClick={()=>void load()} className="rounded-xl border border-[#d8c8b5] bg-white px-4 py-2 text-sm font-bold">Refresh records</button></div>
      <section className="mt-5 space-y-4">{judges.length===0?<div className="rounded-2xl border border-dashed border-[#d8c8b5] bg-white p-10 text-center"><h2 className="font-bold text-[#4b2b20]">No approved judge accounts</h2><p className="mt-2 text-sm text-[#78675c]">When a judge application is approved, the account will appear here as inactive until the Commissioner activates it.</p></div>:judges.map(judge=>{
        const draft=drafts[judge.id]??{active:judge.is_active,notes:""};
        return <article key={judge.id} className="rounded-2xl border border-[#eadfcf] bg-white p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-black text-[#4b2b20]">Judge account</h2><p className="mt-1 text-xs text-[#78675c]">User ID: {judge.user_id}</p><p className="mt-1 text-xs text-[#78675c]">Judge record: {judge.id}</p><p className="mt-1 text-xs text-[#78675c]">Registered: {new Date(judge.created_at).toLocaleDateString()}</p></div><span className={`rounded-full px-3 py-1 text-xs font-black uppercase ${judge.is_active?"bg-green-100 text-green-800":"bg-[#f1e9e3] text-[#6c5144]"}`}>{judge.is_active?"Active":"Inactive"}</span></div>
          <label className="mt-5 flex items-center gap-3 text-sm font-bold text-[#4b2b20]"><input type="checkbox" checked={draft.active} onChange={e=>setDrafts(current=>({...current,[judge.id]:{...current[judge.id],active:e.target.checked}}))}/>Enable this judge's access to submit assessments</label>
          <label className="mt-4 block text-sm font-bold text-[#4b2b20]">Internal review notes<textarea rows={2} maxLength={2000} value={draft.notes} onChange={e=>setDrafts(current=>({...current,[judge.id]:{...current[judge.id],notes:e.target.value}}))} className="mt-2 w-full rounded-xl border border-[#dfd2c2] bg-[#fffdf9] p-3 text-sm font-normal" placeholder="Reason for activation or suspension (optional)…"/></label>
          <div className="mt-4 flex justify-end"><button disabled={busy===judge.id||draft.active===judge.is_active} onClick={()=>void save(judge)} className="rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white disabled:opacity-40">{busy===judge.id?"Saving…":draft.active?"Activate judge":"Suspend judge"}</button></div>
        </article>;
      })}</section>
    </>}
  </div></main>;
}
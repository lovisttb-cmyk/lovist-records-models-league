"use client";

import Link from "next/link";
import { useCallback,useEffect,useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Season={id:string;name:string};
type Award={id:string;season_id:string|null;title:string;description:string|null;award_type:"official_judged"|"peoples_choice";status:"draft"|"open"|"closed"|"announced";opens_at:string|null;closes_at:string|null;announced_at:string|null;created_at:string};
type Vote={award_id:string;nominee_model_id:string};
type Model={id:string;public_name:string};
const inputClass="mt-2 w-full rounded-xl border border-[#dfd2c2] bg-white px-4 py-3 text-sm text-[#35271f] outline-none focus:border-[#d18a28]";
const dateValue=(value:string|null)=>value?new Date(value).toISOString().slice(0,16):"";
export default function CommissionerAwardsPage(){
 const [loading,setLoading]=useState(true),[authorized,setAuthorized]=useState(false),[busy,setBusy]=useState(false);
 const [seasons,setSeasons]=useState<Season[]>([]),[awards,setAwards]=useState<Award[]>([]),[votes,setVotes]=useState<Vote[]>([]),[models,setModels]=useState<Model[]>([]);
 const [seasonId,setSeasonId]=useState(""),[title,setTitle]=useState(""),[description,setDescription]=useState(""),[awardType,setAwardType]=useState<"official_judged"|"peoples_choice">("official_judged");
 const [opensAt,setOpensAt]=useState(""),[closesAt,setClosesAt]=useState("");
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const db=getSupabaseBrowserClient(),{data:userData,error:userError}=await db.auth.getUser();
   if(userError)throw userError;if(!userData.user){setAuthorized(false);return;}
   const {data:profile,error:profileError}=await db.from("profiles").select("account_role").eq("id",userData.user.id).maybeSingle();
   if(profileError)throw profileError;const ok=profile?.account_role==="commissioner";setAuthorized(ok);if(!ok)return;
   const [s,a,v,m]=await Promise.all([
    db.from("seasons").select("id,name").order("created_at",{ascending:false}),
    db.from("awards").select("id,season_id,title,description,award_type,status,opens_at,closes_at,announced_at,created_at").order("created_at",{ascending:false}),
    db.from("award_votes").select("award_id,nominee_model_id"),
    db.from("models").select("id,public_name").eq("status","approved").eq("is_public",true).not("eligibility_verified_at","is",null)
   ]);
   if(s.error)throw s.error;if(a.error)throw a.error;if(v.error)throw v.error;if(m.error)throw m.error;
   setSeasons((s.data??[]) as Season[]);setAwards((a.data??[]) as Award[]);setVotes((v.data??[]) as Vote[]);setModels((m.data??[]) as Model[]);
  }catch(e){setError(e instanceof Error?e.message:"Unable to load awards.");}finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 async function createAward(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");setNotice("");
  try{
   if(opensAt&&closesAt&&new Date(closesAt)<=new Date(opensAt))throw new Error("The closing date must be after the opening date.");
   const {error:e}=await getSupabaseBrowserClient().from("awards").insert({season_id:seasonId||null,title:title.trim(),description:description.trim()||null,award_type:awardType,status:"draft",opens_at:opensAt?new Date(opensAt).toISOString():null,closes_at:closesAt?new Date(closesAt).toISOString():null});
   if(e)throw e;setTitle("");setDescription("");setAwardType("official_judged");setOpensAt("");setClosesAt("");setNotice("Award created as a draft.");await load();
  }catch(e){setError(e instanceof Error?e.message:"Could not create award.");}finally{setBusy(false);}
 }
 async function changeStatus(award:Award,status:Award["status"]){
  setBusy(true);setError("");setNotice("");
  try{
   const update:{status:Award["status"];announced_at?:string|null}={status};
   if(status==="announced")update.announced_at=new Date().toISOString();
   const {error:e}=await getSupabaseBrowserClient().from("awards").update(update).eq("id",award.id);if(e)throw e;
   setNotice(`${award.title} updated to ${status}.`);await load();
  }catch(e){setError(e instanceof Error?e.message:"Could not update award.");}finally{setBusy(false);}
 }
 async function removeAward(award:Award){
  if(!window.confirm(`Delete draft award "${award.title}"?`))return;
  setBusy(true);setError("");setNotice("");
  try{const {error:e}=await getSupabaseBrowserClient().from("awards").delete().eq("id",award.id).eq("status","draft");if(e)throw e;setNotice("Draft award deleted.");await load();}
  catch(e){setError(e instanceof Error?e.message:"Could not delete draft award.");}finally{setBusy(false);}
 }
 const tally=(awardId:string)=>{const counts=new Map<string,number>();for(const vote of votes)if(vote.award_id===awardId)counts.set(vote.nominee_model_id,(counts.get(vote.nominee_model_id)??0)+1);return [...counts.entries()].map(([id,count])=>({id,count,name:models.find(model=>model.id===id)?.public_name??"Approved model"})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));};
 return <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6 lg:px-8"><div className="mx-auto max-w-6xl">
 <header className="border-b border-[#eadfcf] pb-6"><Link href="/admin/" className="text-xs font-black tracking-[0.2em] text-[#a56d20]">LOVIST RECORDS · COMMISSIONER DASHBOARD</Link><p className="mt-3 text-xs font-bold tracking-[0.2em] text-[#d87925]">COMPETITION MANAGEMENT</p><h1 className="mt-1 text-3xl font-black text-[#4b2b20] sm:text-4xl">Awards administration</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-[#78675c]">Create official judged awards or a People’s Choice Award. Public voting is available only for People’s Choice; all other awards remain under official judging and competition results.</p></header>
 <div className="mt-6"><Link href="/admin/awards/results/" className="inline-flex rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white">Select official award winners</Link></div>
 {loading?<p className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8">Verifying Commissioner access…</p>:!authorized?<section className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8"><h2 className="text-xl font-extrabold text-[#4b2b20]">Commissioner access required</h2><Link href="/register/" className="mt-4 inline-flex rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white">Sign in to LRML</Link></section>:<>
 <form onSubmit={createAward} className="mt-8 grid gap-5 rounded-2xl border border-[#eadfcf] bg-white p-6 sm:grid-cols-2 sm:p-8">
 <div className="sm:col-span-2"><h2 className="text-xl font-black text-[#4b2b20]">Create an award</h2><p className="mt-1 text-sm text-[#78675c]">New awards are saved as drafts.</p></div>
 <label className="text-xs font-bold tracking-wide text-[#78675c] sm:col-span-2">AWARD TITLE<input required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)} className={inputClass} placeholder="e.g. LRML Model of the Year"/></label>
 <label className="text-xs font-bold tracking-wide text-[#78675c] sm:col-span-2">DESCRIPTION<textarea maxLength={3000} rows={3} value={description} onChange={e=>setDescription(e.target.value)} className={inputClass} placeholder="Describe the award and its eligibility criteria."/></label>
 <label className="text-xs font-bold tracking-wide text-[#78675c]">AWARD PATHWAY<select value={awardType} onChange={e=>setAwardType(e.target.value as "official_judged"|"peoples_choice")} className={inputClass}><option value="official_judged">Officially judged</option><option value="peoples_choice">People’s Choice — public voting</option></select></label>
 <label className="text-xs font-bold tracking-wide text-[#78675c]">SEASON<select value={seasonId} onChange={e=>setSeasonId(e.target.value)} className={inputClass}><option value="">League-wide / no season</option>{seasons.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
 <div/>
 <label className="text-xs font-bold tracking-wide text-[#78675c]">PLANNED OPENING<input type="datetime-local" value={opensAt} onChange={e=>setOpensAt(e.target.value)} className={inputClass}/></label>
 <label className="text-xs font-bold tracking-wide text-[#78675c]">PLANNED CLOSING<input type="datetime-local" value={closesAt} onChange={e=>setClosesAt(e.target.value)} className={inputClass}/></label>
 <div className="sm:col-span-2"><button disabled={busy||!title.trim()} className="rounded-xl bg-[#4b2b20] px-6 py-3 text-sm font-bold text-white disabled:opacity-40">{busy?"Saving…":"Create draft award"}</button></div>
 </form>
 {error&&<p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
 <section className="mt-9"><div className="flex items-end justify-between gap-4"><div><p className="text-xs font-black tracking-[0.18em] text-[#d18a25]">AWARD REGISTER</p><h2 className="mt-1 text-2xl font-black text-[#4b2b20]">All awards</h2></div><button onClick={()=>void load()} className="rounded-xl border border-[#d8c8b5] bg-white px-4 py-2 text-sm font-bold text-[#4b2b20]">Refresh</button></div>
 <div className="mt-5 space-y-4">{awards.length===0?<div className="rounded-2xl border border-dashed border-[#d8c8b5] bg-white p-10 text-center text-sm text-[#78675c]">No awards have been created yet.</div>:awards.map(a=><article key={a.id} className="rounded-2xl border border-[#eadfcf] bg-white p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-lg font-extrabold text-[#4b2b20]">{a.title}</h3><p className="mt-1 text-xs text-[#78675c]">{seasons.find(s=>s.id===a.season_id)?.name??"League-wide award"} · {a.award_type==="peoples_choice"?"People’s Choice voting":"Official judging"}</p></div><span className="rounded-full bg-[#f5ead7] px-3 py-1 text-xs font-black uppercase text-[#70452d]">{a.status}</span></div>{a.description&&<p className="mt-3 text-sm leading-6 text-[#78675c]">{a.description}</p>}<p className="mt-3 text-xs text-[#78675c]">Opens: {a.opens_at?new Date(a.opens_at).toLocaleString():"Not scheduled"} · Closes: {a.closes_at?new Date(a.closes_at).toLocaleString():"Not scheduled"}</p>
 {a.award_type==="peoples_choice"&&<div className="mt-4 rounded-xl border border-[#eadfcf] bg-[#fffaf2] p-4"><h4 className="text-sm font-extrabold text-[#4b2b20]">Commissioner live tally · {tally(a.id).reduce((total,row)=>total+row.count,0)} votes</h4>{tally(a.id).length===0?<p className="mt-2 text-xs text-[#78675c]">No votes received yet.</p>:<ul className="mt-2 space-y-2">{tally(a.id).map(row=><li key={row.id} className="flex justify-between gap-3 text-sm"><span>{row.name}</span><strong className="text-[#a56d20]">{row.count}</strong></li>)}</ul>}</div>}
 <div className="mt-4 flex flex-wrap gap-2">{a.status==="draft"&&<><button disabled={busy} onClick={()=>void changeStatus(a,"open")} className="rounded-lg bg-[#4b2b20] px-4 py-2 text-xs font-bold text-white">Open award</button><button disabled={busy} onClick={()=>void removeAward(a)} className="rounded-lg border border-[#d8c8b5] px-4 py-2 text-xs font-bold text-[#4b2b20]">Delete draft</button></>}{a.status==="open"&&<button disabled={busy} onClick={()=>void changeStatus(a,"closed")} className="rounded-lg border border-[#d8c8b5] px-4 py-2 text-xs font-bold text-[#4b2b20]">Close award</button>}{a.status==="closed"&&<button disabled={busy} onClick={()=>void changeStatus(a,"announced")} className="rounded-lg bg-[#4b2b20] px-4 py-2 text-xs font-bold text-white">Announce award</button>}</div></article>)}</div></section>
 </>}</div></main>;
}

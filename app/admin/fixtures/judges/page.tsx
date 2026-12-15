"use client";
import Link from "next/link";
import {useCallback,useEffect,useState} from "react";
import {getSupabaseBrowserClient} from "@/lib/supabase/client";
type Fixture={id:string;round_number:number;scheduled_at:string|null;venue:string|null;status:string;division_id:number};
type Judge={id:string;user_id:string;is_active:boolean};
type Assignment={fixture_id:string;judge_id:string};
export default function FixtureJudgeAssignmentsPage(){
 const [fixtures,setFixtures]=useState<Fixture[]>([]);const [judges,setJudges]=useState<Judge[]>([]);
 const [selected,setSelected]=useState<Record<string,string[]>>({});const [loading,setLoading]=useState(true);
 const [authorized,setAuthorized]=useState(false);const [busy,setBusy]=useState("");const [error,setError]=useState("");const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{const s=getSupabaseBrowserClient();const {data:a,error:ae}=await s.auth.getUser();if(ae)throw ae;if(!a.user){setAuthorized(false);return;}
   const {data:p,error:pe}=await s.from("profiles").select("account_role").eq("id",a.user.id).maybeSingle();if(pe)throw pe;
   const ok=p?.account_role==="commissioner";setAuthorized(ok);if(!ok)return;
   const [fr,jr,ar]=await Promise.all([
    s.from("fixtures").select("id,round_number,scheduled_at,venue,status,division_id").in("status",["scheduled","postponed"]).order("scheduled_at",{ascending:true}),
    s.from("judges").select("id,user_id,is_active").eq("is_active",true),
    s.from("fixture_judge_assignments").select("fixture_id,judge_id")
   ]);
   if(fr.error)throw fr.error;if(jr.error)throw jr.error;if(ar.error)throw ar.error;
   const fs=(fr.data??[]) as Fixture[];setFixtures(fs);setJudges((jr.data??[]) as Judge[]);
   const map:Record<string,string[]>={};for(const f of fs)map[f.id]=[];
   for(const row of (ar.data??[]) as Assignment[])if(map[row.fixture_id])map[row.fixture_id].push(row.judge_id);
   setSelected(map);
  }catch(e){setError(e instanceof Error?e.message:"Unable to load fixture assignments.");}finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 function toggle(fixtureId:string,judgeId:string,checked:boolean){setSelected(old=>({...old,[fixtureId]:checked?[...(old[fixtureId]??[]),judgeId]:(old[fixtureId]??[]).filter(id=>id!==judgeId)}));}
 async function save(f:Fixture){setBusy(f.id);setError("");setNotice("");try{const s=getSupabaseBrowserClient();const {error:e}=await s.rpc("lrml_set_fixture_judges",{p_fixture_id:f.id,p_judge_ids:selected[f.id]??[]});if(e)throw e;setNotice("Judge assignments saved for Round "+f.round_number+".");await load();}catch(e){setError(e instanceof Error?e.message:"Unable to save judge assignments.");}finally{setBusy("");}}
 return <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6 lg:px-8"><div className="mx-auto max-w-6xl">
 <header className="border-b border-[#eadfcf] pb-6"><Link href="/admin/" className="text-xs font-black tracking-[0.2em] text-[#a56d20]">LRML · COMMISSIONER</Link><h1 className="mt-2 text-3xl font-black text-[#4b2b20]">Fixture judge assignments</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-[#78675c]">Assign active, approved judges to scheduled fixtures. Only assigned judges will see the fixture in their judging workspace.</p></header>
 {loading?<p className="mt-8 rounded-2xl bg-white p-8">Loading fixtures…</p>:!authorized?<section className="mt-8 rounded-2xl bg-white p-8"><h2 className="font-bold">Commissioner access required</h2><Link href="/register/" className="mt-3 inline-block underline">Sign in to LRML</Link></section>:<>
 {notice&&<p role="status" className="mt-5 rounded-xl bg-green-50 p-4 text-sm text-green-800">{notice}</p>}{error&&<p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
 <div className="mt-6 flex justify-end"><button onClick={()=>void load()} className="rounded-xl border border-[#d8c8b5] bg-white px-4 py-2 text-sm font-bold">Refresh</button></div>
 <section className="mt-5 space-y-4">{fixtures.length===0?<div className="rounded-2xl border border-dashed border-[#d8c8b5] bg-white p-10 text-center"><h2 className="font-bold">No fixtures awaiting judge assignment</h2><p className="mt-2 text-sm text-[#78675c]">Create and schedule fixtures before assigning judges.</p></div>:fixtures.map(f=><article key={f.id} className="rounded-2xl border border-[#eadfcf] bg-white p-5 sm:p-6">
 <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-black text-[#4b2b20]">Division {f.division_id} · Round {f.round_number}</h2><p className="mt-1 text-xs text-[#78675c]">{f.scheduled_at?new Date(f.scheduled_at).toLocaleString():"Date not set"}{f.venue?" · "+f.venue:""}</p><p className="mt-1 text-xs text-[#78675c]">Fixture: {f.id}</p></div><span className="rounded-full bg-[#f8f1e8] px-3 py-1 text-xs font-bold uppercase">{f.status}</span></div>
 <p className="mt-5 text-sm font-bold text-[#4b2b20]">Select judges</p>{judges.length===0?<p className="mt-2 text-sm text-[#78675c]">No active judges are available. Approve and activate judge accounts first.</p>:<div className="mt-3 grid gap-2 sm:grid-cols-2">{judges.map(j=><label key={j.id} className="flex items-center gap-3 rounded-xl bg-[#fffaf2] p-3 text-sm"><input type="checkbox" checked={(selected[f.id]??[]).includes(j.id)} onChange={e=>toggle(f.id,j.id,e.target.checked)}/><span>Judge account · {j.user_id.slice(0,8)}…</span></label>)}</div>}
 <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-[#78675c]">{(selected[f.id]??[]).length} judge(s) selected</p><button disabled={busy===f.id} onClick={()=>void save(f)} className="rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white disabled:opacity-40">{busy===f.id?"Saving…":"Save assignments"}</button></div>
 </article>)}</section></>}</div></main>;
}
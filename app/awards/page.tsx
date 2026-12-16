"use client";

import Link from "next/link";
import {useEffect,useState} from "react";
import {getSupabaseBrowserClient} from "@/lib/supabase/client";
type Award={id:string;title:string;description:string|null;status:"open"|"closed"|"announced";award_type:"official_judged"|"peoples_choice";opens_at:string|null;closes_at:string|null;announced_at:string|null;season_id:string|null};
type Model={id:string;public_name:string;country:string|null};
type OwnVote={award_id:string;nominee_model_id:string};
export default function AwardsPage(){
 const [awards,setAwards]=useState<Award[]>([]),[models,setModels]=useState<Model[]>([]),[ownVotes,setOwnVotes]=useState<OwnVote[]>([]);
 const [userId,setUserId]=useState<string|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[busyAward,setBusyAward]=useState<string|null>(null),[notice,setNotice]=useState("");
 useEffect(()=>{let active=true;async function load(){try{
  const db=getSupabaseBrowserClient(),{data:auth}=await db.auth.getUser();const uid=auth.user?.id??null;
  const {data,error:e}=await db.from("awards").select("id,title,description,status,award_type,opens_at,closes_at,announced_at,season_id").in("status",["open","closed","announced"]).order("created_at",{ascending:false});if(e)throw e;
  const rows=(data??[]) as Award[];if(active){setUserId(uid);setAwards(rows);}
  if(rows.some(a=>a.award_type==="peoples_choice"&&a.status==="open")){
   const {data:nominees,error:me}=await db.from("models").select("id,public_name,country").eq("status","approved").eq("is_public",true).not("eligibility_verified_at","is",null).order("public_name");if(me)throw me;if(active)setModels((nominees??[]) as Model[]);
  }
  if(uid&&rows.length){const {data:v,error:ve}=await db.from("award_votes").select("award_id,nominee_model_id").in("award_id",rows.map(a=>a.id));if(ve)throw ve;if(active)setOwnVotes((v??[]) as OwnVote[]);}
 }catch(e){if(active)setError(e instanceof Error?e.message:"Unable to load awards.");}finally{if(active)setLoading(false);}}void load();return()=>{active=false;};},[]);
 async function castVote(awardId:string,modelId:string){if(!userId){setNotice("Please sign in to vote.");return;}setBusyAward(awardId);setError("");setNotice("");try{
  const {error:e}=await getSupabaseBrowserClient().from("award_votes").insert({award_id:awardId,voter_id:userId,nominee_model_id:modelId});if(e)throw e;
  setOwnVotes(v=>[...v,{award_id:awardId,nominee_model_id:modelId}]);setNotice("Your People’s Choice vote has been recorded. You may vote only once in this award.");
 }catch(e){setError(e instanceof Error?e.message:"Your vote could not be recorded. Check that voting is open and that you have not already voted.");}finally{setBusyAward(null);}}
 const isVotingOpen=(a:Award)=>a.status==="open"&&(!a.opens_at||new Date(a.opens_at)<=new Date())&&(!a.closes_at||new Date(a.closes_at)>new Date());
 return <main className="min-h-screen bg-[#fffaf2] px-4 py-12 text-[#211a17] sm:px-6"><div className="mx-auto max-w-5xl">
 <Link href="/" className="text-xs font-black tracking-[0.22em] text-[#a56d20]">LOVIST RECORDS · LRML</Link>
 <p className="mt-8 text-xs font-bold tracking-[0.2em] text-[#d87925]">RECOGNISING EXCELLENCE</p><h1 className="mt-2 text-4xl font-black text-[#4b2b20]">League Awards</h1><p className="mt-4 max-w-2xl text-sm leading-7 text-[#78675c]">People’s Choice is decided by one vote per signed-in account. All other awards are determined through official judging and competition results.</p>
 {loading&&<p className="mt-8 text-sm text-[#78675c]">Loading awards…</p>}{error&&<p role="alert" className="mt-8 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
 {!loading&&awards.length===0&&<section className="mt-9 rounded-2xl border border-dashed border-[#d8c8b5] bg-white p-10 text-center"><h2 className="text-xl font-extrabold text-[#4b2b20]">Awards will be announced here</h2><p className="mt-2 text-sm text-[#78675c]">There are no public awards to display yet.</p></section>}
 {!loading&&awards.length>0&&<div className="mt-9 grid gap-5">{awards.map(a=>{const voting=isVotingOpen(a)&&a.award_type==="peoples_choice";const myVote=ownVotes.find(v=>v.award_id===a.id);return <article key={a.id} className="rounded-2xl border border-[#eadfcf] bg-white p-6"><div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs font-black uppercase tracking-wide text-[#a56d20]">{a.status==="announced"?"Winner announced":a.status==="closed"?"Voting closed":voting?"Voting open":"Open"}</span><span className="rounded-full bg-[#f5ead7] px-3 py-1 text-xs font-bold text-[#70452d]">{a.award_type==="peoples_choice"?"People’s Choice":"Official award"}</span></div><h2 className="mt-3 text-xl font-black text-[#4b2b20]">{a.title}</h2>{a.description&&<p className="mt-3 text-sm leading-6 text-[#78675c]">{a.description}</p>}
 {a.award_type==="official_judged"&&<p className="mt-4 text-sm text-[#78675c]">This award is determined by official competition results and judging. Public votes do not apply.</p>}
 {a.award_type==="peoples_choice"&&<div className="mt-5"><p className="text-sm font-bold text-[#4b2b20]">{myVote?"Your vote has been recorded.":voting?"Choose one eligible model. You can vote once.":"Voting is not currently open."}</p>{voting&&<>{!userId?<p className="mt-3 text-sm text-[#78675c]"><Link className="font-bold text-[#a56d20] underline" href="/register/">Sign in or create an LRML account</Link> to vote.</p>:models.length===0?<p className="mt-3 text-sm text-[#78675c]">There are no eligible public nominees yet.</p>:<div className="mt-4 grid gap-3 sm:grid-cols-2">{models.map(m=><div key={m.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#eadfcf] p-4"><div><p className="font-bold text-[#4b2b20]">{m.public_name}</p>{m.country&&<p className="mt-1 text-xs text-[#78675c]">{m.country}</p>}</div><button disabled={!!myVote||busyAward===a.id} onClick={()=>void castVote(a.id,m.id)} className="shrink-0 rounded-lg bg-[#4b2b20] px-4 py-2 text-xs font-bold text-white disabled:opacity-40">{busyAward===a.id?"Saving…":myVote?"Voted":"Vote"}</button></div>)}</div>}</>}</div>}
 {a.status==="announced"&&a.announced_at&&<p className="mt-4 text-xs text-[#78675c]">Announced {new Date(a.announced_at).toLocaleDateString()}</p>}{a.status==="open"&&a.closes_at&&<p className="mt-4 text-xs text-[#78675c]">Closes {new Date(a.closes_at).toLocaleString()}</p>}</article>;})}</div>}
 </div></main>;
}

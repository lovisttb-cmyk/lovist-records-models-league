"use client";

import Link from "next/link";
import {useEffect,useState} from "react";
import {getSupabaseBrowserClient} from "@/lib/supabase/client";

type Award={id:string;title:string;description:string|null;award_type:"official_judged"|"peoples_choice";status:"open"|"closed"|"announced";opens_at:string|null;closes_at:string|null;announced_at:string|null;season_id:string|null};
type Model={id:string;public_name:string};
type Result={nominee_model_id:string;nominee_name:string;vote_count:number};
type Winner={model_id:string;model_name:string;metric_key:string;score:number|null;vote_count:number|null;selection_note:string|null};
export default function AwardsPage(){
 const [awards,setAwards]=useState<Award[]>([]),[models,setModels]=useState<Model[]>([]);
 const [votes,setVotes]=useState<Record<string,string>>({}),[results,setResults]=useState<Record<string,Result[]>>({}),[winners,setWinners]=useState<Record<string,Winner>>({});
 const [userId,setUserId]=useState<string|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState<string|null>(null);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 useEffect(()=>{let active=true;async function load(){
  try{
   const db=getSupabaseBrowserClient();
   const [{data:awardRows,error:awardError},{data:userData}]=await Promise.all([
    db.from("awards").select("id,title,description,award_type,status,opens_at,closes_at,announced_at,season_id").in("status",["open","closed","announced"]).order("created_at",{ascending:false}),
    db.auth.getUser()
   ]);
   if(awardError)throw awardError;
   const list=(awardRows??[]) as Award[];if(!active)return;setAwards(list);
   const announcedIds=list.filter(a=>a.status==="announced").map(a=>a.id);
   if(announcedIds.length){
    const {data:resultRows,error:resultError}=await db.from("award_results").select("award_id,model_id,metric_key,score,vote_count,selection_note").in("award_id",announcedIds);
    if(resultError)throw resultError;
    const modelIds=[...new Set((resultRows??[]).map(r=>r.model_id))];
    const {data:resultModels,error:modelError}=modelIds.length?await db.from("models").select("id,public_name").in("id",modelIds):{data:[],error:null};
    if(modelError)throw modelError;
    const names=new Map((resultModels??[]).map(m=>[m.id,m.public_name]));
    const mapped:Record<string,Winner>={};
    for(const r of resultRows??[])mapped[r.award_id]={model_id:r.model_id,model_name:names.get(r.model_id)??"LRML Model",metric_key:r.metric_key,score:r.score===null?null:Number(r.score),vote_count:r.vote_count===null?null:Number(r.vote_count),selection_note:r.selection_note};
    if(active)setWinners(mapped);
   }
   const uid=userData.user?.id??null;setUserId(uid);
   const choice=list.filter(a=>a.award_type==="peoples_choice"),ids=choice.map(a=>a.id);
   if(choice.length){
    const {data,error:e}=await db.from("models").select("id,public_name").eq("status","approved").eq("is_public",true).not("eligibility_verified_at","is",null).order("public_name");
    if(e)throw e;if(active)setModels((data??[]) as Model[]);
   }
   if(uid&&ids.length){
    const {data,error:e}=await db.from("award_votes").select("award_id,nominee_model_id").eq("voter_id",uid).in("award_id",ids);
    if(e)throw e;if(active){const mine:Record<string,string>={};for(const v of data??[])mine[v.award_id]=v.nominee_model_id;setVotes(mine);}
   }
   const closed=choice.filter(a=>a.status==="closed"||a.status==="announced");
   const totals=await Promise.all(closed.map(async a=>{const {data,error:e}=await db.from("award_vote_totals").select("nominee_model_id,vote_count").eq("award_id",a.id).order("vote_count",{ascending:false});if(e)throw e;const names=new Map((models).map(m=>[m.id,m.public_name]));return [a.id,(data??[]).map(row=>({...row,nominee_name:names.get(row.nominee_model_id)??"Model"})) as Result[]] as const;}));
   if(active)setResults(Object.fromEntries(totals));
  }catch(e){if(active)setError(e instanceof Error?e.message:"Unable to load awards.");}
  finally{if(active)setLoading(false);}
 }void load();return()=>{active=false;};},[]);
 async function castVote(award:Award,model:Model){
  if(!userId){setNotice("Sign in to your LRML account to cast one vote.");return;}
  if(votes[award.id])return;
  setBusy(award.id);setError("");setNotice("");
  try{
   const {error:e}=await getSupabaseBrowserClient().from("award_votes").insert({award_id:award.id,voter_id:userId,nominee_model_id:model.id});
   if(e)throw e;setVotes(current=>({...current,[award.id]:model.id}));setNotice("Your vote has been recorded.");
  }catch(e){setError(e instanceof Error?e.message:"Your vote could not be recorded. You may already have voted.");}
  finally{setBusy(null);}
 }
 return <main className="min-h-screen bg-[#081426] px-4 py-12 text-[#eaf2fc] sm:px-6"><div className="mx-auto max-w-5xl">
 <Link href="/" className="text-xs font-black tracking-[0.22em] text-[#ffb52e]">LOVIST RECORDS · LRML</Link>
 <p className="mt-8 text-xs font-bold tracking-[0.2em] text-[#00d9ff]">RECOGNISING EXCELLENCE</p><h1 className="mt-2 text-4xl font-black text-[#eaf2fc]">League Awards</h1>
 <p className="mt-4 max-w-2xl text-sm leading-7 text-[#a9bfd8]">People’s Choice is decided by public voting. All other awards—including Model of the Year, Best Runway Model, Most Photogenic and Best Commercial Model—are decided through official judging and competition results.</p>
 <div className="mt-7 overflow-hidden rounded-2xl border border-[#24415f]"><img src="/lrml-fashion-editorial.svg" alt="LRML fashion editorial illustration for league awards" className="max-h-[300px] w-full object-cover object-center" /></div>
 {loading&&<p className="mt-8 text-sm text-[#a9bfd8]">Loading awards…</p>}
 {error&&<p role="alert" className="mt-8 rounded-xl border border-[#805f35] bg-[#10233d] p-5 text-sm text-[#ffb52e]">{error}</p>}
 {notice&&<p role="status" className="mt-5 rounded-xl border border-[#24415f] bg-[#10233d] p-4 text-sm text-[#eaf2fc]">{notice}</p>}
 {!loading&&!error&&awards.length===0&&<section className="mt-9 rounded-2xl border border-dashed border-[#355675] bg-[#10233d] p-10 text-center"><h2 className="text-xl font-extrabold text-[#eaf2fc]">Awards will be announced here</h2><p className="mt-2 text-sm text-[#a9bfd8]">There are no public awards to display yet.</p></section>}
 {!loading&&!error&&awards.length>0&&<div className="mt-9 space-y-5">{awards.map(a=><article key={a.id} className="rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
  <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs font-black uppercase tracking-wide text-[#ffb52e]">{a.award_type==="peoples_choice"?"People’s Choice · Public vote":"Officially judged award"}</span><span className="rounded-full bg-[#173553] px-3 py-1 text-xs font-black uppercase text-[#ffb52e]">{a.status==="announced"?"Winner announced":a.status}</span></div>
  <h2 className="mt-3 text-xl font-black text-[#eaf2fc]">{a.title}</h2>{a.description&&<p className="mt-3 text-sm leading-6 text-[#a9bfd8]">{a.description}</p>}
  {a.award_type==="official_judged"&&<p className="mt-4 text-sm font-semibold text-[#ffb52e]">Winner determined by official competition results and judging. Public voting is not available for this award.</p>}
  {a.status==="announced"&&winners[a.id]&&<section className="mt-5 rounded-xl border border-[#24415f] bg-[#081426] p-5"><p className="text-xs font-black tracking-[0.18em] text-[#ffb52e]">OFFICIAL LRML WINNER</p><h3 className="mt-2 text-2xl font-black text-[#eaf2fc]">🏆 {winners[a.id].model_name}</h3><p className="mt-2 text-xs text-[#a9bfd8]">{winners[a.id].metric_key.replaceAll("_"," ")}{winners[a.id].score!==null?" · Score "+Number(winners[a.id].score).toFixed(2):winners[a.id].vote_count!==null?" · "+winners[a.id].vote_count+" votes":""}</p>{winners[a.id].selection_note&&<p className="mt-3 text-sm leading-6 text-[#a9bfd8]">{winners[a.id].selection_note}</p>}</section>}
  {a.award_type==="peoples_choice"&&a.status==="open"&&<section className="mt-5 border-t border-[#24415f] pt-5"><h3 className="font-extrabold text-[#eaf2fc]">Cast your vote</h3><p className="mt-1 text-xs leading-5 text-[#a9bfd8]">One vote per signed-in LRML account. Votes cannot be changed after submission.</p>
   {!userId&&<p className="mt-3 text-sm text-[#a9bfd8]">Please <Link href="/register/" className="font-bold text-[#ffb52e] underline">sign in</Link> before voting.</p>}
   <div className="mt-4 grid gap-3 sm:grid-cols-2">{models.map(m=><div key={m.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#24415f] p-4"><span className="text-sm font-bold text-[#eaf2fc]">{m.public_name}</span>{votes[a.id]===m.id?<span className="text-xs font-black text-[#ffb52e]">Your vote</span>:<button disabled={!!votes[a.id]||busy===a.id||!userId} onClick={()=>void castVote(a,m)} className="rounded-lg bg-[#10233d] px-3 py-2 text-xs font-bold text-white disabled:opacity-40">{busy===a.id?"Submitting…":"Vote"}</button>}</div>)}</div>
   {models.length===0&&<p className="mt-3 text-sm text-[#a9bfd8]">No eligible public models are currently available for voting.</p>}
  </section>}
  {a.award_type==="peoples_choice"&&(a.status==="closed"||a.status==="announced")&&<section className="mt-5 border-t border-[#24415f] pt-5"><h3 className="font-extrabold text-[#eaf2fc]">Final voting results</h3><div className="mt-3 space-y-2">{(results[a.id]??[]).map((r,i)=><div key={r.nominee_model_id} className="flex items-center justify-between rounded-lg bg-[#081426] px-4 py-3"><span className="text-sm font-semibold text-[#eaf2fc]">{i===0?"🏆 ":""}{r.nominee_name}</span><span className="text-sm font-black tabular-nums text-[#ffb52e]">{r.vote_count} {r.vote_count===1?"vote":"votes"}</span></div>)}{!results[a.id]?.length&&<p className="text-sm text-[#a9bfd8]">No eligible votes were recorded.</p>}</div></section>}
  {a.status==="announced"&&a.announced_at&&<p className="mt-4 text-xs text-[#a9bfd8]">Announced {new Date(a.announced_at).toLocaleDateString()}</p>}
  {a.status==="open"&&a.closes_at&&<p className="mt-4 text-xs text-[#a9bfd8]">Voting closes {new Date(a.closes_at).toLocaleString()}</p>}
 </article>)}</div>}
 </div></main>;
}

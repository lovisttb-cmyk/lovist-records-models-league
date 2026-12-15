"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Award={id:string;season_id:string|null;title:string;award_type:"official_judged"|"peoples_choice";status:string};
type Score={season_id:string;model_id:string;public_name:string;gender_category:string|null;weighted_score:number;runway_avg:number;photogenic_avg:number;commercial_avg:number;creativity_avg:number;is_final:boolean};
type Season={id:string;starts_at:string|null;created_at:string};
type Candidate={id:string;name:string;score:number|null;votes:number|null;gender:string|null};
type Result={award_id:string;model_id:string;metric_key:string;score:number|null;vote_count:number|null;selection_note:string|null};
type Metric="model_of_year"|"best_male_model"|"best_female_model"|"best_runway"|"most_photogenic"|"best_commercial"|"best_creative"|"most_improved"|"peoples_choice";
const metrics:{value:Metric;label:string}[]=[
{value:"model_of_year",label:"Model of the Year — highest final weighted score"},
{value:"best_male_model",label:"Best Male Model — highest final weighted score"},
{value:"best_female_model",label:"Best Female Model — highest final weighted score"},
{value:"best_runway",label:"Best Runway Model — highest Runway average"},
{value:"most_photogenic",label:"Most Photogenic — highest Photogenic / Posing average"},
{value:"best_commercial",label:"Best Commercial Model — highest Commercial Modelling average"},
{value:"best_creative",label:"Best Creative Model — highest Creativity average"},
{value:"most_improved",label:"Most Improved Model — greatest gain vs previous comparable season"},
{value:"peoples_choice",label:"People’s Choice — highest public vote total"}
];
const inputClass="mt-2 w-full rounded-xl border border-[#dfd2c2] bg-white px-4 py-3 text-sm text-[#35271f]";
export default function AwardResultsPage(){
const [loading,setLoading]=useState(true),[authorized,setAuthorized]=useState(false),[busy,setBusy]=useState(false);
const [awards,setAwards]=useState<Award[]>([]),[awardId,setAwardId]=useState(""),[metric,setMetric]=useState<Metric>("model_of_year");
const [candidates,setCandidates]=useState<Candidate[]>([]),[modelId,setModelId]=useState(""),[note,setNote]=useState("");
const [current,setCurrent]=useState<Result|null>(null),[currentName,setCurrentName]=useState("");
const [error,setError]=useState(""),[notice,setNotice]=useState("");
const selected=awards.find(a=>a.id===awardId)??null;
const allowedMetrics=useMemo(()=>metrics.filter(m=>selected?.award_type==="peoples_choice"?m.value==="peoples_choice":m.value!=="peoples_choice"),[selected]);
const loadAwards=useCallback(async()=>{
const db=getSupabaseBrowserClient();const {data:user,error:userError}=await db.auth.getUser();if(userError)throw userError;
if(!user.user){setAuthorized(false);return;}
const {data:profile,error:profileError}=await db.from("profiles").select("account_role").eq("id",user.user.id).maybeSingle();
if(profileError)throw profileError;const ok=profile?.account_role==="commissioner";setAuthorized(ok);if(!ok)return;
const {data,error}=await db.from("awards").select("id,season_id,title,award_type,status").eq("status","closed").order("created_at",{ascending:false});
if(error)throw error;setAwards((data??[]) as Award[]);if(data?.length)setAwardId(old=>data.some(a=>a.id===old)?old:data[0].id);
},[]);
useEffect(()=>{let active=true;void(async()=>{try{await loadAwards();}catch(e){if(active)setError(e instanceof Error?e.message:"Unable to load awards.");}finally{if(active)setLoading(false);}})();return()=>{active=false;};},[loadAwards]);
useEffect(()=>{
if(!authorized||!selected)return;let active=true;
void(async()=>{
setError("");setCandidates([]);setModelId("");setCurrent(null);setCurrentName("");
try{
const db=getSupabaseBrowserClient();const {data:existing,error:resultError}=await db.from("award_results").select("award_id,model_id,metric_key,score,vote_count,selection_note").eq("award_id",selected.id).maybeSingle();
if(resultError)throw resultError;
if(existing){const {data:model,error:modelError}=await db.from("models").select("public_name").eq("id",existing.model_id).maybeSingle();if(modelError)throw modelError;if(active){setCurrent(existing as Result);setCurrentName(model?.public_name??"Selected model");setMetric(existing.metric_key as Metric);setNote(existing.selection_note??"");}}
else if(active){setMetric(selected.award_type==="peoples_choice"?"peoples_choice":"model_of_year");setNote("");}
if(selected.award_type==="peoples_choice"){
const {data:totals,error:e}=await db.from("award_vote_totals").select("nominee_model_id,vote_count").eq("award_id",selected.id).order("vote_count",{ascending:false});if(e)throw e;
const ids=(totals??[]).map(t=>t.nominee_model_id);
if(ids.length){const {data:models,error:me}=await db.from("models").select("id,public_name,gender_category").in("id",ids);if(me)throw me;const map=new Map((models??[]).map(m=>[m.id,m]));if(active)setCandidates((totals??[]).map(t=>({id:t.nominee_model_id,name:map.get(t.nominee_model_id)?.public_name??"Model",score:null,votes:Number(t.vote_count),gender:map.get(t.nominee_model_id)?.gender_category??null})));}
}else if(selected.season_id){
if(metric==="most_improved"){
const [scoreResult,seasonResult]=await Promise.all([
db.from("lrml_final_model_judging_scores").select("season_id,model_id,public_name,gender_category,weighted_score,is_final").eq("is_final",true),
db.from("seasons").select("id,starts_at,created_at")
]);
if(scoreResult.error)throw scoreResult.error;if(seasonResult.error)throw seasonResult.error;
const order=new Map((seasonResult.data??[]).map((s:Season)=>[s.id,new Date(s.starts_at??s.created_at).getTime()]));
const byModel=new Map<string,Score[]>();
for(const row of (scoreResult.data??[]) as Score[]){const list=byModel.get(row.model_id)??[];list.push(row);byModel.set(row.model_id,list);}
const improvements:Candidate[]=[];
for(const [id,list] of byModel){
list.sort((a,b)=>(order.get(a.season_id)??0)-(order.get(b.season_id)??0));
const index=list.findIndex(row=>row.season_id===selected.season_id);
if(index>0){const current=list[index];const previous=list[index-1];const gain=Number(current.weighted_score)-Number(previous.weighted_score);if(gain>0)improvements.push({id,name:current.public_name,score:gain,votes:null,gender:current.gender_category});}
}
improvements.sort((a,b)=>(b.score??-Infinity)-(a.score??-Infinity));
if(active)setCandidates(improvements);
}else{
const {data:scores,error:e}=await db.from("lrml_final_model_judging_scores").select("model_id,public_name,gender_category,weighted_score,runway_avg,photogenic_avg,commercial_avg,creativity_avg,is_final").eq("season_id",selected.season_id).eq("is_final",true);if(e)throw e;
const key=metric==="best_runway"?"runway_avg":metric==="most_photogenic"?"photogenic_avg":metric==="best_commercial"?"commercial_avg":metric==="best_creative"?"creativity_avg":"weighted_score";
const list=(scores??[]).filter(s=>metric!=="best_male_model"||String(s.gender_category??"").toLowerCase()==="male").filter(s=>metric!=="best_female_model"||String(s.gender_category??"").toLowerCase()==="female").map(s=>({id:s.model_id,name:s.public_name,score:Number(s[key]),votes:null,gender:s.gender_category})).sort((a,b)=>(b.score??-1)-(a.score??-1));
if(active)setCandidates(list);
}
}
}catch(e){if(active)setError(e instanceof Error?e.message:"Unable to load award candidates.");}
})();return()=>{active=false;};
},[authorized,selected?.id,selected?.season_id,selected?.award_type,metric]);
useEffect(()=>{if(candidates.length&&!candidates.some(c=>c.id===modelId))setModelId(candidates[0].id);},[candidates,modelId]);
async function saveWinner(){
if(!selected||!modelId)return;setBusy(true);setError("");setNotice("");
try{

const {error}=await getSupabaseBrowserClient().rpc("lrml_select_award_winner",{p_award_id:selected.id,p_model_id:modelId,p_metric_key:metric,p_selection_note:note.trim()||null});if(error)throw error;
const chosen=candidates.find(c=>c.id===modelId);setCurrent({award_id:selected.id,model_id:modelId,metric_key:metric,score:chosen?.score??null,vote_count:chosen?.votes??null,selection_note:note.trim()||null});setCurrentName(chosen?.name??"Selected model");setNotice("Award winner saved. Return to Awards administration to announce it.");await loadAwards();
}catch(e){setError(e instanceof Error?e.message:"Could not save award winner.");}finally{setBusy(false);}
}
const metricDescription=metric==="most_improved"?"This compares each model’s final weighted score with that model’s preceding season that also has a final score. Only positive improvement qualifies; the greatest gain ranks highest and tied improvements block announcement.":metric==="peoples_choice"?"Only the unique highest public vote total can be selected. Ties block announcement.":"Only models with a Final judging score are eligible. The database validates the score and award metric.";
return <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6 lg:px-8"><div className="mx-auto max-w-5xl">
<Link href="/admin/awards/" className="text-xs font-black tracking-[0.2em] text-[#a56d20]">LOVIST RECORDS · AWARDS ADMINISTRATION</Link>
<p className="mt-8 text-xs font-bold tracking-[0.2em] text-[#d87925]">OFFICIAL WINNER SELECTION</p><h1 className="mt-2 text-3xl font-black text-[#4b2b20] sm:text-4xl">Award results</h1>
<p className="mt-3 max-w-3xl text-sm leading-6 text-[#78675c]">Select a winner only after the award is closed. Official judged awards use final judging metrics; People’s Choice uses the unique highest public vote total. Most Improved compares final weighted scores across consecutive completed seasons.</p>
{loading?<p className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8">Verifying Commissioner access…</p>:!authorized?<section className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8"><h2 className="font-extrabold text-[#4b2b20]">Commissioner access required</h2><Link href="/register/" className="mt-4 inline-flex rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white">Sign in to LRML</Link></section>:<>
{error&&<p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
<section className="mt-7 rounded-2xl border border-[#eadfcf] bg-white p-6 sm:p-8">
<label className="block text-xs font-bold tracking-wide text-[#78675c]">CLOSED AWARD<select value={awardId} onChange={e=>setAwardId(e.target.value)} className={inputClass}><option value="">Select an award</option>{awards.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label>
{!awards.length&&<p className="mt-4 text-sm text-[#78675c]">No closed awards are ready for winner selection.</p>}
{selected&&<>
<label className="mt-5 block text-xs font-bold tracking-wide text-[#78675c]">WINNER SELECTION RULE<select value={metric} onChange={e=>setMetric(e.target.value as Metric)} className={inputClass}>{allowedMetrics.map(m=><option key={m.value} value={m.value}>{m.label}</option>)}</select></label>
<p className="mt-3 text-sm leading-6 text-[#78675c]">{metricDescription}</p>
<label className="mt-5 block text-xs font-bold tracking-wide text-[#78675c]">ELIGIBLE MODEL<select value={modelId} onChange={e=>setModelId(e.target.value)} className={inputClass}><option value="">Select model</option>{candidates.map(c=><option key={c.id} value={c.id}>{c.name}{c.score!==null?" — "+c.score.toFixed(2):c.votes!==null?" — "+c.votes+" votes":c.gender?" — "+c.gender:""}</option>)}</select></label>
<label className="mt-5 block text-xs font-bold tracking-wide text-[#78675c]">COMMISSIONER NOTE {metric==="most_improved"?"(REQUIRED)":"(OPTIONAL)"}<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={2000} rows={3} className={inputClass} placeholder="Record the rationale or supporting note."/></label>
<div className="mt-6 flex flex-wrap items-center gap-3"><button disabled={busy||!modelId} onClick={()=>void saveWinner()} className="rounded-xl bg-[#4b2b20] px-6 py-3 text-sm font-bold text-white disabled:opacity-40">{busy?"Saving…":current?"Update selected winner":"Save selected winner"}</button><span className="text-xs text-[#78675c]">{candidates.length} eligible candidate{candidates.length===1?"":"s"}</span></div>
{current&&<div className="mt-6 rounded-xl border border-[#eadfcf] bg-[#fffaf2] p-4"><p className="text-xs font-black tracking-wide text-[#a56d20]">CURRENTLY SAVED WINNER</p><p className="mt-2 text-lg font-black text-[#4b2b20]">{currentName}</p><p className="mt-1 text-sm text-[#78675c]">{metrics.find(m=>m.value===current.metric_key)?.label??current.metric_key}{current.score!==null?" · Score "+Number(current.score).toFixed(2):current.vote_count!==null?" · "+current.vote_count+" votes":""}</p></div>}
</>}
</section><p className="mt-5 text-xs leading-5 text-[#78675c]">Saving a winner does not publish it. Return to Awards administration and use “Announce award” after review. The database blocks announcement if no winner has been saved.</p>
</>}
</div></main>;
}
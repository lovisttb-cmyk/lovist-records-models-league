"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Season = { id: string; name: string; status: string };
type Division = { id: number; name: string; sort_order: number };
type Standing = {
  id: string; season_id: string; division_id: number; model_id: string;
  played: number; wins: number; draws: number; losses: number; points: number;
  score_for: number; score_against: number;
  models: { public_name: string } | null;
  divisions: { id: number; name: string; sort_order: number } | null;
};
type Movement = { model_id: string; model_name: string; from: string; to: string; type: "promotion" | "relegation"; division_order: number; rank: number };
const fieldClass = "mt-2 w-full rounded-xl border border-[#dfd2c2] bg-white px-4 py-3 text-sm text-[#35271f] outline-none focus:border-[#d18a28]";

function compare(a: Standing, b: Standing) {
  return Number(b.points)-Number(a.points)
    || (Number(b.score_for)-Number(b.score_against))-(Number(a.score_for)-Number(a.score_against))
    || Number(b.score_for)-Number(a.score_for);
}
function sameTie(a: Standing, b: Standing) {
  return Number(a.points)===Number(b.points)
    && (Number(a.score_for)-Number(a.score_against))===(Number(b.score_for)-Number(b.score_against))
    && Number(a.score_for)===Number(b.score_for);
}

export default function CommissionerPromotionsPage() {
  const [loading,setLoading]=useState(true);
  const [authorized,setAuthorized]=useState(false);
  const [sourceSeasons,setSourceSeasons]=useState<Season[]>([]);
  const [nextSeasons,setNextSeasons]=useState<Season[]>([]);
  const [divisions,setDivisions]=useState<Division[]>([]);
  const [sourceId,setSourceId]=useState("");
  const [nextId,setNextId]=useState("");
  const [standings,setStandings]=useState<Standing[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const supabase=getSupabaseBrowserClient();
      const {data:authData,error:authError}=await supabase.auth.getUser();
      if(authError)throw authError;
      if(!authData.user){setAuthorized(false);return;}
      const {data:profile,error:profileError}=await supabase.from("profiles").select("account_role").eq("id",authData.user.id).maybeSingle();
      if(profileError)throw profileError;
      const allowed=profile?.account_role==="commissioner";setAuthorized(allowed);
      if(!allowed)return;
      const [src,nxt,div]=await Promise.all([
        supabase.from("seasons").select("id,name,status").eq("status","completed").order("created_at",{ascending:false}),
        supabase.from("seasons").select("id,name,status").in("status",["draft","registration"]).order("created_at",{ascending:false}),
        supabase.from("divisions").select("id,name,sort_order").order("sort_order")
      ]);
      if(src.error)throw src.error;if(nxt.error)throw nxt.error;if(div.error)throw div.error;
      const sources=(src.data??[]) as Season[], next=(nxt.data??[]) as Season[];
      setSourceSeasons(sources);setNextSeasons(next);setDivisions((div.data??[]) as Division[]);
      setSourceId(current=>sources.some(s=>s.id===current)?current:sources[0]?.id??"");
      setNextId(current=>next.some(s=>s.id===current)?current:next[0]?.id??"");
    }catch(cause){setError(cause instanceof Error?cause.message:"Unable to load promotion administration.");}
    finally{setLoading(false);}
  },[]);

  const loadStandings=useCallback(async(id:string)=>{
    if(!id){setStandings([]);return;}
    const {data,error:queryError}=await getSupabaseBrowserClient().from("league_standings")
      .select("id,season_id,division_id,model_id,played,wins,draws,losses,points,score_for,score_against,models(public_name),divisions(id,name,sort_order)")
      .eq("season_id",id);
    if(queryError)throw queryError;
    setStandings((data??[]) as unknown as Standing[]);
  },[]);

  useEffect(()=>{void load();},[load]);
  useEffect(()=>{if(authorized&&sourceId)void loadStandings(sourceId).catch(c=>setError(c instanceof Error?c.message:"Unable to load final standings."));else setStandings([]);},[authorized,sourceId,loadStandings]);

  const preview=useMemo(()=>{
    const movements:Movement[]=[];
    let cutoffTie=false;
    for(const division of divisions){
      const rows=standings.filter(s=>s.division_id===division.id).sort(compare);
      if(rows.length!==10)continue;
      if(division.sort_order>1){
        if(sameTie(rows[1],rows[2]))cutoffTie=true;
        rows.slice(0,2).forEach((r,i)=>movements.push({model_id:r.model_id,model_name:r.models?.public_name??"Model",from:division.name,to:divisions.find(d=>d.sort_order===division.sort_order-1)?.name??"Higher division",type:"promotion",division_order:division.sort_order,rank:i+1}));
      }
      if(division.sort_order<6){
        if(sameTie(rows[7],rows[8]))cutoffTie=true;
        rows.slice(8,10).forEach((r,i)=>movements.push({model_id:r.model_id,model_name:r.models?.public_name??"Model",from:division.name,to:divisions.find(d=>d.sort_order===division.sort_order+1)?.name??"Lower division",type:"relegation",division_order:division.sort_order,rank:i+9}));
      }
    }
    return {movements,cutoffTie,complete:standings.length===60&&divisions.length===6&&movements.length===20};
  },[divisions,standings]);

  async function confirm(){
    setBusy(true);setError("");setNotice("");
    try{
      const {data,error:rpcError}=await getSupabaseBrowserClient().rpc("lrml_confirm_season_movements",{p_source_season_id:sourceId,p_next_season_id:nextId});
      if(rpcError)throw rpcError;
      const result=data as {movements_confirmed:number;next_season_memberships_created:number};
      setNotice(`Confirmed ${result.movements_confirmed} movements and created ${result.next_season_memberships_created} next-season division placements. The Commissioner can review the new register under Division Assignments.`);
      await load();
    }catch(cause){setError(cause instanceof Error?cause.message:"Movements could not be confirmed.");}
    finally{setBusy(false);}
  }

  return <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6 lg:px-8"><div className="mx-auto max-w-6xl">
    <header className="border-b border-[#eadfcf] pb-6"><Link href="/admin/" className="text-xs font-black tracking-[0.2em] text-[#a56d20]">LOVIST RECORDS · COMMISSIONER DASHBOARD</Link><p className="mt-3 text-xs font-bold tracking-[0.2em] text-[#d87925]">COMPETITION MANAGEMENT</p><h1 className="mt-1 text-3xl font-black text-[#4b2b20] sm:text-4xl">Promotion & relegation</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-[#78675c]">Review the final division tables and confirm the movement of models into the next season. The database verifies season completion, all 540 completed fixtures and the full set of official results before applying changes.</p></header>
    {loading?<p className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8 text-[#78675c]">Verifying Commissioner access…</p>:!authorized?<section className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8"><h2 className="text-xl font-extrabold text-[#4b2b20]">Commissioner access required</h2><p className="mt-3 text-sm text-[#78675c]">Only the LRML Commissioner can confirm end-of-season movements.</p><Link href="/register/" className="mt-5 inline-flex rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white">Sign in to LRML</Link></section>:<>
      <section className="mt-8 grid gap-5 rounded-2xl border border-[#eadfcf] bg-white p-6 sm:grid-cols-2 sm:p-8">
        <label className="block text-xs font-bold tracking-wide text-[#78675c]">COMPLETED SOURCE SEASON<select value={sourceId} onChange={e=>setSourceId(e.target.value)} className={fieldClass}><option value="">Select completed season</option>{sourceSeasons.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="block text-xs font-bold tracking-wide text-[#78675c]">NEXT SEASON<select value={nextId} onChange={e=>setNextId(e.target.value)} className={fieldClass}><option value="">Select next season</option>{nextSeasons.filter(s=>s.id!==sourceId).map(s=><option key={s.id} value={s.id}>{s.name} · {s.status}</option>)}</select></label>
      </section>
      <section className="mt-7 rounded-2xl border border-[#eadfcf] bg-white p-6 sm:p-8">
        <h2 className="text-xl font-black text-[#4b2b20]">Movement rules</h2><ul className="mt-4 grid gap-2 text-sm leading-6 text-[#78675c] sm:grid-cols-2"><li>• Divisions 2–6: top two promoted.</li><li>• Divisions 1–5: bottom two relegated.</li><li>• Premier League champion stays in Division 1.</li><li>• Conference Division has no lower division.</li></ul><p className="mt-4 text-sm font-semibold text-[#70452d]">Ranking: points → score difference → scores for.</p>
      </section>
      <section className="mt-7 rounded-2xl border border-[#eadfcf] bg-white p-6 sm:p-8"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-black tracking-[0.18em] text-[#d18a25]">PROPOSED MOVEMENTS</p><h2 className="mt-1 text-2xl font-black text-[#4b2b20]">Season transition review</h2></div><span className="rounded-full bg-[#f5ead7] px-3 py-1 text-xs font-black text-[#70452d]">{preview.movements.length}/20 movements</span></div>
        {!sourceId?<p className="mt-5 text-sm text-[#78675c]">Select a completed source season to calculate movement candidates.</p>:standings.length===0?<p className="mt-5 text-sm text-[#78675c]">No final standings are available for this season yet.</p>:<div className="mt-5 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-[#4b2b20] text-[#fffaf2]"><tr><th className="px-4 py-3">Model</th><th className="px-4 py-3">From</th><th className="px-4 py-3">To</th><th className="px-4 py-3">Movement</th><th className="px-4 py-3">Finish rank</th></tr></thead><tbody>{preview.movements.map(m=><tr key={m.model_id} className="border-t border-[#f0e7da]"><td className="px-4 py-3 font-bold text-[#4b2b20]">{m.model_name}</td><td className="px-4 py-3">{m.from}</td><td className="px-4 py-3">{m.to}</td><td className="px-4 py-3 font-semibold">{m.type==="promotion"?"Promoted":"Relegated"}</td><td className="px-4 py-3">{m.rank}</td></tr>)}</tbody></table></div>}
        {preview.cutoffTie&&<p role="alert" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">A tie crosses a promotion or relegation cutoff. Confirmation is blocked until the tie is resolved under a separately approved tie-break procedure.</p>}
        {error&&<p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
        <button type="button" disabled={busy||!sourceId||!nextId||sourceId===nextId||!preview.complete||preview.cutoffTie} onClick={()=>void confirm()} className="mt-6 rounded-xl bg-[#4b2b20] px-6 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">{busy?"Confirming movements…":"Confirm movements & create next-season placements"}</button>
        <p className="mt-3 text-xs leading-5 text-[#78675c]">Confirmation is final for this source season. It records the 20 movements and creates all 60 division placements for the selected next season in one transaction. The next season must have no existing division assignments.</p>
      </section>
    </>}
  </div></main>;
}

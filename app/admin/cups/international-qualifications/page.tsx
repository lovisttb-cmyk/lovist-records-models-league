"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Run = { id: string; season_id: string; status: string; generated_at: string; seasons: { name: string } | null };
type Entry = { id: string; cup_type_slug: string; model_id: string; country_name_snapshot: string; continent_snapshot: string; models: { public_name: string; status: string; adult_eligibility_confirmed: boolean | null; eligibility_verified_at: string | null } | null };
const cupNames: Record<string,string> = {
  "models-nations-cup": "Model's Nations Cup",
  "models-intercontinental-cup": "Model's Intercontinental Cup",
  "models-world-cup": "Model's World Cup",
};

export default function InternationalQualificationsPage() {
  const [authorized,setAuthorized]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [runs,setRuns]=useState<Run[]>([]),[runId,setRunId]=useState(""),[entries,setEntries]=useState<Entry[]>([]);
  const [error,setError]=useState(""),[notice,setNotice]=useState("");

  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const db=getSupabaseBrowserClient();
      const {data:auth,error:authError}=await db.auth.getUser();if(authError)throw authError;
      if(!auth.user){setAuthorized(false);return;}
      const {data:profile,error:profileError}=await db.from("profiles").select("account_role").eq("id",auth.user.id).maybeSingle();if(profileError)throw profileError;
      const allowed=profile?.account_role==="commissioner";setAuthorized(allowed);if(!allowed)return;
      const {data,error:runError}=await db.from("cup_qualification_runs").select("id,season_id,status,generated_at,seasons(name)").eq("status","approved").order("generated_at",{ascending:false});if(runError)throw runError;
      const list=(data??[]) as unknown as Run[];setRuns(list);setRunId(current=>list.some(item=>item.id===current)?current:list[0]?.id??"");
    }catch(cause){setError(cause instanceof Error?cause.message:"Unable to load international qualification workspace.");}
    finally{setLoading(false);}
  },[]);
  const loadEntries=useCallback(async(id:string)=>{
    if(!id){setEntries([]);return;}
    const {data,error:queryError}=await getSupabaseBrowserClient().from("cup_international_qualification_entries")
      .select("id,cup_type_slug,model_id,country_name_snapshot,continent_snapshot,models(public_name,status,adult_eligibility_confirmed,eligibility_verified_at)")
      .eq("run_id",id).order("cup_type_slug").order("continent_snapshot").order("country_name_snapshot");
    if(queryError)throw queryError;setEntries((data??[]) as unknown as Entry[]);
  },[]);
  useEffect(()=>{void load();},[load]);
  useEffect(()=>{if(!authorized||!runId){setEntries([]);return;}void loadEntries(runId).catch(cause=>setError(cause instanceof Error?cause.message:"Unable to load international entries."));},[authorized,runId,loadEntries]);

  async function generate(){
    if(!runId)return;setBusy(true);setError("");setNotice("");
    try{
      const {data,error:rpcError}=await getSupabaseBrowserClient().rpc("lrml_generate_international_cup_qualifications",{p_run_id:runId});if(rpcError)throw rpcError;
      const result=data as {eligible_models:number;nations_cup_entries:number;nations_cup_country_groups:number;intercontinental_cup_entries:number;intercontinental_cup_continent_groups:number;world_cup_entries:number;world_cup_country_count:number;world_cup_continent_count:number};
      setNotice(`Generated ${result.eligible_models} eligible models across each international competition: Nations Cup ${result.nations_cup_entries} entries / ${result.nations_cup_country_groups} country groups; Intercontinental Cup ${result.intercontinental_cup_entries} entries / ${result.intercontinental_cup_continent_groups} geographic-continent groups; World Cup ${result.world_cup_entries} entries from ${result.world_cup_country_count} countries across ${result.world_cup_continent_count} continents.`);
      await loadEntries(runId);
    }catch(cause){setError(cause instanceof Error?cause.message:"International qualifications could not be generated.");}
    finally{setBusy(false);}
  }

  function exportSnapshot(){
    if(!entries.length)return;
    const quote=(value:string)=>"\"" + value.replace(/"/g,'""') + "\"";
    const rows=[
      ["Competition","Model","Country","Continent"],
      ...entries.map(entry=>[
        cupNames[entry.cup_type_slug]??entry.cup_type_slug,
        entry.models?.public_name??"Approved model",
        entry.country_name_snapshot,
        entry.continent_snapshot,
      ]),
    ];
    const csv="\uFEFF"+rows.map(row=>row.map(quote).join(",")).join("\r\n");
    const blob=new Blob([csv],{type:"text/csv;charset=utf-8;"});
    const url=URL.createObjectURL(blob);
    const anchor=document.createElement("a");
    anchor.href=url;
    anchor.download="lrml-international-qualification-snapshot.csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }


  function exportEligibilityReview(){
    if(!eligibilityReview.length)return;
    const quote=(value:string)=>"\"" + value.replace(/"/g,'""') + "\"";
    const rows=[
      ["Qualification entry ID","Model ID","Model","Competition","Country snapshot","Continent snapshot","Current status","Adult eligibility confirmed","Eligibility verified at","Review reasons"],
      ...eligibilityReview.map(entry=>{
        const reasons=[
          !entry.models ? "Model record unavailable" : "",
          entry.models && entry.models.status !== "approved" ? `Current status: ${entry.models.status}` : "",
          entry.models && entry.models.adult_eligibility_confirmed !== true ? "Adult eligibility not confirmed" : "",
          entry.models && !entry.models.eligibility_verified_at ? "Verification timestamp missing" : "",
        ].filter(Boolean);
        return [
          entry.id,
          entry.model_id,
          entry.models?.public_name??"Model record unavailable",
          cupNames[entry.cup_type_slug]??entry.cup_type_slug,
          entry.country_name_snapshot,
          entry.continent_snapshot,
          entry.models?.status??"Unavailable",
          entry.models?.adult_eligibility_confirmed===true?"Yes":entry.models?"No":"Unavailable",
          entry.models?.eligibility_verified_at??"",
          reasons.join("; "),
        ];
      }),
    ];
    const csv="\uFEFF"+rows.map(row=>row.map(quote).join(",")).join("\r\n");
    const blob=new Blob([csv],{type:"text/csv;charset=utf-8;"});
    const url=URL.createObjectURL(blob);
    const anchor=document.createElement("a");
    anchor.href=url;
    anchor.download="lrml-international-eligibility-review.csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  const eligibilityReview = entries.filter(entry =>
    !entry.models ||
    entry.models.status !== "approved" ||
    entry.models.adult_eligibility_confirmed !== true ||
    !entry.models.eligibility_verified_at
  );
  const eligibilityIssueCounts = {
    missingModel: eligibilityReview.filter(entry => !entry.models).length,
    notApproved: eligibilityReview.filter(entry => Boolean(entry.models && entry.models.status !== "approved")).length,
    adultUnconfirmed: eligibilityReview.filter(entry => Boolean(entry.models && entry.models.adult_eligibility_confirmed !== true)).length,
    missingTimestamp: eligibilityReview.filter(entry => Boolean(entry.models && !entry.models.eligibility_verified_at)).length,
  };

  const grouped=entries.reduce<Record<string,Entry[]>>((acc,item)=>{(acc[item.cup_type_slug]??=[]).push(item);return acc;},{});
  const groupCounts = (rows: Entry[], key: "country_name_snapshot" | "continent_snapshot") =>
    Object.entries(rows.reduce<Record<string, number>>((counts, row) => {
      counts[row[key]] = (counts[row[key]] ?? 0) + 1;
      return counts;
    }, {})).sort(([a], [b]) => a.localeCompare(b));

  return <main className="min-h-screen bg-[#081426] px-5 py-10 text-[#eaf2fc] sm:px-8"><div className="mx-auto max-w-6xl">
    <Link href="/admin/cups/" className="text-sm font-bold text-[#00d9ff]">← Cups management</Link>
    <p className="mt-8 text-xs font-black tracking-[.25em] text-[#ffb52e]">LRML · COMMISSIONER WORKSPACE</p>
    <h1 className="mt-3 text-4xl font-black">International cup qualification</h1>
    <p className="mt-4 max-w-3xl leading-7 text-[#a9bfd8]">Create auditable Nations Cup, Intercontinental Cup and World Cup entry snapshots from approved models with independently verified adult eligibility and active country mappings. This stage records group membership only; it does not draw groups, set group sizes, schedule fixtures or declare results.</p>
    {loading&&<p className="mt-8">Checking Commissioner access…</p>}
    {!loading&&!authorized&&<section className="mt-8 rounded-2xl border border-[#805f35] bg-[#10233d] p-6"><h2 className="font-bold text-[#ffb52e]">Commissioner access required.</h2><Link href="/register/" className="mt-3 inline-block text-sm text-[#00d9ff]">Sign in →</Link></section>}
    {authorized&&<>
      <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
        <label htmlFor="international-run" className="block text-sm font-bold">Approved season qualification snapshot</label>
        <select id="international-run" value={runId} onChange={event=>setRunId(event.target.value)} className="mt-3 w-full max-w-2xl rounded-xl border border-[#365575] bg-[#081426] px-4 py-3">
          <option value="">Select an approved snapshot</option>{runs.map(run=><option key={run.id} value={run.id}>{run.seasons?.name??run.season_id} · {new Date(run.generated_at).toLocaleString()}</option>)}
        </select>
        <button type="button" disabled={!runId||busy} onClick={()=>void generate()} className="mt-5 block rounded-full bg-[#00d9ff] px-6 py-3 text-sm font-black text-[#081426] disabled:opacity-50">{busy?"Generating…":"Generate international entries"}</button>\n        <button type="button" disabled={!entries.length} onClick={exportSnapshot} className="mt-3 block rounded-full border border-[#00d9ff]/60 px-6 py-3 text-sm font-bold text-[#9eeeff] disabled:opacity-40">Export selected snapshot as CSV</button>
        <p className="mt-3 text-xs leading-5 text-[#8ca9c8]">Every approved, adult-eligibility-verified model must have an exact active country mapping. If any eligible model is unmapped, generation is blocked so no one is silently excluded. Populate and review the <Link href="/admin/cups/international-countries/" className="text-[#00d9ff] underline">country registry</Link> and model profiles first.</p>
      </section>
      {error&&<p role="alert" className="mt-5 rounded-xl border border-red-500/40 p-4 text-sm text-red-200">{error}</p>}
      {notice&&<p role="status" className="mt-5 rounded-xl border border-[#00d9ff]/30 p-4 text-sm text-[#9eeeff]">{notice}</p>}
      <section className="mt-6 rounded-2xl border border-red-500/30 bg-[#10233d] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-black">Current model eligibility recheck</h2>
          <span className="rounded-full border border-red-400/40 px-3 py-1 text-xs font-bold text-red-200">{eligibilityReview.length} entries need review</span>
        </div>
        <button type="button" disabled={!eligibilityReview.length} onClick={exportEligibilityReview} className="mt-4 rounded-full border border-red-400/50 px-5 py-2 text-sm font-bold text-red-200 disabled:opacity-40">Export entries needing review as CSV</button>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-[#365575] bg-[#0b1b30] p-3"><p className="text-xs text-[#a9bfd8]">Missing model record</p><strong className="mt-1 block text-xl">{eligibilityIssueCounts.missingModel}</strong></div>
          <div className="rounded-lg border border-[#365575] bg-[#0b1b30] p-3"><p className="text-xs text-[#a9bfd8]">Not approved</p><strong className="mt-1 block text-xl">{eligibilityIssueCounts.notApproved}</strong></div>
          <div className="rounded-lg border border-[#365575] bg-[#0b1b30] p-3"><p className="text-xs text-[#a9bfd8]">Adult eligibility unconfirmed</p><strong className="mt-1 block text-xl">{eligibilityIssueCounts.adultUnconfirmed}</strong></div>
          <div className="rounded-lg border border-[#365575] bg-[#0b1b30] p-3"><p className="text-xs text-[#a9bfd8]">Missing verification time</p><strong className="mt-1 block text-xl">{eligibilityIssueCounts.missingTimestamp}</strong></div>
        </div>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#a9bfd8]">Compares saved international cup entries with each model's current approval and adult-eligibility verification fields. This is a read-only warning; it does not rewrite the historical country or continent snapshot, remove entries, or suspend models.</p>
        {eligibilityReview.length === 0 ? <p className="mt-4 text-sm text-[#9eeeff]">All loaded international entries currently point to approved models with adult eligibility confirmed and a verification timestamp.</p> : <div className="mt-4 space-y-3">{eligibilityReview.map(entry => <article key={entry.id} className="rounded-xl border border-red-400/30 bg-[#0b1b30] p-4"><h3 className="font-bold">{entry.models?.public_name ?? "Model record unavailable"}</h3><p className="mt-1 text-xs text-[#8ca9c8]">{cupNames[entry.cup_type_slug] ?? entry.cup_type_slug} · {entry.country_name_snapshot} · {entry.continent_snapshot}</p><ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-200">{!entry.models && <li>Model record could not be loaded.</li>}{entry.models && entry.models.status !== "approved" && <li>Current model status: {entry.models.status}.</li>}{entry.models && entry.models.adult_eligibility_confirmed !== true && <li>Adult eligibility is not currently confirmed.</li>}{entry.models && !entry.models.eligibility_verified_at && <li>No current eligibility verification timestamp is recorded.</li>}</ul></article>)}</div>}
      </section>
      {Object.entries(grouped).map(([slug,rows])=><section key={slug} className="mt-6 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-black">{cupNames[slug]??slug}</h2><span className="text-sm font-bold text-[#00d9ff]">{rows.length} entries</span></div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[#365575] bg-[#0b1b30] p-4">
            <h3 className="text-sm font-black text-[#00d9ff]">Country representation</h3>
            <p className="mt-1 text-xs text-[#8ca9c8]">Snapshot entry counts by country; this is a membership summary, not a group draw.</p>
            <div className="mt-3 space-y-2">{groupCounts(rows, "country_name_snapshot").map(([country, count])=><div key={country} className="flex items-center justify-between gap-3 border-t border-[#24415f] pt-2 text-sm"><span className="text-[#b8cbe0]">{country}</span><strong className="text-[#eaf2fc]">{count}</strong></div>)}</div>
          </div>
          <div className="rounded-xl border border-[#365575] bg-[#0b1b30] p-4">
            <h3 className="text-sm font-black text-[#00d9ff]">Continent representation</h3>
            <p className="mt-1 text-xs text-[#8ca9c8]">Snapshot entry counts by geographic continent.</p>
            <div className="mt-3 space-y-2">{groupCounts(rows, "continent_snapshot").map(([continent, count])=><div key={continent} className="flex items-center justify-between gap-3 border-t border-[#24415f] pt-2 text-sm"><span className="text-[#b8cbe0]">{continent}</span><strong className="text-[#eaf2fc]">{count}</strong></div>)}</div>
          </div>
        </div>
        <p className="mt-3 text-xs leading-5 text-[#8ca9c8]">Counts describe the approved qualification snapshot only. They do not imply a group count, group capacity, seeding pot, draw restriction or advancement rule; those must come from the approved competition regulations.</p>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="text-[#55bfff]"><tr><th className="py-3 pr-4">Model</th><th className="py-3 pr-4">Country group</th><th className="py-3">Geographic continent</th></tr></thead><tbody>{rows.map(row=><tr key={row.id} className="border-t border-[#24415f] text-[#a9bfd8]"><td className="py-3 pr-4 font-bold text-[#eaf2fc]">{row.models?.public_name??"Approved model"}</td><td className="py-3 pr-4">{row.country_name_snapshot}</td><td className="py-3">{row.continent_snapshot}</td></tr>)}</tbody></table></div>
      </section>)}
      {!entries.length&&<p className="mt-6 rounded-xl border border-dashed border-[#365575] p-6 text-sm text-[#a9bfd8]">No international qualification entries are saved for this snapshot yet.</p>}
    </>}
  </div></main>;
}

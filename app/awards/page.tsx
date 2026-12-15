"use client";

import Link from "next/link";
import {useEffect,useState} from "react";
import {getSupabaseBrowserClient} from "@/lib/supabase/client";
type Award={id:string;title:string;description:string|null;status:"open"|"closed"|"announced";opens_at:string|null;closes_at:string|null;announced_at:string|null;season_id:string|null};
export default function AwardsPage(){
 const [awards,setAwards]=useState<Award[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{let active=true;async function load(){try{const {data,error:e}=await getSupabaseBrowserClient().from("awards").select("id,title,description,status,opens_at,closes_at,announced_at,season_id").in("status",["open","closed","announced"]).order("created_at",{ascending:false});if(e)throw e;if(active)setAwards((data??[]) as Award[]);}catch(e){if(active)setError(e instanceof Error?e.message:"Unable to load awards.");}finally{if(active)setLoading(false);}}void load();return()=>{active=false;};},[]);
 return <main className="min-h-screen bg-[#fffaf2] px-4 py-12 text-[#211a17] sm:px-6"><div className="mx-auto max-w-5xl">
 <Link href="/" className="text-xs font-black tracking-[0.22em] text-[#a56d20]">LOVIST RECORDS · LRML</Link>
 <p className="mt-8 text-xs font-bold tracking-[0.2em] text-[#d87925]">RECOGNISING EXCELLENCE</p><h1 className="mt-2 text-4xl font-black text-[#4b2b20]">League Awards</h1><p className="mt-4 max-w-2xl text-sm leading-7 text-[#78675c]">Discover the honours presented by Lovist Records Model’s League. Award details and announcements appear here when published by the Commissioner.</p>
 {loading&&<p className="mt-8 text-sm text-[#78675c]">Loading awards…</p>}{error&&<p role="alert" className="mt-8 rounded-xl border border-[#eadfcf] bg-white p-5 text-sm text-[#78675c]">Awards are temporarily unavailable. {error}</p>}
 {!loading&&!error&&awards.length===0&&<section className="mt-9 rounded-2xl border border-dashed border-[#d8c8b5] bg-white p-10 text-center"><h2 className="text-xl font-extrabold text-[#4b2b20]">Awards will be announced here</h2><p className="mt-2 text-sm text-[#78675c]">There are no public awards to display yet.</p></section>}
 {!loading&&!error&&awards.length>0&&<div className="mt-9 grid gap-4 sm:grid-cols-2">{awards.map(a=><article key={a.id} className="rounded-2xl border border-[#eadfcf] bg-white p-6"><span className="text-xs font-black uppercase tracking-wide text-[#a56d20]">{a.status==="announced"?"Winner announced":a.status==="closed"?"Closed":"Open"}</span><h2 className="mt-3 text-xl font-black text-[#4b2b20]">{a.title}</h2>{a.description&&<p className="mt-3 text-sm leading-6 text-[#78675c]">{a.description}</p>}{a.status==="announced"&&a.announced_at&&<p className="mt-4 text-xs text-[#78675c]">Announced {new Date(a.announced_at).toLocaleDateString()}</p>}{a.status==="open"&&a.closes_at&&<p className="mt-4 text-xs text-[#78675c]">Closes {new Date(a.closes_at).toLocaleString()}</p>}</article>)}</div>}
 </div></main>;
}

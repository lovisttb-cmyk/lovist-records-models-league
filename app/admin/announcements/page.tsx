"use client";

import Link from "next/link";
import {useCallback,useEffect,useState} from "react";
import {getSupabaseBrowserClient} from "@/lib/supabase/client";
const field="mt-2 w-full rounded-xl border border-[#dfd2c2] bg-white px-4 py-3 text-sm text-[#35271f] outline-none focus:border-[#d18a28]";
export default function CommissionerAnnouncementsPage(){
 const [authorized,setAuthorized]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [title,setTitle]=useState(""),[message,setMessage]=useState(""),[audience,setAudience]=useState("all");
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const db=getSupabaseBrowserClient();
 const load=useCallback(async()=>{setLoading(true);setError("");try{const {data:u,error:ue}=await db.auth.getUser();if(ue)throw ue;if(!u.user){setAuthorized(false);return;}const {data:p,error:pe}=await db.from("profiles").select("account_role").eq("id",u.user.id).maybeSingle();if(pe)throw pe;const ok=p?.account_role==="commissioner";setAuthorized(ok);if(!ok)return;}catch(e){setError(e instanceof Error?e.message:"Unable to load announcements.");}finally{setLoading(false);}},[db]);
 useEffect(()=>{void load();},[load]);
 async function send(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError("");setNotice("");try{const {data,error:e}=await db.rpc("lrml_send_announcement",{p_title:title.trim(),p_message:message.trim(),p_audience:audience});if(e)throw e;setNotice(`Announcement sent. ${data??0} member notification(s) created.`);setTitle("");setMessage("");}catch(e){setError(e instanceof Error?e.message:"Unable to send announcement.");}finally{setBusy(false);}}
 return <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6"><div className="mx-auto max-w-6xl"><header className="border-b border-[#eadfcf] pb-6"><Link href="/admin/" className="text-xs font-black tracking-[0.2em] text-[#a56d20]">LOVIST RECORDS · COMMISSIONER DASHBOARD</Link><p className="mt-3 text-xs font-bold tracking-[0.2em] text-[#d87925]">LEAGUE COMMUNICATIONS</p><h1 className="mt-1 text-3xl font-black text-[#4b2b20] sm:text-4xl">Announcements</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-[#78675c]">Send official announcements directly to LRML member notification inboxes. This does not send email or push notifications.</p></header>
 {loading?<p className="mt-8 rounded-2xl bg-white p-8">Verifying Commissioner access…</p>:!authorized?<section className="mt-8 rounded-2xl bg-white p-8"><h2 className="text-xl font-extrabold text-[#4b2b20]">Commissioner access required</h2><Link href="/register/" className="mt-4 inline-flex rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white">Sign in to LRML</Link></section>:<>
 <form onSubmit={send} className="mt-8 grid gap-5 rounded-2xl border border-[#eadfcf] bg-white p-6 sm:grid-cols-2 sm:p-8"><div className="sm:col-span-2"><h2 className="text-xl font-black text-[#4b2b20]">Compose announcement</h2><p className="mt-1 text-sm text-[#78675c]">Recipients receive an item in their LRML notification inbox.</p></div>
 <label className="text-xs font-bold tracking-wide text-[#78675c] sm:col-span-2">TITLE<input required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)} className={field}/></label>
 <label className="text-xs font-bold tracking-wide text-[#78675c] sm:col-span-2">MESSAGE<textarea required maxLength={3000} rows={5} value={message} onChange={e=>setMessage(e.target.value)} className={field}/></label>
 <label className="text-xs font-bold tracking-wide text-[#78675c]">RECIPIENTS<select value={audience} onChange={e=>setAudience(e.target.value)} className={field}><option value="all">All approved member roles</option><option value="model">Models</option><option value="judge">Judges</option><option value="league_staff">League staff</option></select></label>
 <div className="flex items-end"><button disabled={busy||!title.trim()||!message.trim()} className="rounded-xl bg-[#4b2b20] px-6 py-3 text-sm font-bold text-white disabled:opacity-40">{busy?"Sending…":"Send announcement"}</button></div></form>
 {error&&<p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="mt-5 rounded-xl bg-[#f5ead7] p-4 text-sm text-[#70452d]">{notice}</p>}

 </>}</div></main>;
}

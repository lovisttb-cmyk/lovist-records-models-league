"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Entry = {
  id: string;
  competition_id: string;
  model_id: string;
  applicant_user_id: string;
  status: "pending" | "approved" | "rejected";
  submitted_at: string;
  reviewed_at: string | null;
  review_notes: string | null;
  models: { public_name: string; country: string | null } | null;
  cup_competitions: { seasons: { name: string } | null } | null;
};

export default function ChallengeCupEntriesAdminPage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const db = getSupabaseBrowserClient();
      const { data: auth, error: authError } = await db.auth.getUser();
      if (authError) throw authError;
      if (!auth.user) { setAuthorized(false); setEntries([]); return; }
      const { data: profile, error: profileError } = await db.from("profiles").select("account_role").eq("id", auth.user.id).maybeSingle();
      if (profileError) throw profileError;
      const allowed = profile?.account_role === "commissioner";
      setAuthorized(allowed);
      if (!allowed) { setEntries([]); return; }
      const { data, error: queryError } = await db.from("cup_external_entries")
        .select("id,competition_id,model_id,applicant_user_id,status,submitted_at,reviewed_at,review_notes,models(public_name,country),cup_competitions(seasons(name))")
        .order("submitted_at", { ascending: false });
      if (queryError) throw queryError;
      const rows = (data ?? []) as unknown as Entry[];
      setEntries(rows);
      setNotes(current => Object.fromEntries(rows.map(row => [row.id, current[row.id] ?? row.review_notes ?? ""])));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load external Challenge Cup entries.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function review(entry: Entry, decision: "approve" | "reject") {
    setBusyId(entry.id); setError(""); setNotice("");
    try {
      const { error: rpcError } = await getSupabaseBrowserClient().rpc("lrml_review_challenge_cup_entry", {
        p_entry_id: entry.id,
        p_decision: decision,
        p_review_notes: notes[entry.id]?.trim() || null,
      });
      if (rpcError) throw rpcError;
      setNotice(decision === "approve" ? "External entry approved. It is now eligible to be included in the approved Challenge Cup entry list." : "External entry rejected.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The external entry review could not be saved.");
    } finally { setBusyId(""); }
  }

  const pending = entries.filter(entry => entry.status === "pending").length;
  const approved = entries.filter(entry => entry.status === "approved").length;

  return <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6 lg:px-8">
    <div className="mx-auto max-w-6xl">
      <Link href="/admin/cups/" className="text-xs font-black tracking-[0.2em] text-[#a56d20]">LRML · CUPS MANAGEMENT</Link>
      <h1 className="mt-3 text-3xl font-black text-[#4b2b20]">Challenge Cup external entries</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-[#78675c]">Review non-league applications for the Model's Challenge Cup. Approval rechecks account ownership, approved model status, independently verified adult eligibility and the absence of a league division membership in the same season.</p>
      {loading ? <p className="mt-8 rounded-2xl bg-white p-8">Checking Commissioner access…</p> : !authorized ? <section className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8"><h2 className="text-xl font-bold">Commissioner access required</h2><Link href="/register/" className="mt-4 inline-block text-[#a56d20] underline">Sign in to LRML</Link></section> : <>
        <div className="mt-7 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#eadfcf] bg-white p-5"><p className="text-xs font-bold uppercase tracking-wide text-[#a56d20]">All applications</p><p className="mt-2 text-3xl font-black">{entries.length}</p></div>
          <div className="rounded-2xl border border-[#eadfcf] bg-white p-5"><p className="text-xs font-bold uppercase tracking-wide text-[#a56d20]">Pending review</p><p className="mt-2 text-3xl font-black">{pending}</p></div>
          <div className="rounded-2xl border border-[#eadfcf] bg-white p-5"><p className="text-xs font-bold uppercase tracking-wide text-[#a56d20]">Approved external entries</p><p className="mt-2 text-3xl font-black">{approved}</p></div>
        </div>
        {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="mt-5 rounded-xl bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
        <section className="mt-7 space-y-4">
          {entries.length === 0 ? <div className="rounded-2xl border border-[#eadfcf] bg-white p-8 text-sm text-[#78675c]">No external Challenge Cup applications have been submitted.</div> : entries.map(entry => <article key={entry.id} className="rounded-2xl border border-[#eadfcf] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-lg font-black text-[#4b2b20]">{entry.models?.public_name ?? "Model profile"}</h2><p className="mt-1 text-sm text-[#78675c]">{entry.models?.country ?? "Country not supplied"} · {entry.cup_competitions?.seasons?.name ?? "Challenge Cup season"}</p><p className="mt-1 text-xs text-[#9b897b]">Submitted {new Date(entry.submitted_at).toLocaleString()} · Applicant account {entry.applicant_user_id.slice(0, 8)}…</p></div>
              <span className={entry.status === "approved" ? "rounded-full bg-green-50 px-3 py-1 text-xs font-black uppercase text-green-800" : entry.status === "rejected" ? "rounded-full bg-red-50 px-3 py-1 text-xs font-black uppercase text-red-800" : "rounded-full bg-amber-50 px-3 py-1 text-xs font-black uppercase text-amber-800"}>{entry.status}</span>
            </div>
            {entry.status === "pending" ? <>
              <label htmlFor={`notes-${entry.id}`} className="mt-5 block text-xs font-bold uppercase tracking-wide text-[#78675c]">Commissioner review notes (optional)</label>
              <textarea id={`notes-${entry.id}`} value={notes[entry.id] ?? ""} onChange={e => setNotes(current => ({ ...current, [entry.id]: e.target.value }))} maxLength={2000} rows={3} className="mt-2 w-full rounded-xl border border-[#eadfcf] bg-[#fffaf2] p-3 text-sm outline-none focus:border-[#a56d20]" placeholder="Record the reason for your decision…" />
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" disabled={Boolean(busyId)} onClick={() => void review(entry, "approve")} className="rounded-full bg-[#315b3d] px-5 py-2.5 text-xs font-black text-white disabled:opacity-50">{busyId === entry.id ? "Saving…" : "Approve external entry"}</button>
                <button type="button" disabled={Boolean(busyId)} onClick={() => void review(entry, "reject")} className="rounded-full border border-[#a64b4b] px-5 py-2.5 text-xs font-black text-[#963b3b] disabled:opacity-50">Reject application</button>
              </div>
            </> : <div className="mt-4 border-t border-[#eadfcf] pt-3 text-xs text-[#78675c]">Reviewed {entry.reviewed_at ? new Date(entry.reviewed_at).toLocaleString() : "—"}{entry.review_notes ? ` · ${entry.review_notes}` : ""}</div>}
          </article>)}
        </section>
      </>}
    </div>
  </main>;
}

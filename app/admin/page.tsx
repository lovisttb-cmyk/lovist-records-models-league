"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Application = {
  id: string;
  user_id: string;
  requested_account_type: "model" | "judge" | "staff";
  full_name: string;
  adult_eligibility_confirmed: boolean;
  status: "pending" | "ineligible" | "approved" | "rejected";
  created_at: string;
  review_notes: string | null;
};

function formatSupabaseError(error: unknown, fallback: string): string {
  if (error && typeof error === "object") {
    const failure = error as { message?: unknown; code?: unknown; details?: unknown; hint?: unknown };
    const parts = [
      typeof failure.message === "string" ? failure.message : "",
      typeof failure.code === "string" ? `Code: ${failure.code}` : "",
      typeof failure.details === "string" ? `Details: ${failure.details}` : "",
      typeof failure.hint === "string" ? `Hint: ${failure.hint}` : "",
    ].filter(Boolean);
    if (parts.length) return parts.join(" · ");
  }
  return error instanceof Error ? error.message : fallback;
}

export default function CommissionerDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [email, setEmail] = useState("");
  const [applications, setApplications] = useState<Application[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) {
        setAuthorized(false);
        setEmail("");
        setApplications([]);
        return;
      }
      setEmail(authData.user.email ?? "");
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("account_role")
        .eq("id", authData.user.id)
        .maybeSingle();
      if (profileError) throw profileError;
      const isCommissioner = profile?.account_role === "commissioner";
      setAuthorized(isCommissioner);
      if (!isCommissioner) {
        setApplications([]);
        return;
      }
      let query = supabase
        .from("registration_applications")
        .select("id,user_id,requested_account_type,full_name,adult_eligibility_confirmed,status,created_at,review_notes")
        .order("created_at", { ascending: false });
      if (filter === "pending") query = query.eq("status", "pending");
      const { data, error: applicationError } = await query;
      if (applicationError) throw applicationError;
      setApplications((data ?? []) as Application[]);
    } catch (caught) {
      setError(formatSupabaseError(caught, "Unable to load the Commissioner dashboard."));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function review(application: Application, decision: "approve" | "reject") {
    setBusyId(application.id);
    setError("");
    setNotice("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: reviewError } = await supabase.rpc("lrml_review_registration_application", {
        p_application_id: application.id,
        p_decision: decision,
        p_review_notes: notes[application.id]?.trim() || null,
      });
      if (reviewError) throw reviewError;
      setNotice(`${application.full_name}'s application was ${decision === "approve" ? "approved" : "rejected"}.`);
      await loadDashboard();
    } catch (caught) {
      setError(formatSupabaseError(caught, "The application could not be reviewed."));
    } finally {
      setBusyId("");
    }
  }

  async function signOut() {
    const supabase = getSupabaseBrowserClient();
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
    else window.location.assign("/");
  }

  const pendingCount = applications.filter((application) => application.status === "pending").length;

  return (
    <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#eadfcf] pb-6">
          <div>
            <Link href="/" className="text-xs font-black tracking-[0.22em] text-[#a56d20]">LOVIST RECORDS · LRML</Link>
            <p className="mt-2 text-xs font-bold tracking-[0.2em] text-[#d87925]">LEAGUE ADMINISTRATION</p>
            <h1 className="mt-1 text-3xl font-black text-[#4b2b20] sm:text-4xl">Commissioner dashboard</h1>
          </div>
          {authorized && <div className="flex items-center gap-3">
            <span className="hidden text-sm text-[#78675c] sm:inline">{email}</span>
            <button onClick={signOut} className="rounded-xl border border-[#d8c8b5] px-4 py-2 text-sm font-bold text-[#4b2b20] hover:bg-[#f8efe2]">Sign out</button>
          </div>}
        </header>

        {authorized && <div className="mt-6 flex flex-wrap gap-3"><Link href="/admin/models/" className="rounded-xl bg-[#d87925] px-5 py-3 text-sm font-bold text-white">Review models & eligibility</Link><Link href="/admin/model-spotlights/" className="rounded-xl border border-[#d8c8b5] bg-white px-5 py-3 text-sm font-bold text-[#4b2b20]">Manage Model Spotlight</Link><Link href="/admin/news/" className="rounded-xl border border-[#d8c8b5] bg-white px-5 py-3 text-sm font-bold text-[#4b2b20]">Manage News & Announcements</Link><Link href="/admin/judges/" className="rounded-xl border border-[#d8c8b5] bg-white px-5 py-3 text-sm font-bold text-[#4b2b20]">Manage judges</Link><Link href="/admin/fixtures/judges/" className="rounded-xl border border-[#d8c8b5] bg-white px-5 py-3 text-sm font-bold text-[#4b2b20]">Assign fixture judges</Link><Link href="/admin/seasons/" className="rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white">Manage league seasons</Link><Link href="/admin/divisions/" className="rounded-xl border border-[#d8c8b5] bg-white px-5 py-3 text-sm font-bold text-[#4b2b20]">Assign models to divisions</Link><Link href="/admin/fixtures/" className="rounded-xl border border-[#d8c8b5] bg-white px-5 py-3 text-sm font-bold text-[#4b2b20]">Generate fixtures</Link><Link href="/admin/fixtures/schedule/" className="rounded-xl border border-[#d8c8b5] bg-white px-5 py-3 text-sm font-bold text-[#4b2b20]">Schedule fixtures & venues</Link><Link href="/admin/results/" className="rounded-xl border border-[#d8c8b5] bg-white px-5 py-3 text-sm font-bold text-[#4b2b20]">Record match results</Link><Link href="/admin/promotions/" className="rounded-xl border border-[#d8c8b5] bg-white px-5 py-3 text-sm font-bold text-[#4b2b20]">Promotion & relegation</Link><Link href="/admin/judging/" className="rounded-xl border border-[#d8c8b5] bg-white px-5 py-3 text-sm font-bold text-[#4b2b20]">Judging framework & scores</Link><Link href="/admin/awards/" className="rounded-xl border border-[#d8c8b5] bg-white px-5 py-3 text-sm font-bold text-[#4b2b20]">Manage awards</Link><Link href="/admin/media/" className="rounded-xl border border-[#d8c8b5] bg-white px-5 py-3 text-sm font-bold text-[#4b2b20]">Media & gallery</Link><Link href="/admin/announcements/" className="rounded-xl border border-[#d8c8b5] bg-white px-5 py-3 text-sm font-bold text-[#4b2b20]">Announcements</Link></div>}

        {loading ? <div className="mt-10 rounded-2xl border border-[#eadfcf] bg-white p-8 text-[#78675c]">Verifying your LRML account permissions…</div>
        : !authorized ? <section className="mt-10 max-w-2xl rounded-2xl border border-[#eadfcf] bg-white p-8 shadow-sm">
          <h2 className="text-xl font-extrabold text-[#4b2b20]">Commissioner access required</h2>
          <p className="mt-3 text-sm leading-7 text-[#78675c]">This area is restricted to an account with the Commissioner role assigned in the LRML database. Registration requests and account metadata cannot grant this permission.</p>
          <Link href="/register/" className="mt-5 inline-flex rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white">Sign in to LRML</Link>
        </section>
        : <>
          <section className="mt-7 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl bg-[#4b2b20] p-6 text-white">
              <p className="text-xs font-bold tracking-[0.18em] text-[#f2cf83]">APPLICATIONS SHOWN</p>
              <p className="mt-3 text-4xl font-black">{applications.length}</p>
            </div>
            <div className="rounded-2xl border border-[#eadfcf] bg-white p-6">
              <p className="text-xs font-bold tracking-[0.18em] text-[#a56d20]">PENDING REVIEW</p>
              <p className="mt-3 text-4xl font-black text-[#4b2b20]">{pendingCount}</p>
            </div>
            <div className="rounded-2xl border border-[#eadfcf] bg-white p-6">
              <p className="text-xs font-bold tracking-[0.18em] text-[#a56d20]">ADMINISTRATOR</p>
              <p className="mt-3 truncate text-lg font-extrabold text-[#4b2b20]">Commissioner</p>
              <p className="mt-1 truncate text-xs text-[#78675c]">{email}</p>
            </div>
          </section>

          <section className="mt-9">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-black tracking-[0.2em] text-[#d87925]">MEMBERSHIP CONTROL</p>
                <h2 className="mt-1 text-2xl font-black text-[#4b2b20]">Registration applications</h2>
                <p className="mt-2 text-sm text-[#78675c]">Review requests for model, judge and league staff access.</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setFilter("pending")} className={`rounded-xl px-4 py-2 text-sm font-bold ${filter === "pending" ? "bg-[#4b2b20] text-white" : "border border-[#d8c8b5] bg-white text-[#4b2b20]"}`}>Pending</button>
                <button onClick={() => setFilter("all")} className={`rounded-xl px-4 py-2 text-sm font-bold ${filter === "all" ? "bg-[#4b2b20] text-white" : "border border-[#d8c8b5] bg-white text-[#4b2b20]"}`}>All applications</button>
                <button onClick={() => void loadDashboard()} className="rounded-xl border border-[#d8c8b5] bg-white px-4 py-2 text-sm font-bold text-[#4b2b20]">Refresh</button>
              </div>
            </div>

            {notice && <p role="status" className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
            {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}

            <div className="mt-5 space-y-4">
              {applications.length === 0 ? <div className="rounded-2xl border border-dashed border-[#d8c8b5] bg-white p-10 text-center">
                <h3 className="font-extrabold text-[#4b2b20]">No applications to display</h3>
                <p className="mt-2 text-sm text-[#78675c]">{filter === "pending" ? "There are currently no pending applications." : "No registration applications have been submitted."}</p>
              </div> : applications.map((application) => (
                <article key={application.id} className="rounded-2xl border border-[#eadfcf] bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-extrabold text-[#4b2b20]">{application.full_name}</h3>
                      <p className="mt-1 text-sm capitalize text-[#78675c]">{application.requested_account_type === "staff" ? "League staff" : application.requested_account_type} application · {new Date(application.created_at).toLocaleDateString()}</p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-black uppercase tracking-wide ${application.status === "pending" ? "bg-[#fff2d8] text-[#9a6418]" : application.status === "approved" ? "bg-green-100 text-green-800" : "bg-[#f1e9e3] text-[#6c5144]"}`}>{application.status}</span>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs">
                    <span className="rounded-lg bg-[#f8f1e8] px-3 py-2 text-[#5e4639]">Applicant ID: {application.user_id.slice(0, 8)}…</span>
                    {application.requested_account_type === "model" && <span className="rounded-lg bg-[#f8f1e8] px-3 py-2 text-[#5e4639]">18+ confirmed: {application.adult_eligibility_confirmed ? "Yes" : "No"}</span>}
                  </div>
                  {application.review_notes && <p className="mt-3 text-sm text-[#78675c]">Previous review note: {application.review_notes}</p>}
                  {application.status === "pending" && <>
                    <label htmlFor={`notes-${application.id}`} className="mt-5 block text-xs font-bold tracking-wide text-[#78675c]">REVIEW NOTES (OPTIONAL)</label>
                    <textarea id={`notes-${application.id}`} value={notes[application.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [application.id]: event.target.value }))} maxLength={2000} rows={2} className="mt-2 w-full rounded-xl border border-[#dfd2c2] bg-[#fffdf9] p-3 text-sm outline-none focus:border-[#d18a28]" placeholder="Add an internal decision note…" />
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button disabled={busyId === application.id || (application.requested_account_type === "model" && !application.adult_eligibility_confirmed)} onClick={() => void review(application, "approve")} className="rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">{busyId === application.id ? "Processing…" : "Approve application"}</button>
                      <button disabled={busyId === application.id} onClick={() => void review(application, "reject")} className="rounded-xl border border-[#d8c8b5] px-5 py-3 text-sm font-bold text-[#4b2b20] disabled:opacity-40">Reject</button>
                    </div>
                    {application.requested_account_type === "model" && <p className="mt-3 text-xs leading-5 text-[#78675c]">Approval creates a pending, private model profile. It does not verify age or publish the model profile.</p>}
                    {application.requested_account_type === "judge" && <p className="mt-3 text-xs leading-5 text-[#78675c]">Approved judges are created as inactive and cannot judge competitions until separately activated.</p>}
                  </>}
                </article>
              ))}
            </div>
          </section>
        </>}
      </div>
    </main>
  );
}

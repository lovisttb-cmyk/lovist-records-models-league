"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type OperationsOverview = { models: { pending: number; approved: number; suspended: number; verified: number }; judges: { total: number; active: number }; seasons: { id: string; name: string; status: string; starts_at: string | null; ends_at: string | null }[]; divisions: { id: number; name: string; models_target: number }[]; memberships: { division_id: number }[]; fixtures: { division_id: number }[] };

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
  const [overview, setOverview] = useState<OperationsOverview>({ models: { pending: 0, approved: 0, suspended: 0, verified: 0 }, judges: { total: 0, active: 0 }, seasons: [], divisions: [], memberships: [], fixtures: [] });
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
      const [modelResult, judgeResult, seasonResult, divisionResult] = await Promise.all([
        supabase.from("models").select("status,eligibility_verified_at"),
        supabase.from("judges").select("is_active"),
        supabase.from("seasons").select("id,name,status,starts_at,ends_at").order("created_at", { ascending: false }),
        supabase.from("divisions").select("id,name,models_target").order("id"),
      ]);
      if (modelResult.error) throw modelResult.error;
      if (judgeResult.error) throw judgeResult.error;
      if (seasonResult.error) throw seasonResult.error;
      if (divisionResult.error) throw divisionResult.error;
      const seasons = (seasonResult.data ?? []) as OperationsOverview["seasons"];
      const selectedSeason = seasons.find((season) => season.status === "active") ?? seasons.find((season) => season.status === "registration") ?? seasons.find((season) => season.status === "draft") ?? seasons[0];
      let memberships: OperationsOverview["memberships"] = [];
      let fixtures: OperationsOverview["fixtures"] = [];
      if (selectedSeason) {
        const [membershipResult, fixtureResult] = await Promise.all([
          supabase.from("division_memberships").select("division_id").eq("season_id", selectedSeason.id),
          supabase.from("fixtures").select("division_id").eq("season_id", selectedSeason.id),
        ]);
        if (membershipResult.error) throw membershipResult.error;
        if (fixtureResult.error) throw fixtureResult.error;
        memberships = (membershipResult.data ?? []) as OperationsOverview["memberships"];
        fixtures = (fixtureResult.data ?? []) as OperationsOverview["fixtures"];
      }
      const modelRows = modelResult.data ?? [];
      const judgeRows = judgeResult.data ?? [];
      setOverview({
        models: {
          pending: modelRows.filter((item) => item.status === "pending").length,
          approved: modelRows.filter((item) => item.status === "approved").length,
          suspended: modelRows.filter((item) => item.status === "suspended").length,
          verified: modelRows.filter((item) => item.status === "approved" && Boolean(item.eligibility_verified_at)).length,
        },
        judges: { total: judgeRows.length, active: judgeRows.filter((item) => item.is_active).length },
        seasons, divisions: (divisionResult.data ?? []) as OperationsOverview["divisions"], memberships, fixtures,
      });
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

  const activeSeason = overview.seasons.find((season) => season.status === "active") ?? overview.seasons.find((season) => season.status === "registration") ?? overview.seasons.find((season) => season.status === "draft") ?? overview.seasons[0];
  const divisionGaps = overview.divisions.reduce((total, division) => total + Math.max(0, (division.models_target || 10) - overview.memberships.filter((item) => item.division_id === division.id).length), 0);
  const unverifiedApproved = Math.max(0, overview.models.approved - overview.models.verified);
  const inactiveJudges = Math.max(0, overview.judges.total - overview.judges.active);
  const fixtureReady = overview.divisions.length === 6 && overview.memberships.length === 60 && divisionGaps === 0 && overview.fixtures.length === 0;
  const actionItems = [
    ...(pendingCount > 0 ? [{ title: "Review registration applications", detail: `${pendingCount} application(s) awaiting a decision.`, href: "#registration-applications", action: "Review applications", priority: "amber" }] : []),
    ...(overview.models.pending > 0 ? [{ title: "Review pending model profiles", detail: `${overview.models.pending} model profile(s) need a Commissioner review.`, href: "/admin/models/", action: "Review models", priority: "amber" }] : []),
    ...(unverifiedApproved > 0 ? [{ title: "Complete independent eligibility checks", detail: `${unverifiedApproved} approved model(s) are not yet independently verified.`, href: "/admin/models/", action: "Open eligibility review", priority: "amber" }] : []),
    ...(inactiveJudges > 0 ? [{ title: "Check judge activation", detail: `${inactiveJudges} approved judge account(s) are inactive.`, href: "/admin/judges/", action: "Manage judges", priority: "blue" }] : []),
    ...(activeSeason && activeSeason.status !== "completed" && activeSeason.status !== "archived" && divisionGaps > 0 ? [{ title: "Fill division places", detail: `${divisionGaps} of the 60 division places remain unfilled for ${activeSeason.name}.`, href: "/admin/divisions/", action: "Assign models", priority: "amber" }] : []),
    ...(activeSeason && fixtureReady ? [{ title: "Generate the season fixture schedule", detail: "All 60 places are filled and no fixtures exist yet.", href: "/admin/fixtures/", action: "Review fixture readiness", priority: "blue" }] : []),
  ];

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
          <section className="mt-7 rounded-3xl border border-[#173858] bg-[#081426] p-6 text-white shadow-lg sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-black tracking-[0.22em] text-[#00D9FF]">COMMISSIONER CONTROL CENTRE</p><h2 className="mt-2 text-2xl font-black sm:text-3xl">League operations overview</h2><p className="mt-2 text-sm text-slate-300">A live snapshot of membership, competition structure and officiating readiness.</p></div><span className="rounded-full border border-[#00D9FF]/40 px-3 py-1 text-xs font-bold text-[#55BFFF]">LIVE DATABASE SUMMARY</span></div>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-[#10233D] p-4"><p className="text-xs font-bold tracking-wide text-[#55BFFF]">MODEL PROFILES</p><p className="mt-2 text-3xl font-black">{overview.models.approved}<span className="text-base font-semibold text-slate-400"> approved</span></p><p className="mt-1 text-xs text-slate-300">{overview.models.pending} pending · {overview.models.suspended} suspended</p></div>
              <div className="rounded-2xl border border-white/10 bg-[#10233D] p-4"><p className="text-xs font-bold tracking-wide text-[#55BFFF]">AGE ELIGIBILITY</p><p className="mt-2 text-3xl font-black">{overview.models.verified}</p><p className="mt-1 text-xs text-slate-300">Approved and independently verified</p></div>
              <div className="rounded-2xl border border-white/10 bg-[#10233D] p-4"><p className="text-xs font-bold tracking-wide text-[#55BFFF]">JUDGES</p><p className="mt-2 text-3xl font-black">{overview.judges.active}<span className="text-base font-semibold text-slate-400"> / {overview.judges.total}</span></p><p className="mt-1 text-xs text-slate-300">Active judges</p></div>
              <div className="rounded-2xl border border-white/10 bg-[#10233D] p-4"><p className="text-xs font-bold tracking-wide text-[#FFB52E]">SEASONS</p><p className="mt-2 text-3xl font-black">{overview.seasons.length}</p><p className="mt-1 text-xs text-slate-300">{overview.seasons[0]?.name ?? "No season created"}</p></div>
            </div>
            <div className="mt-6 grid gap-5 lg:grid-cols-[1.15fr_.85fr]">
              <div className="rounded-2xl border border-white/10 bg-[#10233D] p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-extrabold">Division capacity</h3><span className="text-xs font-bold text-[#00D9FF]">{overview.memberships.length}/60 places filled</span></div>
                {overview.divisions.length ? <div className="mt-4 space-y-4">{overview.divisions.map((division) => { const filled = overview.memberships.filter((item) => item.division_id === division.id).length; const target = division.models_target || 10; return <div key={division.id}><div className="mb-1 flex justify-between gap-3 text-xs"><span className="font-semibold text-slate-100">{division.name}</span><span className="tabular-nums text-slate-300">{filled}/{target}</span></div><div className="h-2 overflow-hidden rounded-full bg-[#07101e]"><div className="h-full rounded-full bg-[#00D9FF]" style={{ width: (Math.min(100, filled / target * 100) + "%") }} /></div></div>; })}</div> : <p className="mt-3 text-sm text-slate-300">Division data is not available.</p>}
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#10233D] p-5"><h3 className="font-extrabold">Competition readiness</h3>
                {overview.seasons.length ? <><p className="mt-3 text-sm font-bold text-[#FFB52E]">{(overview.seasons.find((season) => season.status === "active") ?? overview.seasons[0]).name}</p><p className="mt-1 text-xs capitalize text-slate-300">Season status: {(overview.seasons.find((season) => season.status === "active") ?? overview.seasons[0]).status}</p><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-[#081426] p-3"><p className="text-xs text-slate-400">Fixtures created</p><p className="mt-1 text-2xl font-black">{overview.fixtures.length}</p></div><div className="rounded-xl bg-[#081426] p-3"><p className="text-xs text-slate-400">Fixture divisions</p><p className="mt-1 text-2xl font-black">{new Set(overview.fixtures.map((item) => item.division_id)).size}/6</p></div></div><p className="mt-4 text-xs leading-5 text-slate-300">Fixture generation requires six complete divisions with 10 eligible model placements each.</p></> : <p className="mt-3 text-sm text-slate-300">Create the inaugural season to begin setup.</p>}
                <Link href="/admin/fixtures/" className="mt-5 inline-flex rounded-xl bg-[#FFB52E] px-4 py-2.5 text-sm font-black text-[#081426]">Open fixture readiness</Link>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap gap-2 text-xs text-slate-300"><span className="rounded-lg border border-white/10 px-3 py-2">Verified models only for public placement</span><span className="rounded-lg border border-white/10 px-3 py-2">Judge scores remain confidential</span><span className="rounded-lg border border-white/10 px-3 py-2">Season status is not changed here</span></div>
          </section>

          <section className="mt-7 rounded-3xl border border-[#173858] bg-[#10233D] p-6 text-white shadow-lg sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><p className="text-xs font-black tracking-[0.22em] text-[#00D9FF]">COMMISSIONER ACTION CENTRE</p><h2 className="mt-2 text-2xl font-black">Priority actions</h2><p className="mt-2 text-sm text-slate-300">Live follow-ups generated from current league records. No season or competition settings are changed automatically.</p></div>
              <span className="rounded-full border border-[#00D9FF]/40 px-3 py-1 text-xs font-bold text-[#55BFFF]">{actionItems.length} action{actionItems.length === 1 ? "" : "s"}</span>
            </div>
            {actionItems.length ? <div className="mt-5 grid gap-3 lg:grid-cols-2">{actionItems.map((item) => <article key={item.title} className="rounded-2xl border border-white/10 bg-[#081426] p-5"><div className="flex items-start justify-between gap-3"><div><h3 className="font-extrabold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-slate-300">{item.detail}</p></div><span className={item.priority === "amber" ? "rounded-full bg-[#FFB52E]/15 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-[#FFB52E]" : "rounded-full bg-[#00D9FF]/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-[#55BFFF]"}>{item.priority === "amber" ? "Attention" : "Next step"}</span></div><Link href={item.href} className="mt-4 inline-flex rounded-xl border border-[#00D9FF]/40 px-4 py-2.5 text-sm font-bold text-[#55BFFF] hover:bg-[#00D9FF]/10">{item.action} →</Link></article>)}</div> : <div className="mt-5 rounded-2xl border border-[#00D9FF]/30 bg-[#081426] p-5"><p className="font-bold text-[#00D9FF]">No outstanding actions detected</p><p className="mt-1 text-sm text-slate-300">The current dashboard checks found no pending reviews, eligibility follow-ups, inactive judges or division setup gaps.</p></div>}
          </section>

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

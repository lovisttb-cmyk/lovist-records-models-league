"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Edition = { id: string; season_id: string; cup_type_slug: string; status: string; seasons: { name: string } | null; cup_types: { name: string; format: string } | null };
type Rule = { competition_id: string; status: string; approved_at: string | null; format_details: string; draw_method: string; progression_rules: string; tie_break_rules: string; regulations: string };
type Run = { id: string; season_id: string; status: string; approved_at: string | null; generated_at: string };
type ExternalEntry = { competition_id: string; status: "pending" | "approved" | "rejected" };
type QualificationEntry = { run_id: string; cup_type_slug: string; qualification_source: string };
type OutcomeEntry = { run_id: string; target_cup_type_slug: string; model_id: string; source_competition_id: string | null; source_division_id: number | null };
type InternationalEntry = { run_id: string; cup_type_slug: string; model_id: string; country_name_snapshot: string; continent_snapshot: string; models: { status: string; adult_eligibility_confirmed: boolean | null; eligibility_verified_at: string | null } | null };
type PendingPathway = { cup: string; detail: string };

const pending: PendingPathway[] = [
  { cup: "Model's Champions Cup", detail: "Winners of all cup competitions, in addition to league top-three qualifiers." },
  { cup: "Model's Duel Cup", detail: "Runners-up of all cup competitions, in addition to 4th–6th league positions." },
];

export default function CupDrawReadinessPage() {
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [editions, setEditions] = useState<Edition[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [externalEntries, setExternalEntries] = useState<ExternalEntry[]>([]);
  const [qualificationEntries, setQualificationEntries] = useState<QualificationEntry[]>([]);
  const [outcomeEntries, setOutcomeEntries] = useState<OutcomeEntry[]>([]);
  const [internationalEntries, setInternationalEntries] = useState<InternationalEntry[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const db = getSupabaseBrowserClient();
      const { data: auth, error: authError } = await db.auth.getUser();
      if (authError) throw authError;
      if (!auth.user) { setAuthorized(false); return; }
      const { data: profile, error: profileError } = await db.from("profiles").select("account_role").eq("id", auth.user.id).maybeSingle();
      if (profileError) throw profileError;
      const allowed = profile?.account_role === "commissioner";
      setAuthorized(allowed);
      if (!allowed) return;
      const [editionResult, ruleResult, runResult, entryResult] = await Promise.all([
        db.from("cup_competitions").select("id,season_id,cup_type_slug,status,seasons(name),cup_types(name,format)").order("created_at", { ascending: false }),
        db.from("cup_competition_rules").select("competition_id,status,approved_at,format_details,draw_method,progression_rules,tie_break_rules,regulations").eq("status", "approved"),
        db.from("cup_qualification_runs").select("id,season_id,status,approved_at,generated_at").eq("status", "approved").order("generated_at", { ascending: false }),
        db.from("cup_external_entries").select("competition_id,status"),
      ]);
      if (editionResult.error) throw editionResult.error;
      if (ruleResult.error) throw ruleResult.error;
      if (runResult.error) throw runResult.error;
      if (entryResult.error) throw entryResult.error;
      const approvedRuns = (runResult.data ?? []) as Run[];
      const approvedRunIds = approvedRuns.map(run => run.id);
      const qualificationResult = approvedRunIds.length
        ? await db.from("cup_qualification_entries").select("run_id,cup_type_slug,qualification_source").in("run_id", approvedRunIds)
        : { data: [], error: null };
      if (qualificationResult.error) throw qualificationResult.error;
      const [outcomeResult, internationalResult] = await Promise.all([
        approvedRunIds.length
          ? db.from("cup_outcome_qualification_entries").select("run_id,target_cup_type_slug,model_id,source_competition_id,source_division_id").in("run_id", approvedRunIds)
          : Promise.resolve({ data: [], error: null }),
        approvedRunIds.length
          ? db.from("cup_international_qualification_entries").select("run_id,cup_type_slug,model_id,country_name_snapshot,continent_snapshot,models(status,adult_eligibility_confirmed,eligibility_verified_at)").in("run_id", approvedRunIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (outcomeResult.error) throw outcomeResult.error;
      if (internationalResult.error) throw internationalResult.error;
      setEditions((editionResult.data ?? []) as unknown as Edition[]);
      setRules((ruleResult.data ?? []) as Rule[]);
      setRuns((runResult.data ?? []) as Run[]);
      setExternalEntries((entryResult.data ?? []) as ExternalEntry[]);
      setQualificationEntries((qualificationResult.data ?? []) as QualificationEntry[]);
      setOutcomeEntries((outcomeResult.data ?? []) as OutcomeEntry[]);
      setInternationalEntries((internationalResult.data ?? []) as InternationalEntry[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load cup draw readiness.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const leagueSnapshotPathways = new Set(["models-league-cup", "models-champions-cup", "models-duel-cup"]);

  return (
    <main className="min-h-screen bg-[#081426] px-5 py-10 text-[#eaf2fc] sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/admin/cups/" className="text-sm font-bold text-[#00d9ff]">← Cups management</Link>
        <p className="mt-8 text-xs font-black tracking-[.25em] text-[#ffb52e]">LRML · COMMISSIONER WORKSPACE</p>
        <h1 className="mt-3 text-4xl font-black">Cup draw readiness</h1>
        <p className="mt-4 max-w-3xl leading-7 text-[#a9bfd8]">Review the approved regulations and qualification sources before any cup draw is created. This workspace is a readiness check only: it does not assign entrants, create groups, generate pairings or publish fixtures. Passing these checks is not permission to conduct a draw. A separate Commissioner authorization and draw-record workflow must be completed before any official draw is treated as valid.</p>
        {loading && <p className="mt-8">Checking Commissioner access…</p>}
        {!loading && !authorized && <section className="mt-8 rounded-2xl border border-[#805f35] bg-[#10233d] p-6"><h2 className="font-bold text-[#ffb52e]">Commissioner access required.</h2><Link href="/register/" className="mt-3 inline-block text-sm text-[#00d9ff]">Sign in →</Link></section>}
        {authorized && <>
          {error && <p role="alert" className="mt-5 rounded-xl border border-red-500/40 p-4 text-sm text-red-200">{error}</p>}
          <section className="mt-8 rounded-2xl border border-[#805f35] bg-[#10233d] p-5"><h2 className="font-black text-[#ffcf70]">Readiness is not draw authorization</h2><p className="mt-2 text-sm leading-6 text-[#a9bfd8]">The checks below confirm that selected approved records exist and that required sections are populated. They do not validate the substance of every rule, resolve duplicate entrants, authorize a draw, create groups or pairings, or publish fixtures. Do not conduct or announce an official draw based on this page alone.</p></section>
          <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
            <h2 className="text-xl font-black">Season cup editions</h2>
            {editions.length === 0 ? <p className="mt-4 text-sm text-[#a9bfd8]">No cup editions have been created yet.</p> : <div className="mt-4 space-y-3">{editions.map(edition => {
              const approvedRule = rules.find(rule => rule.competition_id === edition.id);\n              const isGroupStage = edition.cup_types?.format === "group_stage";\n              const groupRegulationSections = approvedRule ? [\n                { label: "Group format and stages", value: approvedRule.format_details },\n                { label: "Draw and seeding method", value: approvedRule.draw_method },\n                { label: "Progression rules", value: approvedRule.progression_rules },\n                { label: "Tie-break order", value: approvedRule.tie_break_rules },\n                { label: "Full regulations", value: approvedRule.regulations },\n              ] : [];\n              const groupRegulationsComplete = isGroupStage && groupRegulationSections.every(section => section.value?.trim());
              const approvedRun = runs.find(run => run.season_id === edition.season_id);
              const hasLeagueSnapshotPathway = leagueSnapshotPathways.has(edition.cup_type_slug);
              const isChallengeCup = edition.cup_type_slug === "models-challenge-cup";
              const snapshotRows = approvedRun ? qualificationEntries.filter(entry => entry.run_id === approvedRun.id && entry.cup_type_slug === edition.cup_type_slug) : [];
              const challengeLeagueSnapshot = snapshotRows.filter(entry => entry.qualification_source === "league_membership").length;
              const challengeExternalSnapshot = snapshotRows.filter(entry => entry.qualification_source === "external_registration").length;
              const challengeEntries = externalEntries.filter(entry => entry.competition_id === edition.id);
              const approvedExternal = challengeEntries.filter(entry => entry.status === "approved").length;
              const pendingExternal = challengeEntries.filter(entry => entry.status === "pending").length;
              const rejectedExternal = challengeEntries.filter(entry => entry.status === "rejected").length;
              const leaguePositionSnapshot = snapshotRows.filter(entry => entry.qualification_source === "league_position").length;
              const expectedLeaguePositionCount = edition.cup_type_slug === "models-champions-cup" || edition.cup_type_slug === "models-duel-cup" ? 18 : 0;
              const leaguePositionPathwayReady = Boolean(approvedRun && expectedLeaguePositionCount > 0 && leaguePositionSnapshot === expectedLeaguePositionCount);
              const outcomePathwayRows = approvedRun ? outcomeEntries.filter(entry => entry.run_id === approvedRun.id && entry.target_cup_type_slug === edition.cup_type_slug) : [];
              const outcomePathwayModels = new Set(outcomePathwayRows.map(entry => entry.model_id));
              const outcomePathwayReady = outcomePathwayRows.length === 9 && outcomePathwayModels.size === 9;
              const isSeasonRaiser = edition.cup_type_slug === "models-season-raiser-shield";
              const isInternational = ["models-nations-cup", "models-intercontinental-cup", "models-world-cup"].includes(edition.cup_type_slug);
              const internationalRows = approvedRun ? internationalEntries.filter(entry => entry.run_id === approvedRun.id && entry.cup_type_slug === edition.cup_type_slug) : [];
              const internationalModels = new Set(internationalRows.map(entry => entry.model_id));
              const internationalModelCounts = internationalRows.reduce<Record<string, number>>((counts, entry) => {
                counts[entry.model_id] = (counts[entry.model_id] ?? 0) + 1;
                return counts;
              }, {});
              const duplicateInternationalModels = Object.entries(internationalModelCounts).filter(([, count]) => count > 1);
              const duplicateInternationalEntryCount = duplicateInternationalModels.reduce((total, [, count]) => total + count - 1, 0);
              const internationalEligibilityIssues = internationalRows.filter(entry => !entry.models || entry.models.status !== "approved" || entry.models.adult_eligibility_confirmed !== true || !entry.models.eligibility_verified_at);              const internationalEligibilityIssueCounts = {
                missingModel: internationalEligibilityIssues.filter(entry => !entry.models).length,
                notApproved: internationalEligibilityIssues.filter(entry => Boolean(entry.models && entry.models.status !== "approved")).length,
                adultUnconfirmed: internationalEligibilityIssues.filter(entry => Boolean(entry.models && entry.models.adult_eligibility_confirmed !== true)).length,
                missingTimestamp: internationalEligibilityIssues.filter(entry => Boolean(entry.models && !entry.models.eligibility_verified_at)).length,
              };
              const internationalCountries = new Set(internationalRows.map(entry => entry.country_name_snapshot));
              const internationalContinents = new Set(internationalRows.map(entry => entry.continent_snapshot));
              const internationalReady = internationalRows.length > 0 && internationalModels.size === internationalRows.length &&
                (edition.cup_type_slug !== "models-nations-cup" || internationalCountries.size > 0) &&
                (edition.cup_type_slug !== "models-intercontinental-cup" || internationalContinents.size > 0);
              const seasonRaiserCupWinners = outcomePathwayRows.filter(entry => entry.source_competition_id !== null);
              const seasonRaiserDivisionWinners = outcomePathwayRows.filter(entry => entry.source_division_id !== null);
              const seasonRaiserReady = seasonRaiserCupWinners.length === 2 && seasonRaiserDivisionWinners.length === 6;
              const completeSourceReady = edition.cup_type_slug === "models-league-cup"
                ? Boolean(approvedRun && snapshotRows.length === 60)
                : isChallengeCup
                  ? Boolean(approvedRun && challengeLeagueSnapshot === 60 && challengeExternalSnapshot === approvedExternal)
                  : isSeasonRaiser
                    ? Boolean(approvedRun && seasonRaiserReady)
                    : isInternational
                      ? Boolean(approvedRun && internationalReady && internationalEligibilityIssues.length === 0)
                      : false;
              return <article key={edition.id} className="rounded-xl border border-[#365575] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-black">{edition.cup_types?.name ?? edition.cup_type_slug}</h3><p className="mt-1 text-xs text-[#8ca9c8]">{edition.seasons?.name ?? "Season"} · {edition.cup_types?.format === "group_stage" ? "Group stage" : "Knockout"} · {edition.status.replaceAll("_", " ")}</p></div><span className={approvedRule && completeSourceReady ? "text-xs font-black text-[#8ee7b0]" : "text-xs font-black text-[#ffcf70]"}>{approvedRule && completeSourceReady && (!isGroupStage || groupRegulationsComplete) ? "Checks passed · authorization still required" : "Not ready for draw"}</span></div>
                <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                  <p className="text-[#b8cbe0]">Approved regulations: <strong className={approvedRule ? "text-[#8ee7b0]" : "text-[#ffcf70]"}>{approvedRule ? "Yes" : "No"}</strong></p>
                  <p className="text-[#b8cbe0]">Approved qualification snapshot: <strong className={approvedRun ? "text-[#8ee7b0]" : "text-[#ffcf70]"}>{approvedRun ? "Available" : "Not available"}</strong></p>
                </div>
                {isChallengeCup && <div className="mt-4 rounded-lg border border-[#365575] bg-[#0b1b30] p-4">
                  <h4 className="text-sm font-black text-[#00d9ff]">External registration pathway</h4>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                    <p className="text-[#b8cbe0]">Approved <strong className="block text-lg text-[#8ee7b0]">{approvedExternal}</strong></p>
                    <p className="text-[#b8cbe0]">Pending <strong className="block text-lg text-[#ffcf70]">{pendingExternal}</strong></p>
                    <p className="text-[#b8cbe0]">Rejected <strong className="block text-lg text-[#a9bfd8]">{rejectedExternal}</strong></p>
                  </div>
                  <div className="mt-4 border-t border-[#365575] pt-3 text-sm text-[#b8cbe0]">
                    <p>Approved snapshot: <strong className="text-[#8ee7b0]">{approvedRun ? `${snapshotRows.length} Challenge Cup entries` : "No approved snapshot"}</strong></p>
                    <p className="mt-1 text-xs text-[#a9bfd8]">Snapshot breakdown: {challengeLeagueSnapshot} league + {challengeExternalSnapshot} external. Current approved external registrations: {approvedExternal}.</p>
                    {approvedRun && challengeExternalSnapshot !== approvedExternal && <p className="mt-2 text-xs font-bold text-[#ffcf70]">Snapshot is out of date. Regenerate, review and approve qualifications before draw setup.</p>}
                  </div>
                  <p className="mt-3 text-xs leading-5 text-[#a9bfd8]">Only entries present in the approved season snapshot count toward draw readiness; newly approved applications require a refreshed snapshot.</p>
                  <Link href="/admin/cups/challenge-entries/" className="mt-3 inline-block text-sm font-bold text-[#00d9ff]">Review external entries →</Link>
                </div>}
                {isGroupStage && <div className="mt-3 rounded-lg border border-[#365575] bg-[#0b1b30] p-4 text-sm">\n                  <h4 className="font-black text-[#00d9ff]">Approved group-stage regulation checks</h4>\n                  <div className="mt-3 grid gap-2 sm:grid-cols-2">{groupRegulationSections.map(section => <p key={section.label} className="text-[#b8cbe0]"><strong className={section.value?.trim() ? "text-[#8ee7b0]" : "text-[#ffcf70]"}>{section.value?.trim() ? "Recorded" : "Missing"}</strong> · {section.label}</p>)}</div>\n                  <p className="mt-3 text-xs leading-5 text-[#a9bfd8]">{groupRegulationsComplete ? "All required group-stage regulation sections are present in the approved record. The Commissioner must still verify the actual group counts, draw constraints, progression and tie-break wording before authorising any draw." : "A complete approved regulation record is required. No group sizes, seeding, advancement quotas, fixture formats or tie-break rules are inferred by this check."}</p>\n                  <Link href="/admin/cups/regulations/" className="mt-3 inline-block text-sm font-bold text-[#00d9ff]">Review cup regulations →</Link>\n                </div>}\n                {isInternational && <div className="mt-3 rounded-lg border border-[#365575] bg-[#0b1b30] p-4 text-sm">
                  <h4 className="font-black text-[#00d9ff]">International qualification snapshot</h4>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <p className="text-[#b8cbe0]">Entries <strong className="block text-lg text-[#eaf2fc]">{internationalRows.length}</strong></p>
                    <p className="text-[#b8cbe0]">Countries <strong className="block text-lg text-[#eaf2fc]">{internationalCountries.size}</strong></p>
                    <p className="text-[#b8cbe0]">Continents <strong className="block text-lg text-[#eaf2fc]">{internationalContinents.size}</strong></p>
                  </div>
                  <p className="mt-3 text-xs leading-5 text-[#a9bfd8]">{!internationalReady ? "Generate international entries after every eligible model has an active country-registry mapping. An empty or missing snapshot is not draw-ready." : internationalEligibilityIssues.length > 0 ? internationalEligibilityIssues.length + " saved entries have unresolved current model-eligibility flags. Review them before draw readiness can pass." : "A non-empty international entry snapshot is available and every saved entrant currently has approved status, confirmed adult eligibility and a verification timestamp. Competition-specific group sizes, draw rules and fixtures still require approved regulations and a separate draw workflow."}</p>
                  {duplicateInternationalModels.length > 0 && <div className="mt-3 rounded-lg border border-red-400/40 bg-red-950/20 p-3">
                    <p className="text-sm font-bold text-red-200">{duplicateInternationalModels.length} model(s) appear more than once, creating {duplicateInternationalEntryCount} extra entrant row(s).</p>
                    <p className="mt-1 text-xs text-[#b8cbe0]">Duplicate model IDs: {duplicateInternationalModels.map(([modelId, count]) => modelId + " (" + count + " rows)").join(", ")}</p>
                    <p className="mt-1 text-xs text-[#a9bfd8]">Resolve duplicate snapshot rows through the approved qualification review process; this readiness check does not delete or alter entries.</p>
                  </div>}                  {internationalEligibilityIssues.length > 0 && <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <p className="rounded-lg border border-[#365575] p-2 text-xs text-[#b8cbe0]">Missing model <strong className="block text-base text-[#ffcf70]">{internationalEligibilityIssueCounts.missingModel}</strong></p>
                    <p className="rounded-lg border border-[#365575] p-2 text-xs text-[#b8cbe0]">Not approved <strong className="block text-base text-[#ffcf70]">{internationalEligibilityIssueCounts.notApproved}</strong></p>
                    <p className="rounded-lg border border-[#365575] p-2 text-xs text-[#b8cbe0]">Adult eligibility <strong className="block text-base text-[#ffcf70]">{internationalEligibilityIssueCounts.adultUnconfirmed}</strong></p>
                    <p className="rounded-lg border border-[#365575] p-2 text-xs text-[#b8cbe0]">Missing timestamp <strong className="block text-base text-[#ffcf70]">{internationalEligibilityIssueCounts.missingTimestamp}</strong></p>
                  </div>}
                  {internationalEligibilityIssues.length > 0 && <Link href="/admin/cups/international-qualifications/" className="mt-3 inline-block text-sm font-bold text-[#ffcf70]">Review international eligibility flags →</Link>}
                  <Link href="/admin/cups/international-qualifications/" className="mt-3 inline-block text-sm font-bold text-[#00d9ff]">Manage international qualifications →</Link>
                </div>}
                {isSeasonRaiser && <div className="mt-3 rounded-lg border border-[#365575] bg-[#0b1b30] p-4 text-sm">
                  <p className="text-[#b8cbe0]">Official qualification entries: <strong className={seasonRaiserReady ? "text-[#8ee7b0]" : "text-[#ffcf70]"}>{seasonRaiserCupWinners.length}/2 cup winners · {seasonRaiserDivisionWinners.length}/6 division champions</strong></p>
                  <p className="mt-2 text-xs leading-5 text-[#ffcf70]">{seasonRaiserReady ? "All eight required qualification routes are present. Duplicate models across routes are still visible and must be reviewed." : "Refresh qualification pathways after both cup outcomes are declared and every division has ten models with 18 completed matches and a unique highest-points leader. Tied divisions remain unresolved."}</p>
                  <Link href="/admin/cups/outcome-qualifications/" className="mt-3 inline-block text-sm font-bold text-[#00d9ff]">Manage Season Raiser qualification →</Link>
                </div>}
                {(edition.cup_type_slug === "models-champions-cup" || edition.cup_type_slug === "models-duel-cup") && <div className="mt-3 rounded-lg border border-[#365575] bg-[#0b1b30] p-4 text-sm">
                  <p className="text-[#b8cbe0]">Official cup-outcome pathways: <strong className={outcomePathwayReady ? "text-[#8ee7b0]" : "text-[#ffcf70]"}>{outcomePathwayRows.length} / 9 source outcomes</strong> · {outcomePathwayModels.size} distinct models</p>
                  <p className="mt-2 text-xs leading-5 text-[#ffcf70]">{outcomePathwayReady ? "All nine other cup outcomes are represented with distinct models." : "Generate or refresh winner / runner-up pathways after official outcomes are declared. Nine completed source cups and nine distinct models are required."}</p>
                  <Link href="/admin/cups/outcome-qualifications/" className="mt-3 inline-block text-sm font-bold text-[#00d9ff]">Manage winner / runner-up pathways →</Link>
                </div>}
                {hasLeagueSnapshotPathway && edition.cup_type_slug !== "models-league-cup" && <div className="mt-3 rounded-lg border border-[#365575] bg-[#0b1b30] p-4 text-sm">
                  <p className="text-[#b8cbe0]">League-position qualifiers in approved snapshot: <strong className={leaguePositionPathwayReady ? "text-[#8ee7b0]" : "text-[#ffcf70]"}>{leaguePositionSnapshot} / {expectedLeaguePositionCount}</strong></p>
                  <p className="mt-2 text-xs leading-5 text-[#ffcf70]">The approved snapshot covers only the league-position pathway. {edition.cup_type_slug === "models-champions-cup" ? "Cup winners" : "Cup runners-up"} remain a separate required source and must be verified before the competition can be draw-ready.</p>
                </div>}
                {!hasLeagueSnapshotPathway && !isChallengeCup && !isSeasonRaiser && <p className="mt-3 text-xs leading-5 text-[#ffcf70]">This competition needs its dedicated approved entry pathway; the current league-table snapshot is not treated as a complete entrant list.</p>}
                {edition.cup_type_slug === "models-league-cup" && !approvedRun && <p className="mt-3 text-xs leading-5 text-[#ffcf70]">Generate, review and approve the season qualification snapshot before proceeding.</p>}
                {!approvedRule && <p className="mt-2 text-xs leading-5 text-[#ffcf70]">Complete and approve this edition's regulations before draw setup.</p>}
              </article>;
            })}</div>}
          </section>
          <section className="mt-8 rounded-2xl border border-[#805f35] bg-[#10233d] p-6">
            <h2 className="font-black text-[#ffcf70]">Qualification sources still required</h2>
            <p className="mt-2 text-sm leading-6 text-[#a9bfd8]">These routes are deliberately blocked from automatic draw entry until LRML has approved source records for them.</p>
            <ul className="mt-4 space-y-3">{pending.map(item => <li key={item.cup} className="border-t border-[#365575] pt-3"><strong className="text-sm">{item.cup}</strong><p className="mt-1 text-sm text-[#a9bfd8]">{item.detail}</p></li>)}</ul>
          </section>
          <div className="mt-6 flex flex-wrap gap-3"><Link href="/admin/cups/qualifications/" className="rounded-full border border-[#00d9ff]/50 px-5 py-3 text-sm font-bold text-[#00d9ff]">Qualification engine</Link><Link href="/admin/cups/regulations/" className="rounded-full border border-[#ffb52e]/50 px-5 py-3 text-sm font-bold text-[#ffcf70]">Cup regulations</Link></div>
        </>}
      </div>
    </main>
  );
}

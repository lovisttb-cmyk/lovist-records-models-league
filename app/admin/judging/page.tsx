"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Season = { id: string; name: string; status: string };
type Criterion = { criterion_key: string; criterion_name: string; weight: number; display_order: number };
type Membership = { model_id: string; division_id: number };
type Fixture = { id: string; round_number: number; status: string };
type Participant = { fixture_id: string; model_id: string };
type Assignment = { fixture_id: string; judge_id: string };
type Assessment = {
  fixture_id: string; model_id: string; judge_id: string;
  photogenic_score: number; runway_score: number; confidence_score: number;
  creativity_score: number; commercial_score: number; professionalism_score: number;
};
type Model = { id: string; public_name: string };
type Division = { id: number; name: string };
type ScoreRow = {
  modelId: string; modelName: string; divisionName: string;
  weighted: number | null; criteria: Record<string, number | null>;
  fixtures: number; completedFixtures: number; expected: number; submitted: number;
  coverage: number; final: boolean;
};

const criterionKeys = ["photogenic_score","runway_score","confidence_score","creativity_score","commercial_score","professionalism_score"] as const;
const weights: Record<(typeof criterionKeys)[number], number> = {
  photogenic_score: 20, runway_score: 20, confidence_score: 15,
  creativity_score: 15, commercial_score: 15, professionalism_score: 15,
};

async function fetchChunked<T>(
  ids: string[],
  load: (chunk: string[], from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const output: T[] = [];
  for (let i = 0; i < ids.length; i += 80) {
    const chunk = ids.slice(i, i + 80);
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await load(chunk, offset, offset + 999);
      if (error) throw new Error(error.message);
      const rows = data ?? [];
      output.push(...rows);
      if (rows.length < 1000) break;
    }
  }
  return output;
}

export default function CommissionerJudgingPage() {
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [seasonId, setSeasonId] = useState("");
  const [criteria, setCriteria] = useState<Criterion[]>([]);
  const [rows, setRows] = useState<ScoreRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function checkAccess() {
      try {
        const db = getSupabaseBrowserClient();
        const { data: authData, error: authError } = await db.auth.getUser();
        if (authError) throw authError;
        if (!authData.user) throw new Error("Sign in with the LRML Commissioner account.");
        const { data: profile, error: profileError } = await db.from("profiles").select("account_role").eq("id", authData.user.id).maybeSingle();
        if (profileError) throw profileError;
        if (profile?.account_role !== "commissioner") throw new Error("Commissioner access is required to view official judging scores.");
        const [seasonResult, criterionResult] = await Promise.all([
          db.from("seasons").select("id,name,status").order("created_at", { ascending: false }),
          db.from("lrml_judging_criteria").select("criterion_key,criterion_name,weight,display_order").order("display_order"),
        ]);
        if (seasonResult.error) throw seasonResult.error;
        if (criterionResult.error) throw criterionResult.error;
        if (!active) return;
        setAuthorized(true);
        setSeasons((seasonResult.data ?? []) as Season[]);
        setCriteria((criterionResult.data ?? []) as Criterion[]);
        if (seasonResult.data?.length) setSeasonId(seasonResult.data[0].id);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to verify Commissioner access.");
      } finally {
        if (active) setChecking(false);
      }
    }
    void checkAccess();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!authorized || !seasonId) return;
    let active = true;
    async function loadScores() {
      setLoading(true);
      setError("");
      try {
        const db = getSupabaseBrowserClient();
        const [membershipResult, fixtureResult] = await Promise.all([
          db.from("division_memberships").select("model_id,division_id").eq("season_id", seasonId),
          db.from("fixtures").select("id,round_number,status").eq("season_id", seasonId).order("round_number"),
        ]);
        if (membershipResult.error) throw membershipResult.error;
        if (fixtureResult.error) throw fixtureResult.error;
        const memberships = (membershipResult.data ?? []) as Membership[];
        const fixtures = (fixtureResult.data ?? []) as Fixture[];
        const fixtureIds = fixtures.map((fixture) => fixture.id);
        const modelIds = [...new Set(memberships.map((membership) => membership.model_id))];
        const divisionIds = [...new Set(memberships.map((membership) => membership.division_id))];
        if (!fixtureIds.length || !modelIds.length) {
          if (active) setRows([]);
          return;
        }
        const [participantRows, assignmentRows, assessmentRows, modelResult, divisionResult] = await Promise.all([
          fetchChunked<Participant>(fixtureIds, (chunk, from, to) => db.from("fixture_participants").select("fixture_id,model_id").in("fixture_id", chunk).range(from, to)),
          fetchChunked<Assignment>(fixtureIds, (chunk, from, to) => db.from("fixture_judge_assignments").select("fixture_id,judge_id").in("fixture_id", chunk).range(from, to)),
          fetchChunked<Assessment>(fixtureIds, (chunk, from, to) => db.from("assessments").select("fixture_id,model_id,judge_id,photogenic_score,runway_score,confidence_score,creativity_score,commercial_score,professionalism_score").in("fixture_id", chunk).range(from, to)),
          db.from("models").select("id,public_name").in("id", modelIds),
          db.from("divisions").select("id,name").in("id", divisionIds),
        ]);
        if (modelResult.error) throw modelResult.error;
        if (divisionResult.error) throw divisionResult.error;
        const modelNames = new Map(((modelResult.data ?? []) as Model[]).map((model) => [model.id, model.public_name]));
        const divisionNames = new Map(((divisionResult.data ?? []) as Division[]).map((division) => [division.id, division.name]));
        const fixtureById = new Map(fixtures.map((fixture) => [fixture.id, fixture]));
        const participantsByModel = new Map<string, string[]>();
        for (const participant of participantRows) {
          const list = participantsByModel.get(participant.model_id) ?? [];
          list.push(participant.fixture_id);
          participantsByModel.set(participant.model_id, list);
        }
        const judgesByFixture = new Map<string, Set<string>>();
        for (const assignment of assignmentRows) {
          const set = judgesByFixture.get(assignment.fixture_id) ?? new Set<string>();
          set.add(assignment.judge_id);
          judgesByFixture.set(assignment.fixture_id, set);
        }
        const assessmentsByModelFixture = new Map<string, Assessment[]>();
        for (const assessment of assessmentRows) {
          const assigned = judgesByFixture.get(assessment.fixture_id);
          if (!assigned?.has(assessment.judge_id)) continue;
          const key = assessment.model_id + ":" + assessment.fixture_id;
          const list = assessmentsByModelFixture.get(key) ?? [];
          list.push(assessment);
          assessmentsByModelFixture.set(key, list);
        }
        const scoreRows: ScoreRow[] = memberships.map((membership) => {
          const modelFixtures = participantsByModel.get(membership.model_id) ?? [];
          const modelAssessments: Assessment[] = [];
          let expected = 0;
          let submitted = 0;
          let completedFixtures = 0;
          let assessmentCoverageComplete = modelFixtures.length > 0;
          for (const fixtureId of modelFixtures) {
            const fixture = fixtureById.get(fixtureId);
            if (fixture?.status === "completed") completedFixtures += 1;
            const assignedCount = judgesByFixture.get(fixtureId)?.size ?? 0;
            const fixtureAssessments = assessmentsByModelFixture.get(membership.model_id + ":" + fixtureId) ?? [];
            expected += assignedCount;
            submitted += fixtureAssessments.length;
            modelAssessments.push(...fixtureAssessments);
            if (assignedCount === 0 || fixtureAssessments.length !== assignedCount) assessmentCoverageComplete = false;
          }
          const averages: Record<string, number | null> = {};
          for (const key of criterionKeys) {
            const values = modelAssessments.map((assessment) => Number(assessment[key])).filter(Number.isFinite);
            averages[key] = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
          }
          const hasAllCriteria = criterionKeys.every((key) => averages[key] !== null);
          const weighted = hasAllCriteria
            ? criterionKeys.reduce((sum, key) => sum + (averages[key] as number) * weights[key] / 100, 0)
            : null;
          const final = modelFixtures.length > 0 && completedFixtures === modelFixtures.length && assessmentCoverageComplete && expected > 0 && submitted === expected;
          return {
            modelId: membership.model_id,
            modelName: modelNames.get(membership.model_id) ?? "Model",
            divisionName: divisionNames.get(membership.division_id) ?? "Division",
            weighted: weighted === null ? null : Math.round(weighted * 100) / 100,
            criteria: averages,
            fixtures: modelFixtures.length,
            completedFixtures,
            expected,
            submitted,
            coverage: expected ? Math.round(submitted / expected * 1000) / 10 : 0,
            final,
          };
        });
        scoreRows.sort((a, b) => (b.weighted ?? -1) - (a.weighted ?? -1) || a.divisionName.localeCompare(b.divisionName) || a.modelName.localeCompare(b.modelName));
        if (active) setRows(scoreRows);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to calculate judging scores.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadScores();
    return () => { active = false; };
  }, [authorized, seasonId]);

  const weightTotal = useMemo(() => criteria.reduce((sum, criterion) => sum + Number(criterion.weight), 0), [criteria]);

  return (
    <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="border-b border-[#eadfcf] pb-6">
          <Link href="/admin/" className="text-xs font-black tracking-[0.2em] text-[#a56d20]">LOVIST RECORDS · COMMISSIONER DASHBOARD</Link>
          <p className="mt-3 text-xs font-bold tracking-[0.2em] text-[#d87925]">OFFICIAL COMPETITION SCORING</p>
          <h1 className="mt-1 text-3xl font-black text-[#4b2b20] sm:text-4xl">Judging framework & scores</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-[#78675c]">The approved weights are applied to the average submitted judge scores for each model in the selected season. Scores remain separate from match results, points and division standings.</p>
        </header>
        {checking && <p className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8 text-sm text-[#78675c]">Verifying Commissioner access…</p>}
        {!checking && !authorized && <section className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-8"><h2 className="font-extrabold text-[#4b2b20]">Commissioner access required</h2><p className="mt-2 text-sm text-[#78675c]">{error || "Sign in with the Commissioner account."}</p><Link href="/register/" className="mt-4 inline-flex rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white">Sign in to LRML</Link></section>}
        {!checking && authorized && <>
          <section className="mt-7 rounded-2xl border border-[#eadfcf] bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-black tracking-[0.18em] text-[#d18a25]">APPROVED STANDARD</p><h2 className="mt-1 text-xl font-black text-[#4b2b20]">Six judging criteria</h2></div><span className="rounded-full bg-[#f5ead7] px-3 py-2 text-sm font-black text-[#70452d]">Total weight: {weightTotal}%</span></div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{criteria.map((criterion) => <div key={criterion.criterion_key} className="flex items-center justify-between rounded-xl bg-[#fffaf2] px-4 py-3"><span className="text-sm font-semibold text-[#4b2b20]">{criterion.criterion_name}</span><span className="text-lg font-black tabular-nums text-[#a56d20]">{Number(criterion.weight)}%</span></div>)}</div>
          </section>
          <section className="mt-7 flex flex-wrap items-end justify-between gap-4">
            <div><p className="text-xs font-black tracking-[0.18em] text-[#d18a25]">SEASON PERFORMANCE</p><h2 className="mt-1 text-2xl font-black text-[#4b2b20]">Model judging scores</h2></div>
            <label className="text-xs font-bold tracking-wide text-[#78675c]">SELECT SEASON<select value={seasonId} onChange={(event) => setSeasonId(event.target.value)} className="mt-2 min-w-64 rounded-xl border border-[#dfd2c2] bg-white px-4 py-3 text-sm font-normal text-[#35271f]">{seasons.map((season) => <option key={season.id} value={season.id}>{season.name} · {season.status}</option>)}</select></label>
          </section>
          {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
          {loading ? <p className="mt-5 rounded-2xl border border-[#eadfcf] bg-white p-8 text-sm text-[#78675c]">Calculating season assessments…</p> : rows.length === 0 ? <p className="mt-5 rounded-2xl border border-dashed border-[#d8c8b5] bg-white p-10 text-center text-sm text-[#78675c]">No model placements or fixtures are available for this season yet.</p> : <div className="mt-5 overflow-x-auto rounded-2xl border border-[#eadfcf] bg-white">
            <table className="min-w-[1180px] w-full text-left text-sm">
              <thead className="bg-[#4b2b20] text-white"><tr><th className="px-4 py-4">Model</th><th className="px-3 py-4">Division</th><th className="px-3 py-4">Weighted score</th><th className="px-3 py-4">Photogenic</th><th className="px-3 py-4">Runway</th><th className="px-3 py-4">Confidence</th><th className="px-3 py-4">Creativity</th><th className="px-3 py-4">Commercial</th><th className="px-3 py-4">Professionalism</th><th className="px-3 py-4">Assessment coverage</th><th className="px-4 py-4">Status</th></tr></thead>
              <tbody>{rows.map((row) => <tr key={row.modelId} className="border-t border-[#f0e6da]"><td className="px-4 py-4 font-bold text-[#4b2b20]">{row.modelName}</td><td className="px-3 py-4 text-[#78675c]">{row.divisionName}</td><td className="px-3 py-4 font-black tabular-nums text-[#a56d20]">{row.weighted === null ? "—" : row.weighted.toFixed(2)}</td>{criterionKeys.map((key) => <td key={key} className="px-3 py-4 tabular-nums text-[#4b2b20]">{row.criteria[key] === null ? "—" : (row.criteria[key] as number).toFixed(1)}</td>)}<td className="px-3 py-4 tabular-nums text-[#4b2b20]">{row.submitted}/{row.expected} · {row.coverage}%<p className="mt-1 text-xs text-[#78675c]">{row.completedFixtures}/{row.fixtures} fixtures completed</p></td><td className="px-4 py-4"><span className={row.final ? "rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-800" : "rounded-full bg-[#fff2d8] px-3 py-1 text-xs font-bold text-[#9a6418]"}>{row.final ? "Final" : "Provisional"}</span></td></tr>)}</tbody>
            </table>
          </div>}
          <p className="mt-4 text-xs leading-5 text-[#78675c]">A score is marked Final only after every fixture involving the model is completed and every judge assigned to those fixtures has submitted an assessment. Until then, the weighted score is provisional. This report does not alter official match results or league standings.</p>
        </>}
      </div>
    </main>
  );
}

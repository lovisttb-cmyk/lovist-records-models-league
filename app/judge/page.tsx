"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Fixture = {
  id: string;
  round_number: number;
  divisions: { name: string } | null;
  fixture_participants: { model_id: string; participant_slot: number }[];
};
type ModelOption = { id: string; public_name: string };
type JudgingCriterion = { criterion_key: string; weight: number };

const criteria = [
  ["photogenic_score", "Photogenic / posing"],
  ["runway_score", "Runway"],
  ["confidence_score", "Confidence / presentation"],
  ["creativity_score", "Creativity"],
  ["commercial_score", "Commercial modelling"],
  ["professionalism_score", "Professionalism / discipline"],
] as const;

export default function JudgeAssessmentPage() {
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [criterionWeights, setCriterionWeights] = useState<Record<string, number>>({});
  const [fixtureId, setFixtureId] = useState("");
  const [modelId, setModelId] = useState("");
  const [scores, setScores] = useState<Record<(typeof criteria)[number][0], string>>({
    photogenic_score: "", runway_score: "", confidence_score: "",
    creativity_score: "", commercial_score: "", professionalism_score: "",
  });
  const [comments, setComments] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!authData.user) throw new Error("Sign in with your LRML judge account to continue.");
        const [{ data: profile, error: profileError }, { data: judge, error: judgeError }] = await Promise.all([
          supabase.from("profiles").select("account_role").eq("id", authData.user.id).maybeSingle(),
          supabase.from("judges").select("id,is_active").eq("user_id", authData.user.id).maybeSingle(),
        ]);
        if (profileError) throw profileError;
        if (judgeError) throw judgeError;
        if (profile?.account_role !== "judge" || !judge?.is_active) {
          throw new Error("This area is available only to judges whose LRML judging access has been activated.");
        }
        const { data: weightRows, error: weightError } = await supabase.from("lrml_judging_criteria").select("criterion_key,weight").order("display_order");
        if (weightError) throw weightError;
        if (!active) return;
        setCriterionWeights(Object.fromEntries(((weightRows ?? []) as JudgingCriterion[]).map((row) => [row.criterion_key, Number(row.weight)])));
        setAuthorized(true);
        const { data: assignments, error: assignmentError } = await supabase
          .from("fixture_judge_assignments")
          .select("fixture_id")
          .eq("judge_id", judge.id);
        if (assignmentError) throw assignmentError;
        const assignedFixtureIds = (assignments ?? []).map((assignment) => assignment.fixture_id as string);
        if (!assignedFixtureIds.length) {
          setFixtures([]);
          setModels([]);
          return;
        }
        const { data: fixtureData, error: fixtureError } = await supabase
          .from("fixtures")
          .select("id,round_number,divisions(name),fixture_participants(model_id,participant_slot)")
          .eq("status", "in_progress")
          .in("id", assignedFixtureIds)
          .order("round_number", { ascending: true });
        if (fixtureError) throw fixtureError;
        const available = (fixtureData ?? []) as unknown as Fixture[];
        setFixtures(available);
        const ids = [...new Set(available.flatMap((fixture) => fixture.fixture_participants.map((participant) => participant.model_id)))];
        if (ids.length) {
          const { data: modelData, error: modelError } = await supabase.from("models").select("id,public_name").in("id", ids);
          if (modelError) throw modelError;
          setModels((modelData ?? []) as ModelOption[]);
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load judge workspace.");
      } finally {
        if (active) setChecking(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  const selectedFixture = fixtures.find((fixture) => fixture.id === fixtureId);
  const eligibleModelIds = new Set(selectedFixture?.fixture_participants.map((participant) => participant.model_id) ?? []);
  const eligibleModels = models.filter((model) => eligibleModelIds.has(model.id));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!fixtureId || !modelId) {
      setError("Choose an in-progress fixture and a participating model.");
      return;
    }
    if (criteria.some(([key]) => scores[key].trim() === "" || !Number.isFinite(Number(scores[key])) || Number(scores[key]) < 0 || Number(scores[key]) > 100)) {
      setError("Enter a score from 0 to 100 for each of the six judging criteria.");
      return;
    }
    setLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: rpcError } = await supabase.rpc("lrml_submit_assessment", {
        p_fixture_id: fixtureId,
        p_model_id: modelId,
        p_photogenic_score: Number(scores.photogenic_score),
        p_runway_score: Number(scores.runway_score),
        p_confidence_score: Number(scores.confidence_score),
        p_creativity_score: Number(scores.creativity_score),
        p_commercial_score: Number(scores.commercial_score),
        p_professionalism_score: Number(scores.professionalism_score),
        p_comments: comments.trim() || null,
      });
      if (rpcError) throw rpcError;
      setMessage("Assessment submitted successfully. You may revise your assessment while the fixture remains in progress.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Assessment could not be submitted.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#081426]">
      <header className="border-b border-[#24415f] bg-[#10233d] px-6 py-5"><div className="mx-auto flex max-w-5xl items-center justify-between"><Link href="/" className="font-black tracking-[0.18em] text-[#eaf2fc]">LRML</Link><Link href="/account/" className="text-sm font-semibold text-[#55bfff]">My account</Link></div></header>
      <section className="mx-auto max-w-5xl px-6 py-14">
        <p className="text-xs font-black tracking-[0.28em] text-[#00d9ff]">OFFICIAL JUDGING WORKSPACE</p>
        <h1 className="mt-3 text-4xl font-black text-[#eaf2fc]">Judge assessments</h1>
        <p className="mt-4 max-w-2xl leading-7 text-[#a9bfd8]">Submit six individual performance scores for a model participating in an active fixture. Each raw score is recorded on a 0–100 scale; the approved weights are applied to season performance calculations.</p>
        {checking && <p className="mt-8 text-sm text-[#a9bfd8]">Verifying judge access…</p>}
        {!checking && error && !authorized && <p role="alert" className="mt-8 rounded-xl border border-[#7c4c46] bg-[#10233d] p-5 text-sm text-[#ffb52e]">{error}</p>}
        {!checking && authorized && <div className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6 md:p-8">
          {fixtures.length === 0 ? <p className="text-sm leading-6 text-[#a9bfd8]">There are no in-progress fixtures available for assessment at present.</p> : <form onSubmit={submit} className="space-y-6">
            <div className="grid gap-5 md:grid-cols-2">
              <label className="block text-sm font-bold text-[#eaf2fc]">In-progress fixture
                <select required value={fixtureId} onChange={(event) => { setFixtureId(event.target.value); setModelId(""); }} className="mt-2 w-full rounded-xl border border-[#35516f] bg-[#081426] p-3 font-normal">
                  <option value="">Select fixture</option>
                  {fixtures.map((fixture) => <option key={fixture.id} value={fixture.id}>{fixture.divisions?.name ?? "LRML division"} · Round {fixture.round_number}</option>)}
                </select>
              </label>
              <label className="block text-sm font-bold text-[#eaf2fc]">Participating model
                <select required value={modelId} onChange={(event) => setModelId(event.target.value)} disabled={!fixtureId} className="mt-2 w-full rounded-xl border border-[#35516f] bg-[#081426] p-3 font-normal disabled:opacity-50">
                  <option value="">Select model</option>
                  {eligibleModels.map((model) => <option key={model.id} value={model.id}>{model.public_name}</option>)}
                  {(selectedFixture?.fixture_participants ?? []).filter((participant) => !models.some((model) => model.id === participant.model_id)).map((participant) => <option key={participant.model_id} value={participant.model_id}>Registered model · {participant.participant_slot}</option>)}
                </select>
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {criteria.map(([key, label]) => <label key={key} className="block text-sm font-bold text-[#eaf2fc]">{label} <span className="font-normal text-[#a9bfd8]">(0–100 · {criterionWeights[key] ?? 0}% weight)</span><input type="number" min="0" max="100" step="0.1" required value={scores[key]} onChange={(event) => setScores((current) => ({ ...current, [key]: event.target.value }))} className="mt-2 w-full rounded-xl border border-[#35516f] bg-[#081426] p-3 font-normal" /></label>)}
            </div>
            <label className="block text-sm font-bold text-[#eaf2fc]">Judge comments <span className="font-normal text-[#a9bfd8]">(optional, maximum 2,000 characters)</span><textarea value={comments} maxLength={2000} onChange={(event) => setComments(event.target.value)} rows={4} className="mt-2 w-full rounded-xl border border-[#35516f] bg-[#081426] p-3 font-normal" /></label>
            {error && <p role="alert" className="rounded-xl border border-[#7c4c46] bg-[#173553] p-4 text-sm text-[#ffb52e]">{error}</p>}
            {message && <p role="status" className="rounded-xl border border-[#35516f] bg-[#173553] p-4 text-sm text-[#55bfff]">{message}</p>}
            <button type="submit" disabled={loading} className="rounded-full bg-[#ffb52e] px-7 py-3 text-sm font-black text-[#081426] hover:bg-[#e59a1f] disabled:opacity-50">{loading ? "Submitting…" : "Submit assessment"}</button>
          </form>}
        </div>}
      </section>
    </main>
  );
}

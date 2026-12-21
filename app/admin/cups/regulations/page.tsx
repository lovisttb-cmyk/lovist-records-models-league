"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Edition = { id: string; season_id: string; cup_type_slug: string; status: string; seasons: { name: string } | null; cup_types: { name: string; format: "knockout" | "group_stage" } | null };
type Rule = { id: string; competition_id: string; format_details: string; draw_method: string; progression_rules: string; tie_break_rules: string; eligibility_notes: string; regulations: string; status: "draft" | "approved"; approved_at: string | null };
type Draft = Pick<Rule, "format_details" | "draw_method" | "progression_rules" | "tie_break_rules" | "eligibility_notes" | "regulations">;
const emptyDraft: Draft = { format_details: "", draw_method: "", progression_rules: "", tie_break_rules: "", eligibility_notes: "", regulations: "" };

export default function CupRegulationsPage() {
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editions, setEditions] = useState<Edition[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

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
      const [editionResult, ruleResult] = await Promise.all([
        db.from("cup_competitions").select("id,season_id,cup_type_slug,status,seasons(name),cup_types(name,format)").order("created_at", { ascending: false }),
        db.from("cup_competition_rules").select("id,competition_id,format_details,draw_method,progression_rules,tie_break_rules,eligibility_notes,regulations,status,approved_at")
      ]);
      if (editionResult.error) throw editionResult.error;
      if (ruleResult.error) throw ruleResult.error;
      const available = (editionResult.data ?? []) as unknown as Edition[];
      const saved = (ruleResult.data ?? []) as Rule[];
      setEditions(available); setRules(saved);
      setSelectedId(current => available.some(item => item.id === current) ? current : available[0]?.id ?? "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load cup regulations.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  const selected = useMemo(() => editions.find(item => item.id === selectedId) ?? null, [editions, selectedId]);
  const selectedRule = useMemo(() => rules.find(item => item.competition_id === selectedId) ?? null, [rules, selectedId]);

  useEffect(() => {
    if (selectedRule) {
      setDraft({ format_details: selectedRule.format_details, draw_method: selectedRule.draw_method, progression_rules: selectedRule.progression_rules, tie_break_rules: selectedRule.tie_break_rules, eligibility_notes: selectedRule.eligibility_notes, regulations: selectedRule.regulations });
    } else setDraft(emptyDraft);
  }, [selectedId, selectedRule]);

  function change(field: keyof Draft, value: string) { setDraft(current => ({ ...current, [field]: value })); }

  async function save() {
    if (!selected || selectedRule?.status === "approved") return;
    setBusy(true); setError(""); setNotice("");
    try {
      const db = getSupabaseBrowserClient();
      if (selectedRule) {
        const { error: updateError } = await db.from("cup_competition_rules").update({ ...draft, updated_at: new Date().toISOString() }).eq("id", selectedRule.id).eq("status", "draft");
        if (updateError) throw updateError;
      } else {
        const { data: auth } = await db.auth.getUser();
        const { error: insertError } = await db.from("cup_competition_rules").insert({ competition_id: selected.id, ...draft, created_by: auth.user?.id ?? null });
        if (insertError) throw insertError;
      }
      setNotice("Regulations draft saved. It remains unpublished until Commissioner approval.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save regulations."); }
    finally { setBusy(false); }
  }

  async function approve() {
    if (!selected || !selectedRule || selectedRule.status !== "draft") return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { error: rpcError } = await getSupabaseBrowserClient().rpc("lrml_approve_cup_regulations", { p_competition_id: selected.id });
      if (rpcError) throw rpcError;
      setNotice("Cup regulations approved and made publicly readable.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not approve regulations."); }
    finally { setBusy(false); }
  }

  const isGroupStage = selected?.cup_types?.format === "group_stage";
  const fields: { key: keyof Draft; label: string; hint: string }[] = [
    { key: "format_details", label: "Competition format and stages", hint: isGroupStage ? "Record the approved number of groups, entrants per group, match schedule structure, home/away or single round format, and any later stages. Do not leave group sizes or match format to system assumptions." : "Specify the official structure: rounds, match format, number of entrants, byes or other applicable stages. Enter only approved LRML rules." },
    { key: "draw_method", label: "Draw and seeding method", hint: isGroupStage ? "Specify approved seeding pots or ranking basis, draw procedure, country/continent separation rules if any, and how vacant places or withdrawals are handled." : "Record how entrants are seeded, how the draw is conducted, and any restrictions or separation rules." },
    { key: "progression_rules", label: "Qualification and progression", hint: isGroupStage ? "Specify exactly how many entrants advance from each group, whether additional best-placed entrants qualify, and the format of any later stage." : "Record who advances from each stage, how ties are resolved for advancement, and any byes or placement routes." },
    { key: "tie_break_rules", label: "Tie-break order", hint: isGroupStage ? "List the complete group-ranking tie-break order, including points, score-based criteria, head-to-head rules and any final decision method, exactly as approved." : "List the official tie-break criteria in their exact order, including any final decision method." },
    { key: "eligibility_notes", label: "Eligibility and entry notes", hint: "Record entry requirements, approved qualification pathways, withdrawals and replacement rules." },
    { key: "regulations", label: "Full competition regulations", hint: "Enter the complete approved regulations or a clear reference to the formally adopted LRML regulation document." }
  ];

  return <main className="min-h-screen bg-[#081426] px-5 py-10 text-[#eaf2fc] sm:px-8"><div className="mx-auto max-w-5xl">
    <Link href="/admin/cups/" className="text-sm font-bold text-[#00d9ff]">← Cups management</Link>
    <p className="mt-8 text-xs font-black tracking-[.25em] text-[#ffb52e]">LRML · COMMISSIONER WORKSPACE</p>
    <h1 className="mt-3 text-4xl font-black">Cup regulations and draw setup</h1>
    <p className="mt-4 max-w-3xl leading-7 text-[#a9bfd8]">Record the official regulations for each season-specific cup edition. No group sizes, draw restrictions, seeding, byes or tie-break rules are assumed by the system. Approval publishes the regulations and provides the verified foundation for later draw and fixture tools.</p>
    {loading && <p className="mt-8">Checking Commissioner access…</p>}
    {!loading && !authorized && <section className="mt-8 rounded-2xl border border-[#805f35] bg-[#10233d] p-6"><h2 className="font-bold text-[#ffb52e]">Commissioner access required.</h2><Link href="/register/" className="mt-3 inline-block text-sm text-[#00d9ff]">Sign in →</Link></section>}
    {authorized && <>
      <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
        <label htmlFor="cup-edition" className="block text-sm font-bold">Season cup edition</label>
        <select id="cup-edition" value={selectedId} onChange={event => setSelectedId(event.target.value)} className="mt-3 w-full rounded-xl border border-[#365575] bg-[#081426] px-4 py-3">
          <option value="">Select a cup edition</option>
          {editions.map(item => <option key={item.id} value={item.id}>{item.seasons?.name ?? "Season"} · {item.cup_types?.name ?? item.cup_type_slug} · {item.status}</option>)}
        </select>
        {selected && <p className="mt-3 text-xs text-[#8ca9c8]">Competition type: {selected.cup_types?.format === "group_stage" ? "Group stage" : "Knockout"} · Edition status: {selected.status.replaceAll("_", " ")}</p>}
      </section>
      {selected && <section className="mt-6 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-black">Official regulations</h2><span className={selectedRule?.status === "approved" ? "text-xs font-black text-[#8ee7b0]" : "text-xs font-black text-[#ffcf70]"}>{selectedRule?.status ?? "not started"}</span></div>
        {selectedRule?.status === "approved" ? <p className="mt-3 text-sm text-[#a9bfd8]">Approved on {selectedRule.approved_at ? new Date(selectedRule.approved_at).toLocaleString() : "recorded date unavailable"}. This approved version is locked to preserve the audit trail.</p> : <>
          <div className="mt-5 grid gap-5">
            {fields.map(field => <label key={field.key} className="block"><span className="text-sm font-bold">{field.label}</span><span className="mt-1 block text-xs leading-5 text-[#8ca9c8]">{field.hint}</span><textarea value={draft[field.key]} onChange={event => change(field.key, event.target.value)} rows={field.key === "regulations" ? 8 : 4} className="mt-2 w-full rounded-xl border border-[#365575] bg-[#081426] px-4 py-3 text-sm text-[#eaf2fc] outline-none focus:border-[#00d9ff]" /></label>)}
          </div>
          <div className="mt-6 flex flex-wrap gap-3"><button type="button" disabled={busy} onClick={() => void save()} className="rounded-full border border-[#00d9ff]/60 px-5 py-3 text-sm font-black text-[#00d9ff] disabled:opacity-50">{busy ? "Working…" : "Save regulations draft"}</button><button type="button" disabled={busy || !selectedRule || !draft.format_details.trim() || !draft.draw_method.trim() || !draft.progression_rules.trim() || !draft.tie_break_rules.trim() || !draft.regulations.trim()} onClick={() => void approve()} className="rounded-full bg-[#00d9ff] px-5 py-3 text-sm font-black text-[#081426] disabled:opacity-50">Approve and publish regulations</button></div>
          <p className="mt-3 text-xs leading-5 text-[#8ca9c8]">Save first, then approve. The database independently validates required sections and permits only Commissioners to approve. Approved regulations are read-only in this workspace.</p>
        </>}
      </section>}
    </>}
    {error && <p role="alert" className="mt-5 rounded-xl border border-red-500/40 p-4 text-sm text-red-200">{error}</p>}
    {notice && <p role="status" className="mt-5 rounded-xl border border-[#00d9ff]/30 p-4 text-sm text-[#9eeeff]">{notice}</p>}
  </div></main>;
}

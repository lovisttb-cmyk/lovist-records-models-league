"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Country = { id: string; country_name: string; iso_alpha2: string | null; continent: string; is_active: boolean };\ntype EligibleModel = { id: string; public_name: string; country: string | null };
const continents = ["Africa", "Asia", "Europe", "North America", "South America", "Oceania"];
const field = "mt-2 w-full rounded-xl border border-[#315579] bg-[#081426] px-4 py-3 text-sm text-[#eaf2fc]";

export default function InternationalCountriesPage() {
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [countries, setCountries] = useState<Country[]>([]);\n  const [eligibleModels, setEligibleModels] = useState<EligibleModel[]>([]);
  const [countryName, setCountryName] = useState("");
  const [iso, setIso] = useState("");
  const [continent, setContinent] = useState("Africa");
  const [active, setActive] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [directorySearch, setDirectorySearch] = useState("");
  const [directoryContinent, setDirectoryContinent] = useState("All");
  const [directoryStatus, setDirectoryStatus] = useState("All");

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
      const { data, error: queryError } = await db.from("lrml_country_continent_mappings")
        .select("id,country_name,iso_alpha2,continent,is_active").order("country_name");
      if (queryError) throw queryError;
      setCountries((data ?? []) as Country[]);
      const { data: modelData, error: modelError } = await db.from("models")
        .select("id,public_name,country")
        .eq("status", "approved")
        .eq("adult_eligibility_confirmed", true)
        .not("eligibility_verified_at", "is", null)
        .order("public_name");
      if (modelError) throw modelError;
      setEligibleModels((modelData ?? []) as EligibleModel[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load country mappings.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function reset() { setCountryName(""); setIso(""); setContinent("Africa"); setActive(true); setEditing(null); }

  function edit(item: Country) {
    setEditing(item.id); setCountryName(item.country_name); setIso(item.iso_alpha2 ?? "");
    setContinent(item.continent); setActive(item.is_active); setNotice(""); setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice("");
    const normalizedIso = iso.trim().toUpperCase();
    if (normalizedIso && !/^[A-Z]{2}$/.test(normalizedIso)) {
      setError("ISO alpha-2 code must contain exactly two letters (for example, NG).");
      return;
    }
    const duplicateIso = normalizedIso && countries.some(item =>
      item.id !== editing && item.iso_alpha2?.trim().toUpperCase() === normalizedIso
    );
    if (duplicateIso) {
      setError(`ISO code ${normalizedIso} is already assigned to another country record. Review the existing mapping before saving.`);
      return;
    }
    setBusy(true);
    try {
      const rpcName = editing
        ? "lrml_commissioner_update_country_continent"
        : "lrml_commissioner_upsert_country_continent";
      const rpcArgs = editing
        ? {
            p_country_id: editing, p_country_name: countryName, p_continent: continent,
            p_iso_alpha2: iso.trim() || null, p_is_active: active,
          }
        : {
            p_country_name: countryName, p_continent: continent,
            p_iso_alpha2: iso.trim() || null, p_is_active: active,
          };
      const { error: rpcError } = await getSupabaseBrowserClient().rpc(rpcName, rpcArgs);
      if (rpcError) throw rpcError;
      setNotice(editing ? "Country mapping updated." : "Country mapping added.");
      reset(); await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save country mapping.");
    } finally { setBusy(false); }
  }

  const activeCount = countries.filter(item => item.is_active).length;
  const filteredCountries = countries.filter(item => {
    const term = directorySearch.trim().toLocaleLowerCase();
    const matchesSearch = !term || [item.country_name, item.iso_alpha2 ?? "", item.continent]
      .some(value => value.toLocaleLowerCase().includes(term));
    const matchesContinent = directoryContinent === "All" || item.continent === directoryContinent;
    const matchesStatus = directoryStatus === "All" ||
      (directoryStatus === "Active" ? item.is_active : !item.is_active);
    return matchesSearch && matchesContinent && matchesStatus;
  });

  function exportCountryDirectory() {
    const headers = ["Country", "ISO alpha-2", "Continent", "Status"];
    const escapeCsv = (value: string) => '"' + value.replace(/"/g, '""') + '"';
    const rows = countries.map(item => [
      item.country_name, item.iso_alpha2 ?? "", item.continent, item.is_active ? "Active" : "Inactive",
    ]);
    const csv = [headers, ...rows].map(row => row.map(escapeCsv).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "lrml-country-registry.csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }
  const activeMissingIso = countries.filter(item => item.is_active && !item.iso_alpha2?.trim()).sort((a, b) => a.country_name.localeCompare(b.country_name));
  const normalizeCountry = (value: string | null) => (value ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  const activeCountryNames = new Set(countries.filter(item => item.is_active).map(item => normalizeCountry(item.country_name)));
  const inactiveUsedCountries = eligibleModels.filter(model => { const name = normalizeCountry(model.country); return !!name && countries.some(item => !item.is_active && normalizeCountry(item.country_name) === name); });
  const unmappedModels = eligibleModels.filter(model => !normalizeCountry(model.country) || !activeCountryNames.has(normalizeCountry(model.country)));
  const unmappedCountryLabels = Object.entries(unmappedModels.reduce<Record<string, { count: number; models: string[] }>>((acc, model) => {
    const label = model.country?.trim() || "Missing country";
    const key = label.toLocaleLowerCase();
    if (!acc[key]) acc[key] = { count: 0, models: [] };
    acc[key].count += 1;
    acc[key].models.push(model.public_name);
    return acc;
  }, {})).map(([key, value]) => ({
    label: key === "missing country" ? "Missing country" : (unmappedModels.find(model => (model.country?.trim() || "Missing country").toLocaleLowerCase() === key)?.country?.trim() || "Missing country"),
    count: value.count,
    models: value.models.sort((a, b) => a.localeCompare(b)),
  })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  function exportUnmatchedLabels() {
    if (!unmappedCountryLabels.length) return;
    const quote = (value: string) => '"' + value.replace(/"/g, '""') + '"';
    const rows = [
      ["Unmatched profile country label", "Eligible model count", "Eligible models"],
      ...unmappedCountryLabels.map(item => [item.label, String(item.count), item.models.join("; ")]),
    ];
    const csv = "\uFEFF" + rows.map(row => row.map(quote).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "lrml-unmatched-profile-country-labels.csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }
  return (
    <main className="min-h-screen bg-[#081426] px-5 py-10 text-[#eaf2fc] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/admin/cups/" className="text-sm font-bold text-[#00d9ff]">← Cups management</Link>
        <p className="mt-8 text-xs font-black tracking-[.25em] text-[#ffb52e]">LRML · COMMISSIONER WORKSPACE</p>
        <h1 className="mt-3 text-4xl font-black">International country registry</h1>
        <p className="mt-4 max-w-3xl leading-7 text-[#a9bfd8]">Maintain the official country-to-continent directory used for international cup eligibility. LRML uses the six geographic continents; this is not a football-confederation grouping. Country records are managed by the Commissioner.</p>
        {loading && <p className="mt-8">Checking Commissioner access…</p>}
        {!loading && !authorized && <section className="mt-8 rounded-2xl border border-[#805f35] bg-[#10233d] p-6"><h2 className="font-bold text-[#ffb52e]">Commissioner access required.</h2><Link href="/register/" className="mt-3 inline-block text-sm text-[#00d9ff]">Sign in →</Link></section>}
        {authorized && <>
          <section className="mt-8 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#24415f] bg-[#10233d] p-4"><p className="text-xs text-[#a9bfd8]">Total country records</p><p className="mt-1 text-2xl font-black">{countries.length}</p></div>
            <div className="rounded-xl border border-[#24415f] bg-[#10233d] p-4"><p className="text-xs text-[#a9bfd8]">Active mappings</p><p className="mt-1 text-2xl font-black">{activeCount}</p></div>
            <div className="rounded-xl border border-[#24415f] bg-[#10233d] p-4"><p className="text-xs text-[#a9bfd8]">Geographic groups</p><p className="mt-1 text-2xl font-black">6</p></div>
            <div className="rounded-xl border border-[#24415f] bg-[#10233d] p-4"><p className="text-xs text-[#a9bfd8]">Active records missing ISO code</p><p className="mt-1 text-2xl font-black">{activeMissingIso.length}</p></div>
          </section>
          {error && <p role="alert" className="mt-5 rounded-xl border border-red-500/40 p-4 text-sm text-red-200">{error}</p>}
          {notice && <p role="status" className="mt-5 rounded-xl border border-[#00d9ff]/30 p-4 text-sm text-[#9eeeff]">{notice}</p>}
          <section className="mt-7 rounded-2xl border border-[#805f35] bg-[#10233d] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-black">International eligibility mapping check</h2><strong className={unmappedModels.length ? "text-[#ffcf70]" : "text-[#8ee7b0]"}>{unmappedModels.length} requiring review</strong></div>
            <p className="mt-2 text-sm leading-6 text-[#a9bfd8]">Compares approved models whose adult eligibility has been independently verified against active country mappings. Blank, inactive or unmatched country labels block international qualification generation.</p>
            <p className="mt-3 text-xs text-[#8ca9c8]">{eligibleModels.length} eligible models checked · {eligibleModels.length - unmappedModels.length} matched to an active country record.</p>
            {unmappedModels.length > 0 ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead className="text-[#ffcf70]"><tr><th className="py-2 pr-4">Model</th><th className="py-2">Profile country</th></tr></thead><tbody>{unmappedModels.map(model => <tr key={model.id} className="border-t border-[#365575]"><td className="py-3 pr-4 font-bold">{model.public_name}</td><td className="py-3">{model.country?.trim() || "Missing country"}</td></tr>)}</tbody></table></div> : <p className="mt-4 rounded-xl border border-[#8ee7b0]/30 p-4 text-sm text-[#8ee7b0]">All currently eligible models match an active country mapping.</p>}
          </section>
          <section className="mt-7 rounded-2xl border border-[#805f35] bg-[#10233d] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-black">Unmatched profile country labels</h2>
              <button type="button" onClick={exportUnmatchedLabels} disabled={!unmappedCountryLabels.length} className="rounded-lg border border-[#00d9ff] px-4 py-2 text-xs font-bold text-[#9eeeff] disabled:opacity-40">Export review CSV</button>
            </div>
            <p className="mt-2 text-sm leading-6 text-[#a9bfd8]">Groups eligible model profiles by their exact unmatched country label so the Commissioner can review spelling variants, legacy names and missing values. This is a review aid only: it does not create aliases, merge country records or change model profiles.</p>
            <p className="mt-3 text-xs text-[#8ca9c8]">{unmappedCountryLabels.length} distinct unmatched labels across {unmappedModels.length} eligible model profiles.</p>
            {unmappedCountryLabels.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="text-[#ffcf70]"><tr><th className="py-2 pr-4">Profile country label</th><th className="py-2 pr-4">Models</th><th className="py-2">Eligible model names</th></tr></thead><tbody>{unmappedCountryLabels.map(item => <tr key={item.label} className="border-t border-[#365575]"><td className="py-3 pr-4 font-bold">{item.label}</td><td className="py-3 pr-4">{item.count}</td><td className="py-3 text-[#a9bfd8]">{item.models.join(", ")}</td></tr>)}</tbody></table></div> : <p className="mt-4 rounded-xl border border-[#8ee7b0]/30 p-4 text-sm text-[#8ee7b0]">No unmatched profile country labels were found.</p>}
          </section>
          <section className="mt-7 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-black">ISO registry quality audit</h2><strong className={activeMissingIso.length ? "text-[#ffcf70]" : "text-[#8ee7b0]"}>{activeMissingIso.length} active records need ISO review</strong></div>
            <p className="mt-2 text-sm leading-6 text-[#a9bfd8]">Every active country mapping should carry its official ISO 3166-1 alpha-2 code. This audit reports missing codes without guessing or assigning codes automatically. Country names remain the authoritative matching key for existing model profiles.</p>
            {activeMissingIso.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[420px] text-left text-sm"><thead className="text-[#ffcf70]"><tr><th className="py-2 pr-4">Country</th><th className="py-2">Current ISO code</th></tr></thead><tbody>{activeMissingIso.map(item=><tr key={item.id} className="border-t border-[#365575]"><td className="py-3 pr-4 font-bold">{item.country_name}</td><td className="py-3">Not assigned</td></tr>)}</tbody></table></div> : <p className="mt-4 rounded-xl border border-[#8ee7b0]/30 p-4 text-sm text-[#8ee7b0]">All active country mappings have an ISO alpha-2 code.</p>}
            {inactiveUsedCountries.length > 0 && <p className="mt-4 rounded-xl border border-[#805f35] p-4 text-sm text-[#ffcf70]">{inactiveUsedCountries.length} eligible model profile(s) still use a country mapping marked inactive. Reactivate or correct those records before generating international qualifications.</p>}
          </section>
          <form onSubmit={save} className="mt-7 grid gap-4 rounded-2xl border border-[#24415f] bg-[#10233d] p-6 sm:grid-cols-2">
            <h2 className="text-xl font-black sm:col-span-2">{editing ? "Edit country mapping" : "Add a country mapping"}</h2>
            <label className="text-xs font-bold">COUNTRY NAME<input required maxLength={100} value={countryName} onChange={event => setCountryName(event.target.value)} className={field} placeholder="e.g. Nigeria" /></label>
            <label className="text-xs font-bold">ISO 3166-1 ALPHA-2 (OPTIONAL)<input maxLength={2} minLength={2} pattern="[A-Za-z]{2}" value={iso} onChange={event => setIso(event.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2))} className={field} placeholder="e.g. NG" /><span className="mt-1 block text-[11px] font-normal text-[#8ca9c8]">Two letters only; each code should identify one country record.</span></label>
            <label className="text-xs font-bold">GEOGRAPHIC CONTINENT<select value={continent} onChange={event => setContinent(event.target.value)} className={field}>{continents.map(value => <option key={value}>{value}</option>)}</select></label>
            <label className="flex items-center gap-3 text-sm font-bold"><input type="checkbox" checked={active} onChange={event => setActive(event.target.checked)} /> Active for international qualification</label>
            <div className="flex flex-wrap gap-3 sm:col-span-2"><button disabled={busy || !countryName.trim()} className="rounded-xl bg-[#00d9ff] px-6 py-3 text-sm font-black text-[#081426] disabled:opacity-50">{busy ? "Saving…" : editing ? "Update mapping" : "Add mapping"}</button>{editing && <button type="button" onClick={reset} className="rounded-xl border border-[#55718e] px-5 py-3 text-sm font-bold">Cancel edit</button>}</div>
          </form>
          <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
            <h2 className="text-xl font-black">Country directory</h2>
            <p className="mt-2 text-sm text-[#a9bfd8]">Use one consistent country name for model profiles. Existing free-text country values are not automatically reassigned; add the exact country label used by profiles, then review aliases before qualification.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_190px_150px_auto]">
              <input value={directorySearch} onChange={event => setDirectorySearch(event.target.value)} className={field} placeholder="Search country, ISO code or continent" aria-label="Search country directory" />
              <select value={directoryContinent} onChange={event => setDirectoryContinent(event.target.value)} className={field} aria-label="Filter by continent"><option>All</option>{continents.map(value => <option key={value}>{value}</option>)}</select>
              <select value={directoryStatus} onChange={event => setDirectoryStatus(event.target.value)} className={field} aria-label="Filter by status"><option>All</option><option>Active</option><option>Inactive</option></select>
              <button type="button" onClick={exportCountryDirectory} disabled={!countries.length} className="mt-2 rounded-xl border border-[#00d9ff] px-4 py-3 text-sm font-bold text-[#9eeeff] disabled:opacity-40">Export CSV</button>
            </div>
            <p className="mt-3 text-xs text-[#8ca9c8]">Showing {filteredCountries.length} of {countries.length} country records. CSV export includes the complete registry, regardless of current filters.</p>
            <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="text-[#55bfff]"><tr><th className="py-3 pr-4">Country</th><th className="py-3 pr-4">ISO code</th><th className="py-3 pr-4">Continent</th><th className="py-3 pr-4">Status</th><th className="py-3">Action</th></tr></thead><tbody>{filteredCountries.map(item => <tr key={item.id} className="border-t border-[#24415f]"><td className="py-3 pr-4 font-bold">{item.country_name}</td><td className="py-3 pr-4">{item.iso_alpha2 ?? "—"}</td><td className="py-3 pr-4">{item.continent}</td><td className="py-3 pr-4">{item.is_active ? "Active" : "Inactive"}</td><td className="py-3"><button onClick={() => edit(item)} className="rounded-lg border border-[#55718e] px-3 py-2 text-xs font-bold">Edit</button></td></tr>)}</tbody></table></div>
            {!filteredCountries.length && countries.length > 0 && <p className="mt-4 rounded-xl border border-dashed border-[#365575] p-6 text-sm text-[#a9bfd8]">No country records match these search filters. Clear the search or choose another continent/status.</p>}
            {!countries.length && <p className="mt-4 rounded-xl border border-dashed border-[#365575] p-6 text-sm text-[#a9bfd8]">No countries mapped yet. Add the countries represented by LRML members before enabling international cup qualification.</p>}
          </section>
        </>}
      </div>
    </main>
  );
}

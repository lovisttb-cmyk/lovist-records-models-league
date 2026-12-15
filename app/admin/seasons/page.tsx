"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type SeasonStatus = "draft" | "registration" | "active" | "completed" | "archived";
type Season = {
  id: string;
  name: string;
  status: SeasonStatus;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
};

type SeasonForm = {
  id: string;
  name: string;
  status: SeasonStatus;
  registration_opens_at: string;
  registration_closes_at: string;
  starts_at: string;
  ends_at: string;
};

const emptyForm: SeasonForm = {
  id: "", name: "", status: "draft",
  registration_opens_at: "", registration_closes_at: "",
  starts_at: "", ends_at: "",
};

function toLocalInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

function toIso(value: string) {
  return value ? new Date(value).toISOString() : null;
}

function displayDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : "Not set";
}

export default function SeasonManagementPage() {
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [form, setForm] = useState<SeasonForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadSeasons = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Sign in with the LRML Commissioner account.");
      const { data: profile, error: profileError } = await supabase
        .from("profiles").select("account_role").eq("id", authData.user.id).maybeSingle();
      if (profileError) throw profileError;
      const isCommissioner = profile?.account_role === "commissioner";
      setAuthorized(isCommissioner);
      if (!isCommissioner) {
        setSeasons([]);
        return;
      }
      const { data, error: seasonsError } = await supabase
        .from("seasons")
        .select("id,name,status,registration_opens_at,registration_closes_at,starts_at,ends_at,created_at")
        .order("created_at", { ascending: false });
      if (seasonsError) throw seasonsError;
      setSeasons((data ?? []) as Season[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load seasons.");
    } finally {
      setLoading(false);
      setChecking(false);
    }
  }, []);

  useEffect(() => { void loadSeasons(); }, [loadSeasons]);

  function editSeason(season: Season) {
    setNotice("");
    setError("");
    setForm({
      id: season.id,
      name: season.name,
      status: season.status,
      registration_opens_at: toLocalInput(season.registration_opens_at),
      registration_closes_at: toLocalInput(season.registration_closes_at),
      starts_at: toLocalInput(season.starts_at),
      ends_at: toLocalInput(season.ends_at),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveSeason(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: saveError } = await supabase.rpc("lrml_save_season", {
        p_season_id: form.id || null,
        p_name: form.name.trim(),
        p_status: form.status,
        p_registration_opens_at: toIso(form.registration_opens_at),
        p_registration_closes_at: toIso(form.registration_closes_at),
        p_starts_at: toIso(form.starts_at),
        p_ends_at: toIso(form.ends_at),
      });
      if (saveError) throw saveError;
      setNotice(form.id ? "Season updated successfully." : "Season created successfully.");
      setForm(emptyForm);
      await loadSeasons();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Season could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  const fieldClass = "mt-2 w-full rounded-xl border border-[#dfd0bf] bg-[#fffdf9] p-3 text-sm text-[#4b2b20] outline-none focus:border-[#d18a28]";
  const labelClass = "block text-sm font-bold text-[#4b2b20]";

  return (
    <main className="min-h-screen bg-[#fffaf2] px-4 py-8 text-[#211a17] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#eadfcf] pb-6">
          <div>
            <Link href="/" className="text-xs font-black tracking-[0.22em] text-[#a56d20]">LOVIST RECORDS · LRML</Link>
            <p className="mt-2 text-xs font-bold tracking-[0.2em] text-[#d87925]">COMPETITION ADMINISTRATION</p>
            <h1 className="mt-1 text-3xl font-black text-[#4b2b20] sm:text-4xl">Season management</h1>
          </div>
          <Link href="/admin/" className="rounded-xl border border-[#d8c8b5] bg-white px-4 py-2 text-sm font-bold text-[#4b2b20]">Commissioner dashboard</Link>
        </header>

        {checking ? <p className="mt-10 rounded-2xl border border-[#eadfcf] bg-white p-8 text-sm text-[#78675c]">Verifying Commissioner permissions…</p>
        : !authorized ? <section className="mt-10 max-w-2xl rounded-2xl border border-[#eadfcf] bg-white p-8">
          <h2 className="text-xl font-extrabold text-[#4b2b20]">Commissioner access required</h2>
          <p className="mt-3 text-sm leading-7 text-[#78675c]">Only an account assigned the Commissioner role in the LRML database can create or manage league seasons.</p>
          <Link href="/register/" className="mt-5 inline-flex rounded-xl bg-[#4b2b20] px-5 py-3 text-sm font-bold text-white">Sign in to LRML</Link>
        </section>
        : <>
          <section className="mt-8 rounded-2xl border border-[#eadfcf] bg-white p-6 shadow-sm sm:p-8">
            <p className="text-xs font-black tracking-[0.2em] text-[#d87925]">{form.id ? "EDIT SEASON" : "NEW COMPETITION SEASON"}</p>
            <h2 className="mt-2 text-2xl font-black text-[#4b2b20]">{form.id ? "Update season details" : "Create a season"}</h2>
            <p className="mt-2 text-sm leading-6 text-[#78675c]">Set the season identity, registration window and competition dates. Draft seasons remain private until registration or another public status is selected.</p>
            <form onSubmit={saveSeason} className="mt-6 space-y-5">
              <div className="grid gap-5 md:grid-cols-[1fr_260px]">
                <label className={labelClass}>Season name
                  <input required minLength={3} maxLength={120} value={form.name} onChange={(e) => setForm((v) => ({ ...v, name: e.target.value }))} className={fieldClass} placeholder="e.g. LRML 2027 Season 1" />
                </label>
                <label className={labelClass}>Season status
                  <select value={form.status} onChange={(e) => setForm((v) => ({ ...v, status: e.target.value as SeasonStatus }))} className={fieldClass}>
                    <option value="draft">Draft</option>
                    <option value="registration">Registration open</option>
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#4b2b20]">Registration period</h3>
                <div className="mt-3 grid gap-5 md:grid-cols-2">
                  <label className={labelClass}>Registration opens
                    <input type="datetime-local" value={form.registration_opens_at} onChange={(e) => setForm((v) => ({ ...v, registration_opens_at: e.target.value }))} className={fieldClass} />
                  </label>
                  <label className={labelClass}>Registration closes
                    <input type="datetime-local" value={form.registration_closes_at} onChange={(e) => setForm((v) => ({ ...v, registration_closes_at: e.target.value }))} className={fieldClass} />
                  </label>
                </div>
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#4b2b20]">Competition period</h3>
                <div className="mt-3 grid gap-5 md:grid-cols-2">
                  <label className={labelClass}>Season starts
                    <input type="datetime-local" value={form.starts_at} onChange={(e) => setForm((v) => ({ ...v, starts_at: e.target.value }))} className={fieldClass} />
                  </label>
                  <label className={labelClass}>Season ends
                    <input type="datetime-local" value={form.ends_at} onChange={(e) => setForm((v) => ({ ...v, ends_at: e.target.value }))} className={fieldClass} />
                  </label>
                </div>
              </div>
              {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
              {notice && <p role="status" className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
              <div className="flex flex-wrap gap-3">
                <button type="submit" disabled={saving} className="rounded-xl bg-[#4b2b20] px-6 py-3 text-sm font-bold text-white disabled:opacity-50">{saving ? "Saving…" : form.id ? "Save season changes" : "Create season"}</button>
                {form.id && <button type="button" onClick={() => setForm(emptyForm)} className="rounded-xl border border-[#d8c8b5] px-5 py-3 text-sm font-bold text-[#4b2b20]">Cancel edit</button>}
              </div>
              <p className="text-xs leading-5 text-[#8a786b]">The database validates date order and requires registration dates before opening registration, a start date before activating, and an end date before completing or archiving.</p>
            </form>
          </section>

          <section className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><p className="text-xs font-black tracking-[0.2em] text-[#d87925]">SEASON REGISTER</p><h2 className="mt-1 text-2xl font-black text-[#4b2b20]">Existing seasons</h2></div>
              <button onClick={() => void loadSeasons()} disabled={loading} className="rounded-xl border border-[#d8c8b5] bg-white px-4 py-2 text-sm font-bold text-[#4b2b20]">{loading ? "Refreshing…" : "Refresh list"}</button>
            </div>
            {seasons.length === 0 && !loading ? <div className="mt-5 rounded-2xl border border-dashed border-[#d8c8b5] bg-white p-8 text-center text-sm text-[#78675c]">No seasons have been created yet.</div>
            : <div className="mt-5 space-y-4">{seasons.map((season) => <article key={season.id} className="rounded-2xl border border-[#eadfcf] bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div><h3 className="text-lg font-extrabold text-[#4b2b20]">{season.name}</h3><p className="mt-1 text-xs text-[#8a786b]">Created {new Date(season.created_at).toLocaleDateString()}</p></div>
                <span className="rounded-full bg-[#f5ead7] px-3 py-1 text-xs font-black uppercase tracking-wide text-[#70452d]">{season.status.replaceAll("_", " ")}</span>
              </div>
              <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <p><span className="font-bold text-[#4b2b20]">Registration:</span> <span className="text-[#78675c]">{displayDate(season.registration_opens_at)} – {displayDate(season.registration_closes_at)}</span></p>
                <p><span className="font-bold text-[#4b2b20]">Competition:</span> <span className="text-[#78675c]">{displayDate(season.starts_at)} – {displayDate(season.ends_at)}</span></p>
              </div>
              <button onClick={() => editSeason(season)} className="mt-5 rounded-lg border border-[#d8c8b5] px-4 py-2 text-sm font-bold text-[#4b2b20] hover:bg-[#fff8ed]">Edit season</button>
            </article>)}</div>}
          </section>
        </>}
      </div>
    </main>
  );
}

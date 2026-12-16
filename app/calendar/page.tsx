"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import LrmlEditorialBanner from "@/components/lrml-editorial-banner";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const fallbackMilestones = [
  { date: "1 January 2027 · 00:00 WAT", title: "Model registration opens", detail: "Scheduled opening of the inaugural-season application window.", phase: "Registration" },
  { date: "31 January 2027 · 12:00 WAT", title: "Model registration closes", detail: "Scheduled closing point for the inaugural-season application window.", phase: "Registration" },
  { date: "10 February 2027 · 16:00 WAT", title: "Competition begins", detail: "Scheduled start of LRML 2027 – Inaugural Season.", phase: "Competition" },
  { date: "31 May 2027 · 17:00 WAT", title: "Competition concludes", detail: "Scheduled end of the inaugural competition period.", phase: "Competition" },
];

type Season = { id: string; name: string; status: string; registration_opens_at: string | null; registration_closes_at: string | null; starts_at: string | null; ends_at: string | null };

function formatDate(value: string | null) {
  if (!value) return "To be announced";
  return new Date(value).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Lagos" });
}

export default function SeasonCalendarPage() {
  const [season, setSeason] = useState<Season | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error } = await getSupabaseBrowserClient()
          .from("seasons")
          .select("id,name,status,registration_opens_at,registration_closes_at,starts_at,ends_at")
          .eq("name", "LRML 2027 – Inaugural Season")
          .maybeSingle();
        if (error) throw error;
        if (active && data) setSeason(data as Season);
      } catch {
        if (active) setNotice("Live season status is temporarily unavailable. The dates below are the published planning schedule.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  const isRegistrationOpen = season?.status === "registration";
  const milestones = season ? [
    { date: formatDate(season.registration_opens_at), title: "Model registration opens", detail: "Opening of the inaugural-season application window.", phase: "Registration" },
    { date: formatDate(season.registration_closes_at), title: "Model registration closes", detail: "Closing point for the inaugural-season application window.", phase: "Registration" },
    { date: formatDate(season.starts_at), title: "Competition begins", detail: "Start of LRML 2027 – Inaugural Season.", phase: "Competition" },
    { date: formatDate(season.ends_at), title: "Competition concludes", detail: "End of the inaugural competition period.", phase: "Competition" },
  ] : fallbackMilestones;

  return (
    <main className="min-h-screen bg-[#081426] text-[#eaf2fc]">
      <header className="border-b border-[#24415f] bg-[#10233d] px-5 py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <Link href="/" className="font-black tracking-[0.18em]">LOVIST RECORDS · LRML</Link>
          <nav className="flex flex-wrap gap-4 text-sm font-semibold text-[#eaf2fc]">
            <Link href="/divisions/">Divisions</Link><Link href="/fixtures/">Fixtures</Link><Link href="/standings/">Standings</Link><Link href="/news/">News</Link>
          </nav>
        </div>
      </header>

      <section className="border-b border-[#24415f] bg-[radial-gradient(ellipse_at_top_right,_rgba(0,217,255,.16),_transparent_48%),linear-gradient(120deg,#10233d,#081426)]">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
          <p className="text-xs font-black tracking-[0.28em] text-[#00d9ff]">PLAN YOUR LRML JOURNEY</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-black sm:text-6xl">Season Calendar</h1>
          <p className="mt-5 max-w-2xl text-sm leading-7 text-[#b8cbe0]">Key dates for registration and competition in the LRML 2027 inaugural season, displayed in West Africa Time (WAT).</p>
          <div className="mt-8 inline-flex items-center gap-3 rounded-full border border-[#ffb52e]/50 bg-[#081426]/70 px-4 py-2 text-xs font-bold text-[#ffcf70]">
            <span className={`h-2 w-2 rounded-full ${isRegistrationOpen ? "bg-[#00d9ff]" : "bg-[#ffb52e]"}`} />
            {loading ? "Checking season status…" : isRegistrationOpen ? "Registration is open" : `Season status: ${season?.status ?? "Draft"} · Registration is not open`}
          </div>
          {notice && <p className="mt-4 text-xs text-[#9bb2cc]">{notice}</p>}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12">
        <LrmlEditorialBanner variant="fixtures" />
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-black tracking-[0.22em] text-[#ffb52e]">2027 · INAUGURAL SEASON</p><h2 className="mt-2 text-2xl font-black sm:text-3xl">Important dates</h2></div>
          <span className="rounded-full border border-[#24415f] bg-[#10233d] px-4 py-2 text-xs font-bold text-[#a9bfd8]">Times are displayed in West Africa Time (UTC+1)</span>
        </div>

        <ol className="relative ml-3 border-l border-[#00d9ff]/40">
          {milestones.map((item, index) => (
            <li key={item.title} className="relative pb-10 pl-8 last:pb-0">
              <span className="absolute -left-[7px] top-1 h-3.5 w-3.5 rounded-full border-2 border-[#081426] bg-[#00d9ff] shadow-[0_0_16px_rgba(0,217,255,.65)]" />
              <article className="rounded-2xl border border-[#24415f] bg-[#10233d]/85 p-6 transition hover:border-[#00d9ff]/50 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs font-black tracking-[0.16em] text-[#ffb52e]">{item.phase.toUpperCase()}</p>
                  <span className="rounded-full bg-[#173553] px-3 py-1.5 text-xs font-bold text-[#a9dff0]">{item.time} WAT</span>
                </div>
                <p className="mt-3 text-sm font-bold text-[#00d9ff]">{item.date}</p>
                <h3 className="mt-1 text-xl font-black text-white">{item.title}</h3>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-[#a9bfd8]">{item.detail}</p>
              </article>
            </li>
          ))}
        </ol>

        <div className="mt-12 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
            <p className="text-xs font-black tracking-[0.2em] text-[#00d9ff]">SEASON RECORD</p>
            <h3 className="mt-2 text-xl font-black">LRML 2027 – Inaugural Season</h3>
            <p className="mt-3 text-sm leading-6 text-[#a9bfd8]">The season record and its status are controlled by the LRML Commissioner. Dates shown here are a planning schedule and do not themselves open registration or activate competition.</p>
            <p className="mt-4 text-xs font-bold text-[#ffcf70]">{season ? `Live database status: ${season.status}` : "Live database status is not currently available."}</p>
          </div>
          <div className="rounded-2xl border border-[#24415f] bg-[#10233d] p-6">
            <p className="text-xs font-black tracking-[0.2em] text-[#ffb52e]">FOLLOW THE LEAGUE</p>
            <h3 className="mt-2 text-xl font-black">Stay up to date</h3>
            <p className="mt-3 text-sm leading-6 text-[#a9bfd8]">Published fixtures, official results and league announcements will appear on their respective LRML pages when released.</p>
            <div className="mt-5 flex flex-wrap gap-3"><Link href="/fixtures/" className="rounded-full bg-[#00d9ff] px-5 py-2.5 text-xs font-black text-[#081426]">VIEW FIXTURES</Link><Link href="/news/" className="rounded-full border border-[#6684a4] px-5 py-2.5 text-xs font-bold text-white">LATEST NEWS</Link></div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#24415f] px-5 py-8 text-center text-xs text-[#8ca9c8]">© 2026 Lovist Records Model's League. All rights reserved.</footer>
    </main>
  );
}

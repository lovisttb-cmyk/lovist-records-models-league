"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function AuthConfirmedPage() {
  const [status, setStatus] = useState("Checking your email confirmation…");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    async function confirmSession() {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!active) return;

        setStatus(data.session
          ? "Your email address has been confirmed. You can continue to your LRML account."
          : "The confirmation link has been processed. If confirmation was successful, sign in to continue.");
      } catch (caught) {
        if (!active) return;
        setStatus(caught instanceof Error
          ? caught.message
          : "We could not verify the confirmation session. Please try signing in or request a new confirmation email.");
      } finally {
        if (active) setReady(true);
      }
    }

    void confirmSession();
    return () => { active = false; };
  }, []);

  return (
    <main className="grid min-h-screen place-items-center bg-[#fffaf2] px-5 py-12 text-[#211a17]">
      <section className="w-full max-w-lg rounded-3xl border border-[#eadfcf] bg-white p-9 text-center shadow-sm">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#f7efe4] text-2xl text-[#4b2b20]">✓</div>
        <p className="mt-6 text-xs font-black tracking-[0.25em] text-[#d18a28]">EMAIL CONFIRMATION</p>
        <h1 className="mt-3 text-3xl font-black text-[#4b2b20]">Confirming your email</h1>
        <p role="status" className="mt-4 leading-7 text-[#78675c]">{status}</p>
        <Link href="/register/" aria-disabled={!ready} className={`mt-7 inline-block rounded-xl bg-[#4b2b20] px-6 py-3 font-bold text-white ${ready ? "" : "pointer-events-none opacity-60"}`}>Continue to LRML sign in</Link>
      </section>
    </main>
  );
}

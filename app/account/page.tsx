"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function AccountPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let subscription: { unsubscribe: () => void } | undefined;

    try {
      const supabase = getSupabaseBrowserClient();
      supabase.auth.getUser().then(({ data, error: authError }) => {
        if (!active) return;
        if (authError) setError(authError.message);
        setUser(data.user);
        setLoading(false);
      });
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!active) return;
        setUser(session?.user ?? null);
      });
      subscription = data.subscription;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "LRML authentication is not configured.");
      setLoading(false);
    }

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, []);

  async function signOut() {
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      window.location.assign("/");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to sign out.");
    }
  }

  const requestedType = user?.user_metadata?.requested_account_type;

  return (
    <main className="min-h-screen bg-[#fffaf2] px-5 py-12 text-[#211a17]">
      <section className="mx-auto max-w-3xl rounded-3xl border border-[#eadfcf] bg-white p-8 shadow-sm sm:p-10">
        <Link href="/" className="text-sm font-black tracking-[0.16em] text-[#4b2b20]">LRML</Link>
        <p className="mt-8 text-xs font-black tracking-[0.25em] text-[#d18a28]">MEMBER AREA</p>
        <h1 className="mt-3 text-3xl font-black text-[#4b2b20]">Your LRML account</h1>
        {loading ? <p className="mt-6 text-sm text-[#78675c]">Checking your session…</p> : user ? <>
          <p className="mt-4 text-[#78675c]">Signed in as <strong className="text-[#4b2b20]">{user.email}</strong></p>
          <div className="mt-7 rounded-2xl bg-[#fff6e8] p-5">
            <p className="text-xs font-bold tracking-wide text-[#9a6b2b]">REQUESTED ACCESS</p>
            <p className="mt-2 text-lg font-extrabold capitalize text-[#4b2b20]">{typeof requestedType === "string" ? requestedType : "Member"}</p>
            <p className="mt-2 text-sm leading-6 text-[#78675c]">This is the account type requested during registration, not an assigned permission. League access and privileged roles are controlled separately by LRML administrators.</p>
          </div>
          <div className="mt-7 flex flex-wrap gap-3"><Link href="/model/profile/" className="rounded-xl border border-[#d8c8b5] px-5 py-3 text-sm font-bold text-[#4b2b20]">Model profile & portfolio</Link><Link href="/account/notifications/" className="rounded-xl border border-[#d8c8b5] px-5 py-3 text-sm font-bold text-[#4b2b20]">Notifications</Link><button onClick={signOut} className="rounded-xl bg-[#4b2b20] px-6 py-3 font-bold text-white hover:bg-[#633a2b]">Sign out</button></div>
        </> : <>
          <p className="mt-5 text-sm leading-6 text-[#78675c]">You are not signed in. Please use the LRML registration and sign-in page.</p>
          <Link href="/register/" className="mt-6 inline-block rounded-xl bg-[#4b2b20] px-6 py-3 font-bold text-white">Go to sign in</Link>
        </>}
        {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      </section>
    </main>
  );
}

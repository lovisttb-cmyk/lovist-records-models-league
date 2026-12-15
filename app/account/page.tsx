"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Application = {
  requested_account_type: "model" | "judge" | "staff";
  status: "pending" | "ineligible" | "approved" | "rejected";
  created_at: string;
};

const statusCopy: Record<Application["status"], { title: string; description: string }> = {
  pending: { title: "Awaiting LRML review", description: "Your application has been received. The league administration will review it before granting competition or staff access." },
  ineligible: { title: "Eligibility confirmation required", description: "The model application does not contain the required 18+ confirmation. Please contact LRML administration for guidance." },
  approved: { title: "Application approved", description: "Your application has been approved. Any role-specific access will be assigned separately by an authorised LRML administrator." },
  rejected: { title: "Application not approved", description: "Your application was not approved. Please contact LRML administration if you need further information." },
};

export default function AccountPage() {
  const [user, setUser] = useState<User | null>(null);
  const [application, setApplication] = useState<Application | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let subscription: { unsubscribe: () => void } | undefined;

    async function loadAccount() {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!active) return;
        setUser(data.user);

        if (data.user) {
          const { data: applicationData, error: applicationError } = await supabase
            .from("registration_applications")
            .select("requested_account_type,status,created_at")
            .eq("user_id", data.user.id)
            .maybeSingle();
          if (applicationError) throw applicationError;
          if (active) setApplication(applicationData as Application | null);
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "Unable to load your LRML account.");
      } finally {
        if (active) setLoading(false);
      }
    }

    try {
      const supabase = getSupabaseBrowserClient();
      void loadAccount();
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!active) return;
        setUser(session?.user ?? null);
        if (!session?.user) setApplication(null);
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

  return (
    <main className="min-h-screen bg-[#fffaf2] px-5 py-12 text-[#211a17]">
      <section className="mx-auto max-w-3xl rounded-3xl border border-[#eadfcf] bg-white p-8 shadow-sm sm:p-10">
        <Link href="/" className="text-sm font-black tracking-[0.16em] text-[#4b2b20]">LRML</Link>
        <p className="mt-8 text-xs font-black tracking-[0.25em] text-[#d18a28]">MEMBER AREA</p>
        <h1 className="mt-3 text-3xl font-black text-[#4b2b20]">Your LRML account</h1>
        {loading ? <p className="mt-6 text-sm text-[#78675c]">Checking your session…</p> : user ? <>
          <p className="mt-4 text-[#78675c]">Signed in as <strong className="text-[#4b2b20]">{user.email}</strong></p>
          {application ? <div className="mt-7 rounded-2xl border border-[#eadfcf] bg-[#fff6e8] p-5">
            <p className="text-xs font-bold tracking-wide text-[#9a6b2b]">APPLICATION STATUS</p>
            <p className="mt-2 text-lg font-extrabold capitalize text-[#4b2b20]">{application.requested_account_type === "staff" ? "League staff" : application.requested_account_type} application</p>
            <p className="mt-2 font-bold text-[#4b2b20]">{statusCopy[application.status].title}</p>
            <p className="mt-2 text-sm leading-6 text-[#78675c]">{statusCopy[application.status].description}</p>
            <p className="mt-3 text-xs text-[#8a786b]">Submitted {new Date(application.created_at).toLocaleDateString()}</p>
          </div> : <div className="mt-7 rounded-2xl bg-[#fff6e8] p-5">
            <p className="text-sm leading-6 text-[#78675c]">No registration application is linked to this account yet. If you registered recently, confirm your email and refresh this page. Otherwise contact LRML support.</p>
            <Link href="/register/" className="mt-3 inline-block text-sm font-bold text-[#c66b24] hover:underline">Registration and sign in</Link>
          </div>}
          <p className="mt-5 text-xs leading-5 text-[#8a786b]">Your application request does not itself grant judge, staff, commissioner or administrator permissions. Those permissions are assigned separately by authorised LRML administration.</p>
          <button onClick={signOut} className="mt-7 rounded-xl bg-[#4b2b20] px-6 py-3 font-bold text-white hover:bg-[#633a2b]">Sign out</button>
        </> : <>
          <p className="mt-5 text-sm leading-6 text-[#78675c]">You are not signed in. Please use the LRML registration and sign-in page.</p>
          <Link href="/register/" className="mt-6 inline-block rounded-xl bg-[#4b2b20] px-6 py-3 font-bold text-white">Go to sign in</Link>
        </>}
        {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      </section>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Application = {
  requested_account_type: "model" | "judge" | "staff";
  status: "pending" | "ineligible" | "approved" | "rejected";
  created_at: string;
};

const applicationStatus: Record<Application["status"], { title: string; description: string; tone: string }> = {
  pending: { title: "Awaiting LRML review", description: "Your application has been received. The league administration will review it before granting competition or staff access.", tone: "border-amber-400/30 bg-amber-400/10 text-amber-200" },
  ineligible: { title: "Eligibility confirmation required", description: "The application needs additional eligibility confirmation. Please contact LRML administration for guidance.", tone: "border-orange-400/30 bg-orange-400/10 text-orange-200" },
  approved: { title: "Application approved", description: "Your application has been approved. Any role-specific access is assigned separately by authorised LRML administration.", tone: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" },
  rejected: { title: "Application not approved", description: "Your application was not approved. Please contact LRML administration if you need further information.", tone: "border-rose-400/30 bg-rose-400/10 text-rose-200" },
};

export default function AccountPage() {
  const [user, setUser] = useState<User | null>(null);
  const [application, setApplication] = useState<Application | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAccount = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      setUser(data.user);
      if (!data.user) {
        setApplication(null);
        return;
      }
      const { data: applicationData, error: applicationError } = await supabase
        .from("registration_applications")
        .select("requested_account_type,status,created_at")
        .eq("user_id", data.user.id)
        .maybeSingle();
      if (applicationError) throw applicationError;
      setApplication(applicationData as Application | null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load your LRML account.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const supabase = getSupabaseBrowserClient();
    const load = async () => { if (active) await loadAccount(); };
    void load();
    const { data } = supabase.auth.onAuthStateChange(() => {
      if (active) void load();
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [loadAccount]);

  async function signOut() {
    try {
      const { error: signOutError } = await getSupabaseBrowserClient().auth.signOut();
      if (signOutError) throw signOutError;
      window.location.assign("/");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to sign out.");
    }
  }

  const requestedType = user?.user_metadata?.requested_account_type;
  const requestedLabel = application
    ? application.requested_account_type === "staff" ? "League staff" : application.requested_account_type
    : typeof requestedType === "string" ? requestedType : "Member";

  return (
    <main className="min-h-screen bg-[#081426] px-5 py-12 text-[#eaf2fc]">
      <section className="mx-auto max-w-3xl rounded-3xl border border-[#24415f] bg-[#10233d] p-8 shadow-sm sm:p-10">
        <Link href="/" className="text-sm font-black tracking-[0.16em] text-[#eaf2fc]">LRML</Link>
        <p className="mt-8 text-xs font-black tracking-[0.25em] text-[#ffb52e]">MEMBER AREA</p>
        <h1 className="mt-3 text-3xl font-black text-[#eaf2fc]">Your LRML account</h1>
        {loading ? <p className="mt-6 text-sm text-[#a9bfd8]">Checking your account and application…</p> : user ? <>
          <p className="mt-4 text-[#a9bfd8]">Signed in as <strong className="text-[#eaf2fc]">{user.email}</strong></p>
          <div className="mt-7 rounded-2xl bg-[#173553] p-5">
            <p className="text-xs font-bold tracking-wide text-[#55bfff]">REQUESTED ACCESS</p>
            <p className="mt-2 text-lg font-extrabold capitalize text-[#eaf2fc]">{requestedLabel}</p>
            {application ? <div className={`mt-4 rounded-xl border p-4 ${applicationStatus[application.status].tone}`}>
              <p className="font-extrabold">{applicationStatus[application.status].title}</p>
              <p className="mt-2 text-sm leading-6">{applicationStatus[application.status].description}</p>
              <p className="mt-3 text-xs opacity-80">Submitted {new Date(application.created_at).toLocaleDateString()}</p>
            </div> : <p className="mt-2 text-sm leading-6 text-[#a9bfd8]">No registration application is linked to this account. If you registered recently, confirm your email and refresh this page. Otherwise contact LRML support.</p>}
            <p className="mt-4 text-sm leading-6 text-[#a9bfd8]">An application request does not itself grant judge, staff, commissioner or administrator permissions. Privileged access is assigned separately by authorised LRML administrators.</p>
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/model/onboarding/" className="rounded-xl bg-[#00d9ff] px-5 py-3 text-sm font-bold text-[#081426]">Model onboarding</Link>
            <Link href="/model/profile/" className="rounded-xl border border-[#315579] px-5 py-3 text-sm font-bold text-[#eaf2fc]">Model profile & portfolio</Link>
            <Link href="/account/notifications/" className="rounded-xl border border-[#315579] px-5 py-3 text-sm font-bold text-[#eaf2fc]">Notifications</Link>
            <Link href="/account/voting-history/" className="rounded-xl border border-[#315579] px-5 py-3 text-sm font-bold text-[#eaf2fc]">My voting history</Link>
            <button onClick={signOut} className="rounded-xl bg-[#00d9ff] px-6 py-3 font-bold text-[#081426] hover:bg-[#55bfff]">Sign out</button>
          </div>
        </> : <>
          <p className="mt-5 text-sm leading-6 text-[#a9bfd8]">You are not signed in. Please use the LRML registration and sign-in page.</p>
          <Link href="/register/" className="mt-6 inline-block rounded-xl bg-[#00d9ff] px-6 py-3 font-bold text-[#081426]">Go to sign in</Link>
        </>}
        {error && <p role="alert" className="mt-5 rounded-xl bg-[#3b1d2a] p-3 text-sm text-[#ffd5df]">{error}</p>}
      </section>
    </main>
  );
}

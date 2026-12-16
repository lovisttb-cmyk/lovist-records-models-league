"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type AccountType = "model" | "judge" | "staff";
type LoginRole = "model" | "judge" | "league_staff" | "commissioner" | "applicant";

const loginRoles: { value: LoginRole; label: string; destination: string }[] = [
  { value: "model", label: "Model", destination: "/model/profile/" },
  { value: "judge", label: "Judge", destination: "/judge/" },
  { value: "league_staff", label: "League staff", destination: "/account/" },
  { value: "commissioner", label: "Commissioner", destination: "/admin/" },
  { value: "applicant", label: "Applicant / member", destination: "/account/" },
];
type Mode = "register" | "login";

export default function RegisterPage() {
  const [mode, setMode] = useState<Mode>("register");
  const [accountType, setAccountType] = useState<AccountType>("model");
  const [loginRole, setLoginRole] = useState<LoginRole>("model");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");

    try {
      const supabase = getSupabaseBrowserClient();

      if (mode === "login") {
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
        if (!signInData.user) throw new Error("Sign-in succeeded but no account was returned.");

        // The selected role is a routing/verification choice only. The database
        // profile remains the source of truth for all permissions.
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("account_role")
          .eq("id", signInData.user.id)
          .maybeSingle();
        if (profileError) throw profileError;
        if (!profile || profile.account_role !== loginRole) {
          const actual = profile?.account_role?.replaceAll("_", " ") ?? "unassigned";
          throw new Error(`This account is registered as ${actual}, not ${loginRoles.find((role) => role.value === loginRole)?.label}. Choose the correct sign-in role.`);
        }

        if (loginRole === "judge") {
          const { data: judge, error: judgeError } = await supabase
            .from("judges")
            .select("is_active")
            .eq("user_id", signInData.user.id)
            .maybeSingle();
          if (judgeError) throw judgeError;
          if (!judge?.is_active) throw new Error("Your judge account is not yet active. Please contact the LRML Commissioner.");
        }

        window.location.assign(loginRoles.find((role) => role.value === loginRole)?.destination ?? "/account/");
        return;
      }

      if (accountType === "model" && !adultConfirmed) {
        throw new Error("Please confirm that you are at least 18 years old to apply as a model.");
      }

      const { error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/confirmed/`,
          data: {
            full_name: fullName.trim(),
            requested_account_type: accountType,
            adult_eligibility_confirmed: accountType === "model" ? adultConfirmed : null,
          },
        },
      });
      if (signUpError) throw signUpError;

      setMessage("Your account request has been submitted. Check your email for the confirmation link. Requested access remains subject to LRML review and approval.");
      setPassword("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "We could not complete that request. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#fffaf2] px-5 py-10 text-[#211a17]">
      <div className="mx-auto max-w-xl">
        <Link href="/" className="inline-flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#4b2b20] text-lg font-black text-[#e7bd55]">L</span>
          <span><strong className="block tracking-[0.16em] text-[#4b2b20]">LRML</strong><small className="text-[10px] font-semibold tracking-wide text-[#8a6b4e]">LOVIST RECORDS MODEL'S LEAGUE</small></span>
        </Link>

        <section className="mt-10 rounded-3xl border border-[#eadfcf] bg-white p-7 shadow-sm sm:p-9">
          <p className="text-xs font-black tracking-[0.25em] text-[#d18a28]">MEMBER ACCESS</p>
          <h1 className="mt-3 text-3xl font-black text-[#4b2b20]">{mode === "register" ? "Create your LRML account" : "Welcome back"}</h1>
          <p className="mt-3 text-sm leading-6 text-[#78675c]">Register or sign in to access the Lovist Records Model's League platform.</p>

          <div className="mt-7 grid grid-cols-2 rounded-xl bg-[#f7efe4] p-1 text-sm font-bold">
            <button type="button" onClick={() => { setMode("register"); setError(""); setMessage(""); }} className={`rounded-lg px-3 py-3 ${mode === "register" ? "bg-[#4b2b20] text-white" : "text-[#6f5c50]"}`}>Register</button>
            <button type="button" onClick={() => { setMode("login"); setError(""); setMessage(""); }} className={`rounded-lg px-3 py-3 ${mode === "login" ? "bg-[#4b2b20] text-white" : "text-[#6f5c50]"}`}>Sign in</button>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 space-y-5">
            {mode === "login" && <label className="block text-sm font-bold text-[#4b2b20]">Sign in as
              <select value={loginRole} onChange={(e) => setLoginRole(e.target.value as LoginRole)} className="mt-2 w-full rounded-xl border border-[#e5d8c8] bg-white px-4 py-3 font-normal outline-none focus:border-[#e87524]">
                {loginRoles.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
              </select>
              <span className="mt-2 block text-xs font-normal leading-5 text-[#8a786b]">Choose the role already assigned to your account. This selection does not grant or change permissions.</span>
            </label>}
            {mode === "register" && <>
              <label className="block text-sm font-bold text-[#4b2b20]">Full name
                <input required autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-2 w-full rounded-xl border border-[#e5d8c8] px-4 py-3 font-normal outline-none focus:border-[#e87524]" placeholder="Enter your full name" />
              </label>
              <label className="block text-sm font-bold text-[#4b2b20]">I am registering as
                <select value={accountType} onChange={(e) => setAccountType(e.target.value as AccountType)} className="mt-2 w-full rounded-xl border border-[#e5d8c8] bg-white px-4 py-3 font-normal outline-none focus:border-[#e87524]">
                  <option value="model">Model applicant</option>
                  <option value="judge">Judge applicant</option>
                  <option value="staff">League staff applicant</option>
                </select>
              </label>
              {accountType === "model" && <label className="flex items-start gap-3 rounded-xl bg-[#fff6e8] p-4 text-sm leading-6 text-[#5e493b]">
                <input type="checkbox" checked={adultConfirmed} onChange={(e) => setAdultConfirmed(e.target.checked)} className="mt-1 h-4 w-4 accent-[#e87524]" />
                <span>I confirm that I am at least 18 years old and understand that my model application is subject to eligibility checks and approval.</span>
              </label>}
            </>}
            <label className="block text-sm font-bold text-[#4b2b20]">Email address
              <input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 w-full rounded-xl border border-[#e5d8c8] px-4 py-3 font-normal outline-none focus:border-[#e87524]" placeholder="you@example.com" />
            </label>
            <label className="block text-sm font-bold text-[#4b2b20]">Password
              <input required type="password" minLength={8} autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-[#e5d8c8] px-4 py-3 font-normal outline-none focus:border-[#e87524]" placeholder="At least 8 characters" />
            </label>

            {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            {message && <p role="status" className="rounded-xl bg-green-50 p-3 text-sm leading-6 text-green-900">{message}</p>}

            <button disabled={busy} className="w-full rounded-xl bg-[#4b2b20] px-5 py-4 font-bold text-white transition hover:bg-[#633a2b] disabled:cursor-wait disabled:opacity-60">
              {busy ? "Please wait…" : mode === "register" ? "Submit registration" : "Sign in"}
            </button>
          </form>

          <p className="mt-6 text-xs leading-5 text-[#8a786b]">Creating an account does not automatically grant judge, staff or administrator privileges. Access is assigned through LRML's approval process. Never share your password.</p>
          <Link href="/" className="mt-6 inline-block text-sm font-bold text-[#c66b24] hover:underline">← Back to LRML homepage</Link>
        </section>
      </div>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type ModelRecord = {
  id: string;
  public_name: string;
  biography: string | null;
  country: string | null;
  gender_category: string | null;
  status: "pending" | "approved" | "suspended" | "withdrawn";
  eligibility_verified_at: string | null;
  is_public: boolean;
};
type PortfolioSummary = { media_type: string; is_public: boolean };
type ApplicationRecord = { requested_account_type: string; status: "pending" | "ineligible" | "approved" | "rejected"; created_at: string; reviewed_at: string | null };

function Step({ done, title, detail, href, action }: {
  done: boolean; title: string; detail: string; href?: string; action?: string;
}) {
  return (
    <article className="flex gap-4 rounded-2xl border border-[#24415f] bg-[#10233d] p-5">
      <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border text-sm font-black ${done ? "border-[#00d9ff] bg-[#00d9ff] text-[#081426]" : "border-[#55718e] text-[#a9bfd8]"}`}>
        {done ? "✓" : "•"}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-extrabold text-[#eaf2fc]">{title}</h2>
          <span className={`rounded-full px-2 py-1 text-[10px] font-black uppercase tracking-wide ${done ? "bg-[#00d9ff]/15 text-[#00d9ff]" : "bg-[#ffb52e]/15 text-[#ffb52e]"}`}>
            {done ? "Complete" : "Outstanding"}
          </span>
        </div>
        <p className="mt-2 text-sm leading-6 text-[#a9bfd8]">{detail}</p>
        {href && action && <Link href={href} className="mt-3 inline-flex text-xs font-bold text-[#55bfff] underline underline-offset-4">{action}</Link>}
      </div>
    </article>
  );
}

export default function ModelOnboardingPage() {
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [emailConfirmed, setEmailConfirmed] = useState(false);
  const [requestedType, setRequestedType] = useState("");
  const [application, setApplication] = useState<ApplicationRecord | null>(null);
  const [model, setModel] = useState<ModelRecord | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioSummary[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const db = getSupabaseBrowserClient();
      const { data: auth, error: authError } = await db.auth.getUser();
      if (authError) throw authError;
      if (!auth.user) {
        setEmail("");
        setApplication(null);
        setModel(null);
        setPortfolio([]);
        return;
      }
      setEmail(auth.user.email ?? "");
      setEmailConfirmed(Boolean(auth.user.email_confirmed_at));
      const metadataType = typeof auth.user.user_metadata?.requested_account_type === "string" ? auth.user.user_metadata.requested_account_type : "";
      const [{ data: applicationRecord, error: applicationError }, { data: record, error: modelError }] = await Promise.all([
        db.from("registration_applications")
          .select("requested_account_type,status,created_at,reviewed_at")
          .eq("user_id", auth.user.id)
          .maybeSingle(),
        db.from("models")
          .select("id,public_name,biography,country,gender_category,status,eligibility_verified_at,is_public")
          .eq("user_id", auth.user.id)
          .maybeSingle(),
      ]);
      if (applicationError) throw applicationError;
      if (modelError) throw modelError;
      const applicationData = (applicationRecord ?? null) as ApplicationRecord | null;
      setApplication(applicationData);
      setRequestedType(applicationData?.requested_account_type ?? metadataType);
      if (!record) {
        setModel(null);
        setPortfolio([]);
        return;
      }
      setModel(record as ModelRecord);
      const { data: items, error: portfolioError } = await db.from("model_portfolios")
        .select("media_type,is_public")
        .eq("model_id", record.id);
      if (portfolioError) throw portfolioError;
      setPortfolio((items ?? []) as PortfolioSummary[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load your onboarding progress.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const modelApplication = application?.requested_account_type === "model" ? application : null;
  const applicationReviewed = Boolean(modelApplication && modelApplication.status !== "pending");
  const profileComplete = Boolean(model?.public_name.trim() && model.country?.trim() && model.gender_category);
  const hasImage = portfolio.some((item) => item.media_type === "image");
  const approved = model?.status === "approved";
  const verified = Boolean(model?.eligibility_verified_at);
  const published = Boolean(model?.is_public);
  const steps = [
    { title: "Confirm your email address", done: emailConfirmed, detail: emailConfirmed ? "Your sign-in email is confirmed." : "Use the confirmation link sent to your email address." },
    { title: "Commissioner application review", done: applicationReviewed, detail: modelApplication ? modelApplication.status === "pending" ? "Your model application has been received and is awaiting Commissioner review." : modelApplication.status === "approved" ? "Your model application has been approved. Your model profile is being prepared." : modelApplication.status === "ineligible" ? "Your model application was marked ineligible. Review the status shown above and contact the Commissioner if you believe this is incorrect." : "Your model application was not approved. Contact the Commissioner if you need clarification." : "No model application is linked to this account yet. Submit a Model Applicant registration to begin." },
    { title: "Complete your model profile", done: profileComplete, detail: "Add your professional model name, country and gender category.", href: "/model/profile/", action: "Edit profile" },
    { title: "Add portfolio photography", done: hasImage, detail: "Upload at least one image. New portfolio items remain private until you choose to publish them.", href: "/model/profile/", action: "Manage portfolio" },
    { title: "League participation approval", done: Boolean(approved), detail: model ? `Current participation status: ${model.status}. Only the Commissioner can approve participation.` : "Available after your model record has been created." },
    { title: "Independent adult eligibility verification", done: verified, detail: verified ? "The league has recorded an independent eligibility verification." : "The Commissioner must complete the league's independent verification process. Your self-declaration alone is not verification." },
    { title: "Public profile publication", done: published, detail: published ? "Your model profile is publicly listed." : "Your profile remains private until it is approved, independently verified and published by the Commissioner." },
  ];
  const completed = steps.filter((step) => step.done).length;

  return (
    <main className="min-h-screen bg-[#081426] px-4 py-10 text-[#eaf2fc] sm:px-6">
      <div className="mx-auto max-w-4xl">
        <header className="border-b border-[#24415f] pb-6">
          <Link href="/account/" className="text-xs font-black tracking-[0.2em] text-[#55bfff]">LRML · MEMBER ACCOUNT</Link>
          <p className="mt-4 text-xs font-black tracking-[0.22em] text-[#00d9ff]">MODEL MEMBER JOURNEY</p>
          <h1 className="mt-2 text-3xl font-black sm:text-4xl">Model registration & onboarding</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#a9bfd8]">Track the steps from account confirmation to a completed, publicly approved LRML model profile.</p>
        </header>

        {loading ? <p className="mt-8 rounded-2xl bg-[#10233d] p-7 text-sm text-[#a9bfd8]">Loading your onboarding progress…</p>
        : !email ? <section className="mt-8 rounded-2xl border border-[#24415f] bg-[#10233d] p-7">
          <h2 className="text-xl font-black">Sign in to continue</h2>
          <p className="mt-2 text-sm text-[#a9bfd8]">Your onboarding checklist is linked to your LRML account.</p>
          <Link href="/register/" className="mt-5 inline-flex rounded-xl bg-[#00d9ff] px-5 py-3 text-sm font-black text-[#081426]">Register / Sign in</Link>
        </section>
        : <>
          <section className="mt-7 rounded-3xl border border-[#24415f] bg-[#10233d] p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="text-xs font-bold tracking-wide text-[#55bfff]">SIGNED-IN ACCOUNT</p><h2 className="mt-2 break-all text-lg font-extrabold">{email}</h2><p className="mt-1 text-xs text-[#a9bfd8]">Requested access: {requestedType ? requestedType.replaceAll("_", " ") : "Member"}</p></div>
              <span className="rounded-full border border-[#00d9ff]/40 px-3 py-1 text-xs font-bold text-[#00d9ff]">{completed} / {steps.length} steps complete</span>
            </div>
            <div className="mt-6 h-2 overflow-hidden rounded-full bg-[#081426]"><div className="h-full rounded-full bg-[#00d9ff] transition-all" style={{ width: `${completed / steps.length * 100}%` }} /></div>
            {model && <p className="mt-4 text-sm text-[#a9bfd8]">Model record: <strong className="text-[#eaf2fc]">{model.public_name}</strong> · <span className="capitalize">{model.status}</span> · {portfolio.length} portfolio item(s)</p>}
          </section>

          {application && <section className="mt-6 rounded-2xl border border-[#24415f] bg-[#10233d] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-extrabold text-[#eaf2fc]">Registration application</h2><span className={`rounded-full px-3 py-1 text-xs font-black uppercase ${application.status === "approved" ? "bg-[#00d9ff]/15 text-[#00d9ff]" : application.status === "pending" ? "bg-[#ffb52e]/15 text-[#ffb52e]" : "bg-[#e87979]/15 text-[#ffb4b4]"}`}>{application.status}</span></div>
            <p className="mt-3 text-sm leading-6 text-[#a9bfd8]">Requested access: <strong className="capitalize text-[#eaf2fc]">{application.requested_account_type.replaceAll("_", " ")}</strong></p>
            <p className="mt-1 text-xs text-[#7892ad]">Submitted {new Date(application.created_at).toLocaleDateString()}{application.reviewed_at && " · Reviewed " + new Date(application.reviewed_at).toLocaleDateString()}</p>
            <p className="mt-3 text-sm leading-6 text-[#a9bfd8]">{application.status === "pending" ? "The Commissioner has not completed the review. Your requested role does not grant league permissions while the application is pending." : application.status === "approved" ? "Your application has been approved. Any role-specific access and model participation steps remain subject to the league's separate controls." : application.status === "ineligible" ? "The application is marked ineligible. You may contact the LRML Commissioner for clarification." : "The application was rejected. You may contact the LRML Commissioner for clarification."}</p>
          </section>}

          {!model && <section className="mt-6 rounded-2xl border border-[#ffb52e]/30 bg-[#10233d] p-5">
            <h2 className="font-extrabold text-[#ffb52e]">Your model profile is awaiting creation</h2>
            <p className="mt-2 text-sm leading-6 text-[#a9bfd8]">{requestedType === "model" ? "If you have submitted a model application, the Commissioner must review and approve it before your private model profile is created. If you have not applied yet, start with the registration page." : "This account has no linked model application. Choose Model Applicant when registering if you wish to enter the league as a model."}</p>
            <Link href="/register/" className="mt-4 inline-flex rounded-xl border border-[#315579] px-4 py-2 text-sm font-bold text-[#eaf2fc]">Registration / sign in</Link>
          </section>}

          <section className="mt-7 space-y-3">
            <h2 className="mb-3 text-xl font-black">Your onboarding checklist</h2>
            {steps.map((step) => <Step key={step.title} {...step} />)}
          </section>

          <section className="mt-7 rounded-2xl border border-[#24415f] bg-[#10233d] p-5">
            <h2 className="font-extrabold text-[#eaf2fc]">Important league safeguards</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-[#a9bfd8]">
              <li>Registration is subject to Commissioner review; creating an account does not grant league participation.</li>
              <li>Applicants must be at least 18. Independent eligibility verification is a separate administrative step.</li>
              <li>Portfolio uploads are private by default. Public visibility requires the appropriate approval and publication controls.</li>
              <li>The 2027 season remains on its scheduled timetable; this checklist does not open registration or change season settings.</li>
            </ul>
          </section>
          <div className="mt-7 flex flex-wrap gap-3"><Link href="/model/profile/" className="rounded-xl bg-[#00d9ff] px-5 py-3 text-sm font-black text-[#081426]">Open model profile & portfolio</Link><Link href="/account/notifications/" className="rounded-xl border border-[#315579] px-5 py-3 text-sm font-bold text-[#eaf2fc]">View notifications</Link></div>
        </>}
        {error && <p role="alert" className="mt-6 rounded-xl bg-[#3b1d2a] p-4 text-sm text-[#ffd5df]">{error}</p>}
        <p className="mt-8 text-center text-xs text-[#7892ad]">LRML · Midnight Navy · Electric Cyan · Sky Blue · Bright Amber</p>
      </div>
    </main>
  );
}

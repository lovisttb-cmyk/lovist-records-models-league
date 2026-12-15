import Link from "next/link";

export default function AuthConfirmedPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#fffaf2] px-5 py-12 text-[#211a17]">
      <section className="w-full max-w-lg rounded-3xl border border-[#eadfcf] bg-white p-9 text-center shadow-sm">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#f7efe4] text-2xl text-[#4b2b20]">✓</div>
        <p className="mt-6 text-xs font-black tracking-[0.25em] text-[#d18a28]">EMAIL CONFIRMATION</p>
        <h1 className="mt-3 text-3xl font-black text-[#4b2b20]">Confirmation link opened</h1>
        <p className="mt-4 leading-7 text-[#78675c]">If your email address has been confirmed, you can now sign in to LRML. Your requested account type remains subject to the league's review and approval.</p>
        <Link href="/register/" className="mt-7 inline-block rounded-xl bg-[#4b2b20] px-6 py-3 font-bold text-white">Continue to LRML sign in</Link>
      </section>
    </main>
  );
}

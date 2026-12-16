import Link from "next/link";

const divisions = [
  "Model's Premier League",
  "Model's Championship",
  "Model's Division 1",
  "Model's Division 2",
  "Model's Division 3",
  "Model's Conference Division",
];

const criteria = [
  ["Photogenic / Posing", "20%"],
  ["Runway", "20%"],
  ["Confidence / Presentation", "15%"],
  ["Creativity", "15%"],
  ["Commercial Modelling", "15%"],
  ["Professionalism / Discipline", "15%"],
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="border-b border-[#24415f] py-8 last:border-0"><h2 className="text-2xl font-black text-[#eaf2fc]">{title}</h2><div className="mt-4 space-y-3 text-sm leading-7 text-[#a9bfd8]">{children}</div></section>;
}

export default function RegulationsPage() {
  return (
    <main className="min-h-screen bg-[#081426] text-[#eaf2fc]">
      <header className="border-b border-[#24415f] bg-[#10233d] px-5 py-5"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4"><Link href="/" className="font-black tracking-[0.18em] text-[#eaf2fc]">LOVIST RECORDS · LRML</Link><nav className="flex flex-wrap gap-4 text-sm font-semibold text-[#eaf2fc]"><Link href="/divisions/">Divisions</Link><Link href="/fixtures/">Fixtures</Link><Link href="/standings/">Standings</Link><Link href="/judging/">Judging</Link><Link href="/awards/">Awards</Link></nav></div></header>
      <section className="bg-[#10233d] px-5 py-16 text-white sm:py-20"><div className="mx-auto max-w-6xl"><p className="text-xs font-black tracking-[0.28em] text-[#ffb52e]">OFFICIAL LEAGUE FRAMEWORK</p><h1 className="mt-3 text-4xl font-black sm:text-5xl">Competition Regulations</h1><p className="mt-5 max-w-3xl text-sm leading-7 text-[#a9bfd8]">A public summary of the approved LRML competition structure, fixture format, points system, judging framework, movement rules and award pathways.</p><p className="mt-5 text-xs font-bold tracking-[0.18em] text-[#ffb52e]">EXCELLENCE · STYLE · COMPETITION</p></div></section>
      <div className="mx-auto max-w-6xl px-5 py-10">
        <div className="rounded-2xl border border-[#24415f] bg-[#10233d] p-5 text-sm leading-6 text-[#a9bfd8]"><strong className="text-[#eaf2fc]">Status and interpretation.</strong> This page is a public summary of the league framework approved to date. Season-specific notices and formal Commissioner decisions remain authoritative for administration. It does not replace any separately issued detailed regulations.</div>
        <Section title="1. League structure"><p>The LRML competition is organised into six divisions, with a planned capacity of ten models in each division, for sixty model places across the league.</p><ol className="list-decimal space-y-1 pl-5">{divisions.map((name,index)=><li key={name}><strong className="text-[#eaf2fc]">{name}</strong> — Division {index+1}</li>)}</ol><p>Models of different gender categories compete within the same division structure. Gender-specific awards may also be presented.</p></Section>
        <Section title="2. Initial placement"><p>The founding competition is designed to rank all sixty eligible models. The resulting ranking determines initial division placement: ranks 1–10 enter the Premier League; 11–20 the Championship; 21–30 Division 1; 31–40 Division 2; 41–50 Division 3; and 51–60 the Conference Division.</p></Section>
        <Section title="3. Fixture format"><p>Within each division, every model is scheduled to compete against the other nine models twice. This produces eighteen fixtures per model, ninety fixtures per division and five hundred and forty fixtures across all six divisions in a full season.</p><p>Fixtures, scheduling and venue details are administered through the league's official competition system.</p></Section>
        <Section title="4. Match points and standings"><p>The official league points system is:</p><ul className="list-disc space-y-1 pl-5"><li>Win: <strong className="text-[#eaf2fc]">3 points</strong></li><li>Draw: <strong className="text-[#eaf2fc]">1 point</strong></li><li>Loss: <strong className="text-[#eaf2fc]">0 points</strong></li></ul><p>Standings are ordered by total points. The approved tie-break sequence is points, score difference, then scores for. If a tie remains unresolved at a promotion or relegation cutoff, confirmation of the affected movements is blocked until the tie is resolved under an authorised league decision.</p><p>The Commissioner records and confirms official match results. Published final results feed the official standings.</p></Section>
        <Section title="5. Promotion and relegation"><p>At the end of a completed season, the top two models in Divisions 2–6 are eligible for promotion by one division. The bottom two models in Divisions 1–5 are eligible for relegation by one division. The Premier League champion is the overall LRML champion for that season.</p><p>Season movements are confirmed only after the season's required competition records are complete and cutoff ties have been resolved. The Conference Division has no lower division for relegation, and the Premier League has no higher division for promotion.</p></Section>
        <Section title="6. Official judging framework"><p>Judges assess assigned fixtures using six criteria. Each criterion is scored from 0 to 100 and contributes to the weighted score as follows:</p><div className="overflow-hidden rounded-xl border border-[#24415f]"><table className="w-full text-left text-sm"><thead className="bg-[#10233d] text-white"><tr><th className="px-4 py-3">Judging criterion</th><th className="px-4 py-3 text-right">Weight</th></tr></thead><tbody>{criteria.map(([name,weight])=><tr key={name} className="border-t border-[#24415f]"><td className="px-4 py-3 font-semibold text-[#eaf2fc]">{name}</td><td className="px-4 py-3 text-right font-black text-[#ffb52e]">{weight}</td></tr>)}</tbody><tfoot className="bg-[#173553]"><tr><th className="px-4 py-3 text-[#eaf2fc]">Total</th><th className="px-4 py-3 text-right text-[#eaf2fc]">100%</th></tr></tfoot></table></div><p>The weighted season score is calculated from submitted assigned judge assessments. A score remains provisional until the model's required fixtures and assigned assessments are complete. Judging scores are distinct from official match points and division standings.</p></Section>
        <Section title="7. Awards and recognition"><p>Officially judged awards are determined using the approved competition measures:</p><ul className="list-disc space-y-1 pl-5"><li>LRML Model of the Year: highest final weighted score.</li><li>Best Male Model / Best Female Model: highest final weighted score in the respective category.</li><li>Best Runway Model: highest Runway average.</li><li>Most Photogenic: highest Photogenic / Posing average.</li><li>Best Commercial Model: highest Commercial Modelling average.</li><li>Best Creative Model: highest Creativity average.</li><li>Most Improved Model: greatest positive improvement against the preceding comparable season.</li><li>People's Choice: highest eligible public vote total.</li></ul><p>Tied award outcomes must be resolved before a winner is announced. Public voting is reserved for People's Choice; officially judged awards are not decided by public voting.</p></Section>
        <Section title="8. People's Choice voting"><p>Public voting requires a signed-in account and is limited to one vote per account for each award. Only eligible approved public models appear on the ballot. Voter identities remain private, and vote totals are made public only after the voting period closes.</p></Section>
        <Section title="9. Eligibility and league administration"><p>Participants in the adult modelling competition must be at least eighteen years old. A self-declaration is not, by itself, independent age verification. Model approval and public profile publication remain subject to the league's Commissioner-controlled review and verification process.</p><p>The Commissioner administers seasons, registrations, divisions, fixtures, official results, judge assignments, award decisions and season movements through the LRML platform. Role-based access controls govern protected league operations.</p></Section>
        <div className="mt-8 flex flex-wrap gap-3"><Link href="/judging/" className="rounded-xl bg-[#10233d] px-5 py-3 text-sm font-bold text-white">View judging standard</Link><Link href="/history/" className="rounded-xl border border-[#355675] bg-[#10233d] px-5 py-3 text-sm font-bold text-[#eaf2fc]">Season history</Link><Link href="/fixtures/" className="rounded-xl border border-[#355675] bg-[#10233d] px-5 py-3 text-sm font-bold text-[#eaf2fc]">Fixtures</Link></div>
      </div>
    </main>
  );
}

const divisions = [
  "Model's Premier League",
  "Model's Championship",
  "Model's Division 1",
  "Model's Division 2",
  "Model's Division 3",
  "Model's Conference Division",
];

const features = [
  ["The divisions", "Follow all six levels of the LRML competition."],
  ["Models & portfolios", "Discover registered models and their professional portfolios."],
  ["Fixtures & results", "Follow competition schedules, performances and league tables."],
  ["Awards & recognition", "Celebrate achievement, progress and excellence."],
  ["Season history", "Explore completed seasons, final tables, movements and award winners."],
];

const navItems = [
  ["Divisions", "/divisions/"],
  ["Models", "/models/"],
  ["Fixtures", "/fixtures/"],
  ["Results", "/results/"],
  ["Standings", "/standings/"],
  ["Rankings", "/rankings/"],
  ["History", "/history/"],
  ["Regulations", "/regulations/"],
  ["Judging", "/judging/"],
  ["Awards", "/awards/"],
  ["Media", "/media/"],
  ["Judge portal", "/judge/"],
];

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#081426] text-[#eaf2fc]">
      <header className="sticky top-0 z-30 border-b border-[#24415f] bg-[#081426]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <a href="/" className="flex items-center gap-3" aria-label="LRML home">
            <span className="grid h-12 w-12 place-items-center rounded-xl border border-[#00d9ff]/60 bg-[#10233d] text-xl font-black text-[#00d9ff] shadow-[0_0_24px_rgba(0,217,255,0.12)]">L</span>
            <span>
              <span className="block text-lg font-black tracking-[0.18em] text-white">LRML</span>
              <span className="block text-[9px] font-bold tracking-[0.13em] text-[#8ca9c8]">LOVIST RECORDS MODEL'S LEAGUE</span>
            </span>
          </a>
          <nav aria-label="Main navigation" className="hidden max-w-4xl flex-wrap items-center justify-end gap-x-5 gap-y-3 text-xs font-semibold text-[#c2d2e5] xl:flex">
            {navItems.map(([label, href]) => (
              <a key={href} href={href} className="transition hover:text-[#00d9ff]">{label}</a>
            ))}
            <a href="#about" className="transition hover:text-[#00d9ff]">About</a>
          </nav>
          <a href="/register/" className="rounded-full border border-[#ffb52e] bg-[#ffb52e] px-5 py-3 text-[11px] font-black tracking-wide text-[#081426] transition hover:bg-[#ffd071]">REGISTER / SIGN IN</a>
        </div>
        <nav aria-label="Explore LRML" className="flex gap-5 overflow-x-auto border-t border-[#24415f]/70 px-6 py-3 text-xs font-semibold text-[#c2d2e5] xl:hidden">
          {navItems.map(([label, href]) => (
            <a key={href} href={href} className="shrink-0 transition hover:text-[#00d9ff]">{label}</a>
          ))}
        </nav>
      </header>

      <section className="relative isolate border-b border-[#24415f] bg-[#081426]">
        <div className="absolute inset-0 -z-10" aria-hidden="true" style={{ backgroundImage: "radial-gradient(ellipse at 82% 18%, rgba(0,217,255,0.18), transparent 34%), radial-gradient(ellipse at 12% 88%, rgba(255,181,46,0.12), transparent 32%), linear-gradient(135deg, #081426 0%, #10233d 58%, #081426 100%)" }} />
        <div className="mx-auto grid max-w-7xl gap-12 px-6 py-24 md:grid-cols-[1.2fr_0.8fr] md:items-center md:py-32">
          <div>
            <p className="mb-6 text-[11px] font-black tracking-[0.35em] text-[#00d9ff]">A LOVIST RECORDS INITIATIVE</p>
            <h1 className="max-w-3xl text-5xl font-black leading-[1.05] tracking-tight text-white md:text-7xl">Where talent meets <span className="text-[#00d9ff]">competition.</span></h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-[#c2d2e5]">A dedicated league platform celebrating modelling excellence, professional growth, creativity and style.</p>
            <p className="mt-8 text-xs font-extrabold tracking-[0.22em] text-[#ffb52e]">EXCELLENCE <span className="text-[#00d9ff]">•</span> STYLE <span className="text-[#00d9ff]">•</span> COMPETITION</p>
            <div className="mt-10 flex flex-wrap gap-3">
              <a href="/divisions/" className="rounded-full bg-[#00d9ff] px-6 py-3 text-sm font-black text-[#081426] transition hover:bg-[#55bfff]">EXPLORE THE LEAGUE</a>
              <a href="/models/" className="rounded-full border border-[#6684a5] px-6 py-3 text-sm font-bold text-white transition hover:border-[#00d9ff] hover:text-[#00d9ff]">DISCOVER MODELS</a>
            </div>
          </div>
          <div className="overflow-hidden rounded-3xl border border-[#4c6b8d] bg-[#10233d]/75 shadow-2xl shadow-black/30"><img src="/lrml-fashion-editorial.svg" alt="Original LRML fashion editorial illustration with two runway model silhouettes" className="h-full min-h-[320px] w-full object-cover" /></div>
          <div className="rounded-3xl border border-[#4c6b8d] bg-[#10233d]/75 p-8 shadow-2xl shadow-black/30 backdrop-blur-sm">
            <p className="text-[11px] font-black tracking-[0.25em] text-[#ffb52e]">THE LEAGUE STRUCTURE</p>
            <p className="mt-4 text-7xl font-black tracking-tight text-white">60<span className="ml-2 text-2xl text-[#00d9ff]">PLACES</span></p>
            <p className="mt-1 text-sm text-[#a9bfd8]">planned model places</p>
            <div className="my-7 h-px bg-[#4c6b8d]/70" />
            <div className="grid grid-cols-2 gap-4">
              <div><p className="text-4xl font-black text-[#00d9ff]">6</p><p className="mt-1 text-sm text-[#c2d2e5]">Divisions</p></div>
              <div><p className="text-4xl font-black text-[#ffb52e]">10</p><p className="mt-1 text-sm text-[#c2d2e5]">Models per division</p></div>
            </div>
            <p className="mt-7 text-xs leading-5 text-[#8ca9c8]">Planned competition structure, subject to the league's approved regulations and registration process.</p>
          </div>
        </div>
      </section>

      <section id="divisions" className="mx-auto max-w-7xl px-6 py-20">
        <div className="mb-10 max-w-2xl">
          <p className="text-[11px] font-black tracking-[0.25em] text-[#00d9ff]">THE COMPETITION</p>
          <h2 className="mt-3 text-3xl font-black text-white md:text-4xl">Six divisions. One league.</h2>
          <p className="mt-4 leading-7 text-[#a9bfd8]">A structured pathway designed to recognise performance and support progression across the league.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {divisions.map((division, index) => (
            <a key={division} href="/divisions/" className="group rounded-2xl border border-[#24415f] bg-[#10233d]/70 p-6 transition hover:-translate-y-1 hover:border-[#00d9ff]/70 hover:bg-[#142d4b] hover:shadow-xl hover:shadow-[#00d9ff]/5">
              <p className="text-[11px] font-black tracking-[0.2em] text-[#ffb52e]">DIVISION {String(index + 1).padStart(2, "0")}</p>
              <h3 className="mt-4 text-xl font-extrabold text-white transition group-hover:text-[#00d9ff]">{division}</h3>
              <p className="mt-3 text-sm text-[#a9bfd8]">Competition information and standings will appear here.</p>
              <span className="mt-6 inline-block text-xs font-bold tracking-wide text-[#00d9ff]">VIEW DIVISION →</span>
            </a>
          ))}
        </div>
      </section>

      <section id="about" className="border-y border-[#24415f] bg-[#10233d]/75">
        <div className="mx-auto grid max-w-7xl gap-12 px-6 py-20 md:grid-cols-2 md:items-center">
          <div>
            <p className="text-[11px] font-black tracking-[0.25em] text-[#ffb52e]">ABOUT LRML</p>
            <h2 className="mt-3 text-3xl font-black text-white md:text-4xl">A platform built around professional modelling.</h2>
          </div>
          <p className="text-lg leading-8 text-[#c2d2e5]">Lovist Records Model's League is being developed as an independent digital platform under Lovist Records. It brings model profiles, league administration, competition activity and recognition together in one place.</p>
        </div>
      </section>

      <section id="platform" className="mx-auto max-w-7xl px-6 py-20">
        <p className="text-[11px] font-black tracking-[0.25em] text-[#00d9ff]">THE LRML PLATFORM</p>
        <h2 className="mt-3 text-3xl font-black text-white md:text-4xl">Everything in one league home.</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(([title, description], index) => (
            <article key={title} className="rounded-2xl border border-[#24415f] bg-[#10233d]/65 p-6 transition hover:border-[#55bfff]/70">
              <span className="text-sm font-black text-[#ffb52e]">0{index + 1}</span>
              <h3 className="mt-5 font-extrabold text-white">{title}</h3>
              <p className="mt-3 text-sm leading-6 text-[#a9bfd8]">{description}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="border-t border-[#24415f] bg-[#050d19] px-6 py-8 text-center text-xs text-[#8ca9c8]">
        © {new Date().getFullYear()} Lovist Records Model's League. All rights reserved.
      </footer>
    </main>
  );
}

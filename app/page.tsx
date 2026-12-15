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

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden">
      <header className="border-b border-[#eadfcf] bg-[#fffaf2]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <a href="/" className="flex items-center gap-3" aria-label="LRML home">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#4b2b20] text-lg font-black text-[#e7bd55]">L</span>
            <span>
              <span className="block text-lg font-black tracking-[0.16em] text-[#4b2b20]">LRML</span>
              <span className="block text-[10px] font-semibold tracking-[0.12em] text-[#8a6b4e]">LOVIST RECORDS MODEL'S LEAGUE</span>
            </span>
          </a>
          <nav className="hidden items-center gap-7 text-sm font-semibold text-[#4b2b20] md:flex">
            <a href="/divisions/" className="hover:text-[#e87524]">Divisions</a>
            <a href="/models/" className="hover:text-[#e87524]">Models</a>
            <a href="/fixtures/" className="hover:text-[#e87524]">Fixtures</a>
            <a href="/results/" className="hover:text-[#e87524]">Results</a>
            <a href="/standings/" className="hover:text-[#e87524]">Standings</a><a href="/rankings/" className="hover:text-[#e87524]">Rankings</a><a href="/history/" className="hover:text-[#e87524]">History</a><a href="/regulations/" className="hover:text-[#e87524]">Regulations</a><a href="/judging/" className="hover:text-[#e87524]">Judging standard</a><a href="/awards/" className="hover:text-[#e87524]">Awards</a><a href="/media/" className="hover:text-[#e87524]">Media</a>
            <a href="/judge/" className="hover:text-[#e87524]">Judge portal</a>
            <a href="#about" className="hover:text-[#e87524]">About</a>
            <a href="#platform" className="hover:text-[#e87524]">The platform</a>
          </nav>
          <a href="/register/" className="rounded-full bg-[#e87524] px-5 py-3 text-xs font-black text-white transition hover:bg-[#cf641d]">REGISTER / SIGN IN</a>
        </div>
      </header>

      <section className="relative bg-[#4b2b20] text-white">
        <div className="absolute inset-0 opacity-20" aria-hidden="true" style={{ backgroundImage: "radial-gradient(circle at 80% 20%, #e87524 0, transparent 30%), radial-gradient(circle at 15% 90%, #d6a62e 0, transparent 28%)" }} />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-6 py-24 md:grid-cols-[1.2fr_0.8fr] md:items-center md:py-32">
          <div>
            <p className="mb-6 text-xs font-bold tracking-[0.35em] text-[#f0c75d]">A LOVIST RECORDS INITIATIVE</p>
            <h1 className="max-w-3xl text-5xl font-black leading-[1.05] tracking-tight md:text-7xl">Where talent meets <span className="text-[#f0c75d]">competition.</span></h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-[#f2e8df]">A dedicated league platform celebrating modelling excellence, professional growth, creativity and style.</p>
            <p className="mt-8 text-sm font-extrabold tracking-[0.22em] text-[#f0c75d]">EXCELLENCE <span className="text-[#e87524]">•</span> STYLE <span className="text-[#e87524]">•</span> COMPETITION</p>
          </div>
          <div className="rounded-3xl border border-white/15 bg-white/[0.07] p-8 shadow-2xl backdrop-blur-sm">
            <p className="text-xs font-bold tracking-[0.25em] text-[#f0c75d]">THE LEAGUE STRUCTURE</p>
            <p className="mt-4 text-6xl font-black">60</p>
            <p className="mt-1 text-sm text-[#eadbd0]">planned model places</p>
            <div className="my-7 h-px bg-white/15" />
            <div className="grid grid-cols-2 gap-4">
              <div><p className="text-3xl font-black">6</p><p className="text-sm text-[#eadbd0]">Divisions</p></div>
              <div><p className="text-3xl font-black">10</p><p className="text-sm text-[#eadbd0]">Models per division</p></div>
            </div>
            <p className="mt-7 text-xs leading-5 text-[#cdb9aa]">Planned competition structure, subject to the league's approved regulations and registration process.</p>
          </div>
        </div>
      </section>

      <section id="divisions" className="mx-auto max-w-7xl px-6 py-20">
        <div className="mb-10 max-w-2xl">
          <p className="text-xs font-bold tracking-[0.25em] text-[#d18a28]">THE COMPETITION</p>
          <h2 className="mt-3 text-3xl font-black text-[#4b2b20] md:text-4xl">Six divisions. One league.</h2>
          <p className="mt-4 leading-7 text-[#78675c]">A structured pathway designed to recognise performance and support progression across the league.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {divisions.map((division, index) => (
            <article key={division} className="rounded-2xl border border-[#eadfcf] bg-white p-6 transition hover:-translate-y-1 hover:shadow-lg">
              <p className="text-xs font-black tracking-[0.2em] text-[#d18a28]">DIVISION {String(index + 1).padStart(2, "0")}</p>
              <h3 className="mt-4 text-xl font-extrabold text-[#4b2b20]">{division}</h3>
              <p className="mt-3 text-sm text-[#8a786b]">Competition information and standings will appear here.</p>
            </article>
          ))}
        </div>
      </section>

      <section id="about" className="bg-[#f3eadc]">
        <div className="mx-auto grid max-w-7xl gap-12 px-6 py-20 md:grid-cols-2 md:items-center">
          <div>
            <p className="text-xs font-bold tracking-[0.25em] text-[#d18a28]">ABOUT LRML</p>
            <h2 className="mt-3 text-3xl font-black text-[#4b2b20] md:text-4xl">A platform built around professional modelling.</h2>
          </div>
          <p className="text-lg leading-8 text-[#6f5c50]">Lovist Records Model's League is being developed as an independent digital platform under Lovist Records. It will bring model profiles, league administration, competition activity and recognition together in one place.</p>
        </div>
      </section>

      <section id="platform" className="mx-auto max-w-7xl px-6 py-20">
        <p className="text-xs font-bold tracking-[0.25em] text-[#d18a28]">THE LRML PLATFORM</p>
        <h2 className="mt-3 text-3xl font-black text-[#4b2b20] md:text-4xl">Everything in one league home.</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(([title, description], index) => (
            <article key={title} className="rounded-2xl bg-[#fff6e8] p-6">
              <span className="text-sm font-black text-[#e87524]">0{index + 1}</span>
              <h3 className="mt-5 font-extrabold text-[#4b2b20]">{title}</h3>
              <p className="mt-3 text-sm leading-6 text-[#78675c]">{description}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="bg-[#281812] px-6 py-8 text-center text-xs text-[#d9c8ba]">
        © {new Date().getFullYear()} Lovist Records Model's League. All rights reserved.
      </footer>
    </main>
  );
}

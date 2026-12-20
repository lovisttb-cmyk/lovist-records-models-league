import ModelSpotlight from "@/components/model-spotlight";
import FeaturedNews from "@/components/featured-news";

const divisions = [
  { name: "Model's Premier League", image: "photo-1539109136881-3be0616acf4b", tone: "Premier division" },
  { name: "Model's Championship", image: "photo-1529139574466-a303027c1d8b", tone: "The next level" },
  { name: "Model's Division 1", image: "photo-1509631179647-0177331693ae", tone: "Performance & presence" },
  { name: "Model's Division 2", image: "photo-1515886657613-9f3515b0c78f", tone: "Style & expression" },
  { name: "Model's Division 3", image: "photo-1506794778202-cad84cf45f1d", tone: "Emerging talent" },
  { name: "Model's Conference Division", image: "photo-1534528741775-53994a69daeb", tone: "The league pathway" },
];

const features = [
  ["The divisions", "Six competitive levels with a clear route for progression."],
  ["Models & portfolios", "Discover approved model profiles and professional portfolios."],
  ["Fixtures & results", "Follow published schedules, confirmed results and standings."],
  ["Awards & recognition", "Celebrate achievement, creativity and professional excellence."],
  ["Season history", "Explore completed seasons, final tables and award winners."],
];

const navItems = [
  ["Divisions", "/divisions/"], ["Models", "/models/"], ["Fixtures", "/fixtures/"],
  ["Results", "/results/"], ["Standings", "/standings/"], ["Rankings", "/rankings/"], ["Cups", "/cups/"],
  ["History", "/history/"], ["Season Calendar", "/calendar/"], ["Regulations", "/regulations/"], ["Judging", "/judging/"],
  ["Awards", "/awards/"], ["Media", "/media/"], ["Judge portal", "/judge/"],
];

const photo = (id: string, width = 1000) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;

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
            {navItems.map(([label, href]) => <a key={href} href={href} className="transition hover:text-[#00d9ff]">{label}</a>)}
          </nav>
          <a href="/register/" className="rounded-full border border-[#ffb52e] bg-[#ffb52e] px-5 py-3 text-[11px] font-black tracking-wide text-[#081426] transition hover:bg-[#ffd071]">REGISTER / SIGN IN</a>
        </div>
        <nav aria-label="Explore LRML" className="flex gap-5 overflow-x-auto border-t border-[#24415f]/70 px-6 py-3 text-xs font-semibold text-[#c2d2e5] xl:hidden">
          {navItems.map(([label, href]) => <a key={href} href={href} className="shrink-0 transition hover:text-[#00d9ff]">{label}</a>)}
        </nav>
      </header>

      <section className="relative isolate border-b border-[#24415f] bg-[#081426]">
        <div className="absolute inset-0 -z-10" aria-hidden="true" style={{ backgroundImage: "linear-gradient(90deg, #081426 0%, rgba(8,20,38,.96) 35%, rgba(8,20,38,.36) 100%), linear-gradient(0deg, #081426 0%, transparent 45%), url('" + photo("photo-1539109136881-3be0616acf4b", 2000) + "')" , backgroundPosition: "center, center, center 35%", backgroundSize: "cover" }} />
        <div className="mx-auto grid max-w-7xl gap-12 px-6 py-24 md:grid-cols-[1.1fr_.9fr] md:items-center md:py-32">
          <div className="relative z-10">
            <p className="mb-6 text-[11px] font-black tracking-[0.35em] text-[#00d9ff]">A LOVIST RECORDS INITIATIVE</p>
            <h1 className="max-w-3xl text-5xl font-black leading-[1.02] tracking-tight text-white md:text-7xl">Where talent meets <span className="text-[#00d9ff]">competition.</span></h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-[#d5e1ef]">A professional modelling league celebrating presence, creativity, discipline and style.</p>
            <p className="mt-8 text-xs font-extrabold tracking-[0.22em] text-[#ffb52e]">EXCELLENCE <span className="text-[#00d9ff]">•</span> STYLE <span className="text-[#00d9ff]">•</span> COMPETITION</p>
            <div className="mt-10 flex flex-wrap gap-3">
              <a href="/divisions/" className="rounded-full bg-[#00d9ff] px-6 py-3 text-sm font-black text-[#081426] transition hover:bg-[#55bfff]">EXPLORE THE LEAGUE</a>
              <a href="/models/" className="rounded-full border border-[#a9bfd8]/70 bg-[#081426]/40 px-6 py-3 text-sm font-bold text-white transition hover:border-[#00d9ff] hover:text-[#00d9ff]">DISCOVER MODELS</a>
            </div>
            <p className="mt-8 text-[10px] font-semibold tracking-[.18em] text-[#9bb2cc]">EDITORIAL CAMPAIGN PHOTOGRAPHY · NOT CONTESTANT PROFILES</p>
          </div>
          <div className="relative hidden min-h-[430px] md:block">
            <div className="absolute right-8 top-0 h-[390px] w-[72%] overflow-hidden rounded-[2rem] border border-[#7ca4c8]/40 shadow-2xl shadow-black/50">
              <img src={photo("photo-1529139574466-a303027c1d8b", 1100)} alt="Fashion editorial model in a runway-inspired look" className="h-full w-full object-cover object-center" />
            </div>
            <div className="absolute bottom-0 left-0 h-52 w-44 overflow-hidden rounded-2xl border-4 border-[#081426] shadow-2xl">
              <img src={photo("photo-1506794778202-cad84cf45f1d", 500)} alt="Male fashion portrait for editorial campaign" className="h-full w-full object-cover" />
            </div>
            <div className="absolute bottom-8 right-0 rounded-xl border border-[#00d9ff]/50 bg-[#081426]/90 px-5 py-4 backdrop-blur">
              <p className="text-[10px] font-black tracking-[.2em] text-[#00d9ff]">LRML 2027</p>
              <p className="mt-1 text-sm font-bold text-white">The inaugural season</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-5 px-6 py-10 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#24415f] bg-[#10233d]/80 p-6"><p className="text-4xl font-black text-white">60</p><p className="mt-2 text-xs font-bold uppercase tracking-[.18em] text-[#a9bfd8]">Planned model places</p></div>
        <div className="rounded-2xl border border-[#24415f] bg-[#10233d]/80 p-6"><p className="text-4xl font-black text-[#00d9ff]">06</p><p className="mt-2 text-xs font-bold uppercase tracking-[.18em] text-[#a9bfd8]">League divisions</p></div>
        <div className="rounded-2xl border border-[#24415f] bg-[#10233d]/80 p-6"><p className="text-4xl font-black text-[#ffb52e]">10</p><p className="mt-2 text-xs font-bold uppercase tracking-[.18em] text-[#a9bfd8]">Planned places per division</p></div>
      </section>

      <section id="divisions" className="mx-auto max-w-7xl px-6 py-16">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-[11px] font-black tracking-[0.25em] text-[#00d9ff]">THE COMPETITION</p>
            <h2 className="mt-3 text-3xl font-black text-white md:text-4xl">Six divisions. One league.</h2>
            <p className="mt-4 leading-7 text-[#a9bfd8]">A structured pathway designed to recognise performance and support progression across the league.</p>
          </div>
          <a href="/divisions/" className="text-xs font-black tracking-wide text-[#00d9ff] hover:text-white">EXPLORE DIVISIONS ↗</a>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {divisions.map((division, index) => (
            <a key={division.name} href="/divisions/" className="group relative isolate min-h-[330px] overflow-hidden rounded-2xl border border-[#365575] bg-[#10233d] shadow-xl shadow-black/20">
              <img src={photo(division.image, 850)} alt="" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
              <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#06101e] via-[#081426]/35 to-[#081426]/5" />
              <div className="absolute left-5 top-5 rounded-full border border-white/30 bg-[#081426]/65 px-3 py-1.5 text-[10px] font-black tracking-[.18em] text-[#ffcf70] backdrop-blur">DIVISION {String(index + 1).padStart(2, "0")}</div>
              <div className="absolute inset-x-0 bottom-0 p-6">
                <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#66ddf3]">{division.tone}</p>
                <h3 className="mt-2 max-w-xs text-2xl font-black leading-tight text-white">{division.name}</h3>
                <span className="mt-5 inline-block text-xs font-black tracking-wide text-white transition group-hover:text-[#00d9ff]">VIEW DIVISION ↗</span>
              </div>
            </a>
          ))}
        </div>
        <p className="mt-6 text-xs leading-6 text-[#8099b5]">The six divisions and 60 places represent the planned league structure. Official model entries and standings will appear following approval and publication.</p>
      </section>

      <ModelSpotlight />

      <FeaturedNews />

      <section className="border-y border-[#24415f] bg-[#10233d]/65">
        <div className="mx-auto grid max-w-7xl gap-12 px-6 py-20 md:grid-cols-[.8fr_1.2fr] md:items-center">
          <div>
            <p className="text-[11px] font-black tracking-[0.25em] text-[#ffb52e]">THE LRML STANDARD</p>
            <h2 className="mt-3 text-3xl font-black text-white md:text-4xl">More than a runway. A platform for progress.</h2>
            <p className="mt-5 leading-7 text-[#c2d2e5]">Lovist Records Model's League brings model portfolios, structured competition, professional judging and recognition together in one independent platform.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {features.map(([title, description], index) => (
              <article key={title} className="rounded-2xl border border-[#365575] bg-[#081426]/70 p-6 transition hover:border-[#00d9ff]/60">
                <span className="text-xs font-black text-[#ffb52e]">0{index + 1}</span>
                <h3 className="mt-3 font-extrabold text-white">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#a9bfd8]">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="relative overflow-hidden rounded-3xl border border-[#365575] bg-[#10233d]">
          <img src={photo("photo-1515886657613-9f3515b0c78f", 1600)} alt="Fashion editorial campaign portrait" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-35" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#081426] via-[#081426]/85 to-[#081426]/20" />
          <div className="relative max-w-2xl px-8 py-16 md:px-14 md:py-20">
            <p className="text-[11px] font-black tracking-[.25em] text-[#00d9ff]">YOUR JOURNEY STARTS HERE</p>
            <h2 className="mt-4 text-3xl font-black text-white md:text-5xl">Ready to take your place in the league?</h2>
            <p className="mt-5 leading-7 text-[#d0ddec]">Explore the LRML platform and learn about the registration and eligibility process.</p>
            <a href="/register/" className="mt-8 inline-flex rounded-full bg-[#ffb52e] px-7 py-3.5 text-sm font-black text-[#081426] transition hover:bg-[#ffd071]">REGISTER / SIGN IN</a>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#24415f] bg-[#050d19] px-6 py-8 text-center text-xs text-[#8ca9c8]">
        © {new Date().getFullYear()} Lovist Records Model's League. All rights reserved.
      </footer>
    </main>
  );
}

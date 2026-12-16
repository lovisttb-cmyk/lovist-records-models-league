type Props = { variant?: "divisions" | "models" | "results" | "awards" | "media" | "fixtures" | "standings" | "rankings" | "history" | "judging" };

const campaigns: Record<NonNullable<Props["variant"]>, string> = {
  divisions: "photo-1529139574466-a303027c1d8b",
  models: "photo-1534528741775-53994a69daeb",
  results: "photo-1509631179647-0177331693ae",
  awards: "photo-1515886657613-9f3515b0c78f",
  media: "photo-1524504388940-b1c1722653e1",
  fixtures: "photo-1531058020387-3be344556be6",
  standings: "photo-1529139574466-a303027c1d8b",
  rankings: "photo-1509631179647-0177331693ae",
  history: "photo-1515886657613-9f3515b0c78f",
  judging: "photo-1534528741775-53994a69daeb",
};

export default function LrmlEditorialBanner({ variant = "models" }: Props) {
  const photo = campaigns[variant];
  return (
    <figure className="relative mt-8 h-56 overflow-hidden rounded-2xl border border-[#24415f] bg-[#10233d] sm:h-72">
      <img
        src={`https://images.unsplash.com/${photo}?auto=format&fit=crop&w=1800&q=85`}
        alt="Editorial fashion campaign imagery for the Lovist Records Model's League; not an official contestant portrait"
        className="h-full w-full object-cover object-center"
        loading="lazy"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#081426]/90 via-[#081426]/30 to-transparent" />
      <figcaption className="absolute bottom-4 left-5 rounded-full border border-white/20 bg-[#081426]/75 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#eaf2fc] backdrop-blur-sm">
        LRML · Editorial campaign imagery
      </figcaption>
    </figure>
  );
}

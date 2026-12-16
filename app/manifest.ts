export const dynamic = "force-static";

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lovist Records Model's League",
    short_name: "LRML",
    description: "Excellence, Style and Competition",
    start_url: "/",
    display: "standalone",
    background_color: "#fffaf2",
    theme_color: "#4b2b20",
    orientation: "portrait",
    categories: ["lifestyle", "sports"],
  };
}

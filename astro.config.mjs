import { defineConfig } from "astro/config";

// The site lives in site/ so the scraper keeps src/. It is built from the scrape output in data/.
export default defineConfig({
  srcDir: "./site",
  publicDir: "./site/public",
  outDir: "./dist",
  trailingSlash: "always",
  // GitHub Pages serves a project site under /<repository>/; the deploy workflow sets SWIMTIMES_BASE.
  base: process.env.SWIMTIMES_BASE ?? "/",
});

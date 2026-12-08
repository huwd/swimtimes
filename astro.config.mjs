import { defineConfig } from "astro/config";

// The site lives in site/ so the scraper keeps src/. It is built from the scrape output in data/.
export default defineConfig({
  srcDir: "./site",
  publicDir: "./site/public",
  outDir: "./dist",
  trailingSlash: "always",
  // Set SWIMTIMES_BASE to serve the site under a sub-path, such as /swimtimes.
  base: process.env.SWIMTIMES_BASE ?? "/",
});

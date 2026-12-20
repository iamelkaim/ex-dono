import { defineConfig } from "astro/config";

// SITE et BASE_PATH sont fournis par le workflow GitHub Pages.
export default defineConfig({
  site: process.env.SITE || undefined,
  base: process.env.BASE_PATH || "/",
  trailingSlash: "ignore",
});

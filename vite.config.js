import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

// 1.1.30: CACHE_VERSION v dist/sw.js podľa obsahu zostavy (JS, CSS, index.html) —
// nová verzia platformy = nová cache bez ručného prepisovania sw.js.
function swCacheVersion() {
  let outDir = "dist";
  return {
    name: "mateco-sw-cache-version",
    apply: "build",
    configResolved(c) { outDir = c.build.outDir; },
    writeBundle(_, bundle) {
      const f = join(outDir, "sw.js");
      if (!existsSync(f)) return;
      const hash = createHash("sha256");
      for (const k of Object.keys(bundle).sort()) hash.update(k).update(bundle[k].code ?? bundle[k].source ?? ""); // aj index.html (inline skripty)
      const h = hash.digest("hex").slice(0, 10);
      const src = readFileSync(f, "utf8");
      const out = src.replace(/const CACHE_VERSION = "[^"]*"/, `const CACHE_VERSION = "mateco-appshell-${h}"`);
      if (out === src) throw new Error("sw.js: CACHE_VERSION sa nenašla");
      writeFileSync(f, out);
    },
  };
}

// base: "./" znamená relatívne cesty k súborom (JS/CSS) — funguje to na GitHub
// Pages bez ohľadu na to, ako sa repozitár volá, netreba nič ručne meniť.
export default defineConfig({
  plugins: [react(), swCacheVersion()],
  base: "./",
  // Automatické testy (npm test, aj na GitHube pred nasadením) — bežia bez databázy.
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.js"],
    env: { VITE_SUPABASE_URL: "http://localhost:54321", VITE_SUPABASE_ANON_KEY: "test" },
  },
  build: {
    // Bez zdrojových máp (.js.map) — nasadená platforma nemá odhaľovať neminifikovaný zdroj (bezpečnosť k65).
    sourcemap: false,
    // Knižnice (React, Supabase, Sentry) v samostatnom súbore — pri novej verzii sa mení len
    // súbor platformy, knižnice ostanú v prehliadači uložené a znova sa nesťahujú (v1.0.807).
    rollupOptions: {
      output: {
        manualChunks: { kniznice: ["react", "react-dom", "@supabase/supabase-js", "@sentry/react"] },
      },
    },
  },
});

import { library } from "@r_masseater/msch/library";
import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { defineConfig } from "vite-plus";

import { fumx } from "./src/vite.ts";

export default defineConfig({
  msch: {
    oracles: true,
    fallow: { ignoreDependencies: ["langium-cli"] },
  },
  plugins: [fumx()],
  run: {
    tasks: {
      grammar: "langium generate",
      "grammar:check": "langium generate && git diff --exit-code -- generated",
      typecheck: "tsrs --runExternalCode",
      test: { command: "blood pkg fetch && blood test blood && vp test run", cache: lockedCache() },
      build: { command: "vp pack", cache: lockedCache() },
      verify: { command: [], dependsOn: ["grammar:check", "typecheck", "build"] },
    },
  },
  pack: await library({
    directory: import.meta.dirname,
    tsconfig: "tsconfig.build.json",
    dts: true,
    hash: "content",
    groups: [{ subpaths: ["./mapper"] }, { subpaths: ["fumx"], dts: false }],
  }),
  test: {
    include: ["src/**/*.test.ts"],
    isolate: false,
    testTimeout: 60_000,
  },
});

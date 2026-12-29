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
      "grammar:check": {
        command: [
          "rm -rf node_modules/.grammar",
          "mkdir -p node_modules/.grammar",
          "cp -R langium-config.json src node_modules/.grammar/",
          "langium generate --file node_modules/.grammar/langium-config.json",
          "diff -r generated node_modules/.grammar/generated",
        ],
        cache: false,
      },
      typecheck: "tsrs --runExternalCode",
      test: { command: "vp test run", cache: lockedCache() },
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

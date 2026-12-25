import { library } from "@r_masseater/msch/library";
import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { defineConfig } from "vite-plus";

export default defineConfig({
  msch: {
    oracles: true,
    fallow: {
      dynamicallyLoaded: [
        "bin/build-genre-tables.ts",
        "bin/build-style-tables.ts",
        "bin/find-habits.ts",
      ],
    },
  },
  run: {
    tasks: {
      typecheck: "tsrs --runExternalCode",
      test: { command: "vp test run", cache: lockedCache() },
      build: { command: "vp pack", cache: lockedCache() },
      verify: { command: [], dependsOn: ["typecheck", "build"] },
      "build-style-tables": { command: "node bin/build-style-tables.ts", cache: false },
      "build-genre-tables": { command: "node bin/build-genre-tables.ts", cache: false },
      "find-habits": { command: "node bin/find-habits.ts", cache: false },
    },
  },
  pack: await library({
    directory: import.meta.dirname,
    dts: true,
  }),
  test: {
    include: ["src/**/*.test.ts"],
    isolate: false,
    testTimeout: 60_000,
  },
});

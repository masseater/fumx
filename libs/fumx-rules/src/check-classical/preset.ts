import { definePlugin } from "@r_masseater/fumx";
import type { FumxSettings, LintPlugin as Plugin } from "@r_masseater/fumx";

import { parallelPerfects } from "./parallel-perfects.ts";
import { unresolvedDissonance } from "./unresolved-dissonance.ts";

/** @hime5 fumx-rules.preset.classical-plugin */
export const classicalPlugin: Plugin = definePlugin({
  rules: {
    "parallel-perfects": parallelPerfects,
    "unresolved-dissonance": unresolvedDissonance,
  },
});

export const classical = (): FumxSettings => ({
  plugins: { classical: classicalPlugin },
  rules: {
    "classical/parallel-perfects": "error",
    "classical/unresolved-dissonance": "error",
  },
});

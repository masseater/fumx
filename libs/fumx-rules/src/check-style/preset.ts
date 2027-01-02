import { definePlugin } from "@r_masseater/fumx";

import BACH_CHORALES from "#/check-style/data/bach-chorales.json" with { type: "json" };
import type { FumxSettings, Plugin } from "#/settings-types.ts";

import { rareTransitionOf } from "./rare-transition.ts";

/** @hime5 fumx-rules.preset.bach-plugin */
export const bachPlugin: Plugin = definePlugin({
  rules: { "rare-transition": rareTransitionOf(BACH_CHORALES) },
});

export const bach = (): FumxSettings => ({
  plugins: { bach: bachPlugin },
  rules: { "bach/rare-transition": "error" },
});

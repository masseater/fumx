import { definePlugin } from "@r_masseater/fumx";
import type { FumxSettings, LintPlugin as Plugin } from "@r_masseater/fumx";

import BACH_CHORALES from "#/check-style/data/bach-chorales.json" with { type: "json" };
import type { StyleTable } from "#/style-table.ts";

import { rareTransitionOf } from "./rare-transition.ts";

/** @hime5 fumx-rules.preset.bach-plugin */
export const bachPlugin: Plugin = definePlugin({
  rules: { "rare-transition": rareTransitionOf(BACH_CHORALES) },
});

export const bach = (): FumxSettings => ({
  plugins: { bach: bachPlugin },
  rules: { "bach/rare-transition": "error" },
});

export const stylePluginOf = (table: StyleTable): Plugin =>
  definePlugin({ rules: { "rare-transition": rareTransitionOf(table) } });

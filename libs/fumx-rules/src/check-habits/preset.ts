import { definePlugin } from "@r_masseater/fumx";
import type { FumxSettings, LintPlugin as Plugin } from "@r_masseater/fumx";

import { HABIT_KIND } from "#/style-rules.ts";
import type { StyleRules } from "#/style-rules.ts";

import { habitRuleOf } from "./habit-rule.ts";

export const styleRulesPluginOf = (rules: StyleRules): Plugin =>
  definePlugin({
    rules: {
      keep: habitRuleOf({ rules, kind: HABIT_KIND.keep }),
      fix: habitRuleOf({ rules, kind: HABIT_KIND.fix }),
      suggest: habitRuleOf({ rules, kind: HABIT_KIND.suggest }),
    },
  });

/** @hime5 fumx-rules.preset.style-rules-preset */
export type StyleRulesPreset = Readonly<{ plugin: string; rules: StyleRules }>;

export const styleRules = ({ plugin, rules }: StyleRulesPreset): FumxSettings => ({
  plugins: { [plugin]: styleRulesPluginOf(rules) },
  rules: {
    [`${plugin}/keep`]: "error",
    [`${plugin}/fix`]: "error",
    [`${plugin}/suggest`]: "error",
  },
});

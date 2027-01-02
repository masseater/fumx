import { definePlugin } from "@r_masseater/fumx";

import type { FumxSettings, Plugin } from "#/settings-types.ts";

import { namedProgression } from "./named.ts";

/** @hime5 fumx-rules.preset.progressions-plugin */
export const progressionsPlugin: Plugin = definePlugin({
  rules: { named: namedProgression },
});

export const progressions = (): FumxSettings => ({
  plugins: { progressions: progressionsPlugin },
  rules: { "progressions/named": "error" },
});

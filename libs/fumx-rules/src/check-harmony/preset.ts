import { definePlugin } from "@r_masseater/fumx";
import type { FumxSettings, LintPlugin as Plugin } from "@r_masseater/fumx";

import { chordAboveMelody } from "./chord-above-melody.ts";
import { crowdedLowMids } from "./crowded-low-mids.ts";
import { lowIntervalLimit } from "./low-interval-limit.ts";
import { semitoneClash } from "./semitone-clash.ts";
import { voiceJump } from "./voice-jump.ts";

/** @hime5 fumx-rules.preset.harmony-plugin */
export const harmonyPlugin: Plugin = definePlugin({
  rules: {
    "semitone-clash": semitoneClash,
    "low-interval-limit": lowIntervalLimit,
    "crowded-low-mids": crowdedLowMids,
    "chord-above-melody": chordAboveMelody,
    "voice-jump": voiceJump,
  },
});

export const harmony = (): FumxSettings => ({
  plugins: { harmony: harmonyPlugin },
  rules: {
    "harmony/semitone-clash": "error",
    "harmony/low-interval-limit": "error",
    "harmony/crowded-low-mids": "error",
    "harmony/chord-above-melody": "error",
    "harmony/voice-jump": "error",
  },
});

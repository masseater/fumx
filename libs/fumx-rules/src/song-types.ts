import type { defineRule } from "@r_masseater/fumx";
import type {
  analyze,
  chordsOf,
  mixerParameters,
  songSchema,
  soundingsOf,
} from "@r_masseater/fumx/song";
import type { Option } from "effect";

export type Song = ReturnType<typeof songSchema>["Type"];

export type Bar = Song["bars"][number];

/** @hime5 fumx-rules.song-types.role */
export type Role = Option.Option.Value<Song["tracks"][number]["role"]>;

export type MixerParameter = ReturnType<typeof mixerParameters>[number];

export type Sounding = ReturnType<typeof soundingsOf>[number];

export type ChordSpan = ReturnType<typeof chordsOf>[number];

export type KeySpan = ReturnType<typeof analyze>["keys"][number];

export type BarRange = ReturnType<typeof analyze>["repeats"][number];

export type Rule = ReturnType<typeof defineRule>;

export type RuleContext = Omit<Parameters<Rule["check"]>[0], "options">;

export type Report = Parameters<RuleContext["report"]>[0];

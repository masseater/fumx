import type { definePlugin, defineRule, lintText } from "@r_masseater/fumx";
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

export type Rule = Parameters<typeof defineRule>[0];

export type RuleContext = Parameters<Rule["check"]>[0];

export type RuleOptions = RuleContext["options"];

export type Report = Parameters<RuleContext["report"]>[0];

export type Plugin = ReturnType<typeof definePlugin>;

export type FumxSettings = Parameters<typeof lintText>[0]["settings"];

export type RuleEntry = NonNullable<FumxSettings["rules"]>[string];

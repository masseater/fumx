import type { FumxSettings } from "@r_masseater/fumx";

import { harmony } from "#/check-harmony/index.ts";
import { pop } from "#/check-pop/index.ts";
import type { PopOptions } from "#/check-pop/index.ts";

export { classical, classicalPlugin } from "#/check-classical/index.ts";
export { DEFAULT_RANGES, pop, popPlugin } from "#/check-pop/index.ts";
export type { PopOptions, Range, Ranges } from "#/check-pop/index.ts";
export { PROGRESSIONS, progressions, progressionsPlugin } from "#/check-progressions/index.ts";
export type { Progression } from "#/check-progressions/index.ts";
export { bach, bachPlugin, stylePluginOf } from "#/check-style/index.ts";
export { styleRules, styleRulesPluginOf } from "#/check-habits/index.ts";
export type { StyleRulesPreset } from "#/check-habits/index.ts";
export { HABIT_KINDS, StyleRulesSchema, SubjectSchema, subjectKeyOf } from "#/style-rules.ts";
export type { HabitKind, HabitRule, StyleRules, Subject } from "#/style-rules.ts";
export { mixKeyOf } from "#/mix-habit.ts";
export type { MixHabit } from "#/mix-habit.ts";
export type { StyleTable, Transitions } from "#/style-table.ts";
export { harmony, harmonyPlugin } from "#/check-harmony/index.ts";

export const recommended = (options: PopOptions = {}): FumxSettings => ({
  extends: [pop(options), harmony()],
});
export {
  BACH_TABLE,
  DEFAULT_LIMITS,
  UnreadableSong,
  habitsOf,
  mixHabitsOf,
  styleSongFromText,
} from "./find-habits/index.ts";
export type {
  Habit,
  HabitInput,
  HabitLimits,
  MixHabitFound,
  MixHabitInput,
  Place,
  SongText,
  StyleSong,
} from "./find-habits/index.ts";
export { StyleTableSchema } from "./style-table.ts";

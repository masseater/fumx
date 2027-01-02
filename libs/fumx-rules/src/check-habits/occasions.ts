import { Array as Arr, Option, String as Str, pipe } from "effect";

import { progressionOf } from "#/degrees.ts";
import type { Step } from "#/degrees.ts";
import { mixFactsOf, placeIn, trackKeyOf } from "#/mix-facts.ts";
import type { MixFact, MixPlace } from "#/mix-facts.ts";
import { mixKeyOf } from "#/mix-habit.ts";
import type { MixHabit } from "#/mix-habit.ts";
import type { RuleContext } from "#/song-types.ts";
import type { Subject } from "#/style-rules.ts";
import { tokensBefore } from "#/style-table.ts";

/** @hime5 fumx-rules.occasions.no-bars */
const NO_BARS = 0;

/** @hime5 fumx-rules.occasions.opening-bar */
const OPENING_BAR = 1;

/** @hime5 fumx-rules.occasions.opening-chords */
const OPENING_CHORDS = 1;

/** @hime5 fumx-rules.occasions.occasion */
export interface Occasion {
  readonly id: string;
  readonly line: number;
  readonly column: number;
  readonly holds: boolean;
}

type Chord = Extract<Subject, { readonly type: "chord" }>;

const followsIn = (steps: readonly Step[], context: string): ((index: number) => boolean) => {
  const { length } = Str.split(" ")(context);
  return (index) => index >= length && tokensBefore(steps, index)(length) === context;
};

const chordOccasions =
  (context: RuleContext) =>
  (chord: Chord): readonly Occasion[] => {
    const steps = progressionOf(context.soundings)(context.song);
    return pipe(
      Arr.makeBy(steps.length, (index) => index),
      Arr.drop(OPENING_CHORDS),
      Arr.filter(followsIn(steps, chord.context)),
      Arr.map((index) => {
        const step = Arr.getUnsafe(steps, index);
        return {
          id: String(index),
          line: step.line,
          column: step.column,
          holds: step.token === chord.next,
        };
      }),
    );
  };

const sectionStartsOf = (context: RuleContext): readonly number[] =>
  pipe(
    context.song.bars,
    Arr.drop(OPENING_CHORDS),
    Arr.filter((bar) => Option.isSome(bar.section) || Option.isSome(bar.mark)),
    Arr.map((bar) => bar.index),
  );

const occasionAt = (place: MixPlace, holds: boolean): Occasion => ({
  id: String(place.bar),
  line: place.line,
  column: place.column,
  holds,
});

const barsWith = (facts: readonly MixFact[], habit: MixHabit): ReadonlySet<number> => {
  const key = mixKeyOf(habit);
  return new Set(
    pipe(
      facts,
      Arr.filter((fact) => mixKeyOf(fact.habit) === key),
      Arr.map((fact) => fact.place.bar),
    ),
  );
};

const mixOccasions =
  (context: RuleContext) =>
  (habit: MixHabit): readonly Occasion[] => {
    const bars = barsWith(mixFactsOf(context.soundings)(context.song), habit);
    const place = placeIn(context.soundings);
    const tracks = pipe(
      context.song.tracks,
      Arr.filter((track) => trackKeyOf(track.name) === habit.track),
    );
    if (habit.type !== "move") {
      return pipe(
        tracks,
        Arr.map((track) =>
          occasionAt(place({ track: track.name, bar: OPENING_BAR }), bars.size > NO_BARS),
        ),
      );
    }
    return pipe(
      tracks,
      Arr.flatMap((track) =>
        pipe(
          sectionStartsOf(context),
          Arr.map((bar) => occasionAt(place({ track: track.name, bar }), bars.has(bar))),
        ),
      ),
    );
  };

export const occasionsOf =
  (context: RuleContext) =>
  (subject: Subject): readonly Occasion[] => {
    if (subject.type === "chord") {
      return chordOccasions(context)(subject);
    }
    return mixOccasions(context)(subject);
  };

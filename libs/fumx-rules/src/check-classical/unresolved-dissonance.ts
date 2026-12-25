import { defineRule } from "@r_masseater/fumx";
import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { pitchClassOf } from "#/pitch.ts";
import type { Rule, Song, Sounding } from "#/song-types.ts";
import { MELODIC, hasRole, neighborsOf, reporterOf, topLineOf, tracksOf } from "#/voices.ts";
import type { Reporter } from "#/voices.ts";

import { outerVoicesOf } from "./outer-voices.ts";

/** @hime5 fumx-rules.unresolved-dissonance.dissonant-steps */
const DISSONANT_STEPS = {
  minorSecond: 1,
  majorSecond: 2,
  fourth: 5,
  tritone: 6,
  minorSeventh: 10,
  majorSeventh: 11,
};

/** @hime5 fumx-rules.unresolved-dissonance.dissonant */
const DISSONANT = Rec.values(DISSONANT_STEPS);

/** @hime5 fumx-rules.unresolved-dissonance.step-down */
const STEP_DOWN = Rec.values({ halfStep: -1, wholeStep: -2 });

/** @hime5 fumx-rules.unresolved-dissonance.halves */
const HALVES = 2;

/** @hime5 fumx-rules.unresolved-dissonance.on-beat */
const ON_BEAT = 0;

const strongLength = (length: number, numerator: number): number => {
  if (numerator % HALVES === ON_BEAT) {
    return length / HALVES;
  }
  return length;
};

const strongBeatIn = (song: Song): ((sounding: Sounding) => boolean) => {
  const bars = new Map(
    pipe(
      song.bars,
      Arr.map((bar) => [bar.index, bar]),
    ),
  );
  return (sounding) =>
    pipe(
      Option.fromUndefinedOr(bars.get(sounding.bar)),
      Option.exists(
        (bar) =>
          (sounding.start - bar.start) % strongLength(bar.length, bar.meter.numerator) === ON_BEAT,
      ),
    );
};

/** @hime5 fumx-rules.unresolved-dissonance.bass-at */
type BassAt = (tick: number) => Option.Option<Sounding>;

const bassOf = (soundings: readonly Sounding[]): BassAt => {
  const basses = new Map(
    pipe(
      outerVoicesOf(soundings),
      Arr.map((pair) => [pair.tick, pair.bass]),
    ),
  );
  return (tick) => Option.fromUndefinedOr(basses.get(tick));
};

const checkNote =
  (report: Reporter, strong: (sounding: Sounding) => boolean, bassAt: BassAt) =>
  ([note, next]: readonly [Sounding, Option.Option<Sounding>]): void => {
    const dissonant = Option.exists(bassAt(note.start), (bass) =>
      Arr.contains(DISSONANT, pitchClassOf(note.midi - bass.midi)),
    );
    const resolved = Option.exists(next, (found) =>
      Arr.contains(STEP_DOWN, found.midi - note.midi),
    );
    if (strong(note) && dissonant && !resolved) {
      report(`${String(note.line)}:${String(note.start)}`, {
        line: note.line,
        column: note.column,
        message: `${note.spelling} in ${note.track} is dissonant against the bass and does not step down`,
        detail: "Move the next note down a step",
      });
    }
  };

const withNext = (
  line: readonly Sounding[],
): readonly (readonly [Sounding, Option.Option<Sounding>])[] => [
  ...pipe(
    neighborsOf(line),
    Arr.map(([note, next]): readonly [Sounding, Option.Option<Sounding>] => [
      note,
      Option.some(next),
    ]),
  ),
  ...pipe(
    Arr.last(line),
    Option.map((note): readonly [Sounding, Option.Option<Sounding>] => [note, Option.none()]),
    Option.toArray,
  ),
];

/** @hime5 fumx-rules.unresolved-dissonance.rule */
export const unresolvedDissonance: Rule = defineRule({
  meta: { description: "A dissonant melody note on a strong beat steps down to resolve" },
  check: (context) => {
    const check = checkNote(
      reporterOf(context),
      strongBeatIn(context.song),
      bassOf(context.soundings),
    );
    const melodic = pipe(context.soundings, Arr.filter(hasRole(MELODIC)));
    for (const track of tracksOf(melodic)) {
      for (const entry of withNext(topLineOf(track))) {
        check(entry);
      }
    }
  },
});

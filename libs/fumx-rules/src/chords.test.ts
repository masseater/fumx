import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Record as Rec, String as Str, pipe } from "effect";
import { subarray } from "fast-check";

import { COMMON_CHORDS } from "./chords.test.fixture.ts";
import { isCommonChord } from "./chords.ts";

/** @hime5 fumx-rules.chords-test.runs */
const RUNS = 1000;

/** @hime5 fumx-rules.chords-test.one */
const ONE = 1;

/** @hime5 fumx-rules.chords-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [ONE];

/** @hime5 fumx-rules.chords-test.pitch-classes */
const PITCH_CLASSES = Str.split("C C# D Eb E F F# G Ab A Bb B", " ");

/** @hime5 fumx-rules.chords-test.marks */
const MARKS = { held: "x", silent: "." };

/** @hime5 fumx-rules.chords-test.most-notes */
const MOST_NOTES = 6;

const markOf =
  (notes: readonly string[]) =>
  (name: string): string => {
    if (Arr.contains(notes, name)) {
      return MARKS.held;
    }
    return MARKS.silent;
  };

const shapeFrom =
  (notes: readonly string[]) =>
  (root: string): string => {
    const [below, upward] = Arr.span(PITCH_CLASSES, (name) => name !== root);
    return pipe([...upward, ...below], Arr.map(markOf(notes)), Arr.join(""));
  };

oracleProperty({
  id: "fumx-rules.chords.common",
  owns: ["src/chords.ts#isCommonChord"],
  law: {
    statement:
      "Pitch classes voice a common chord exactly when, counted up from one of them, they are the notes of a listed chord, or when they are a single note",
    authority: "libs/fumx-rules/src/chords.ts#COMMON",
    limits: "one spelling of each pitch class",
  },
  histories: {
    arbitrary: subarray(PITCH_CLASSES, { minLength: ONE, maxLength: MOST_NOTES }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (notes) =>
    notes.length === ONE ||
    pipe(
      notes,
      Arr.map(shapeFrom(notes)),
      Arr.some((shape) => Arr.contains(Rec.values(COMMON_CHORDS), shape)),
    ),
  driver: (notes, observe) => {
    observe("common", isCommonChord(notes));
  },
  check: (_notes, observations, expected) =>
    differs("common", "the chord is a listed one", observations, [
      { checkpoint: "common", value: expected },
    ]) ?? pass,
});

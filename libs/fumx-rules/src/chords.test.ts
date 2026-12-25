import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";
import { subarray } from "fast-check";

import { COMMON_CHORDS } from "./chords.test.fixture.ts";
import { isCommonChord } from "./chords.ts";

/** @hime5 fumx-rules.chords-test.runs */
const RUNS = 1000;

/** @hime5 fumx-rules.chords-test.one */
const ONE = 1;

/** @hime5 fumx-rules.chords-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [ONE];

/** @hime5 fumx-rules.chords-test.none */
const NONE = 0;

/** @hime5 fumx-rules.chords-test.octave */
const OCTAVE = 12;

/** @hime5 fumx-rules.chords-test.steps */
const STEPS = "C D EF G A B";

/** @hime5 fumx-rules.chords-test.signs */
const SIGNS: readonly string[] = ["", "#", "b"];

/** @hime5 fumx-rules.chords-test.spellings */
const SPELLINGS = pipe(
  Str.split(STEPS, ""),
  Arr.filter((letter) => letter !== " "),
  Arr.cartesianWith(SIGNS, (letter, sign) => `${letter}${sign}`),
);

/** @hime5 fumx-rules.chords-test.marks */
const MARKS = { held: "x", silent: "." };

/** @hime5 fumx-rules.chords-test.most-notes */
const MOST_NOTES = 6;

const classOf = (name: string): number => {
  const step = Str.indexOf(Str.slice(NONE, ONE)(name))(STEPS);
  const shift = Number(Str.includes("#")(name)) - Number(Str.includes("b")(name));
  return (Option.getOrElse(step, () => NONE) + shift + OCTAVE) % OCTAVE;
};

const shapeFrom =
  (classes: readonly number[]) =>
  (root: number): string =>
    pipe(
      Arr.makeBy(OCTAVE, (step) => {
        if (Arr.contains(classes, (root + step) % OCTAVE)) {
          return MARKS.held;
        }
        return MARKS.silent;
      }),
      Arr.join(""),
    );

oracleProperty({
  id: "fumx-rules.chords.common",
  owns: ["src/chords.ts#isCommonChord"],
  law: {
    statement:
      "Pitch classes voice a common chord exactly when, counted up from one of them, they are the notes of a listed chord, or when they are a single note",
    authority: "libs/fumx-rules/src/chords.ts#COMMON",
    limits: "spellings with at most one sharp or flat",
  },
  histories: {
    arbitrary: subarray(SPELLINGS, { minLength: ONE, maxLength: MOST_NOTES }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["a common chord", "a note in two spellings"],
    fixed: [{ name: "one note in two spellings", history: ["E", "Fb"] }],
  },
  model: (notes) => {
    const classes = pipe(notes, Arr.map(classOf), Arr.dedupe);
    return (
      classes.length === ONE ||
      pipe(
        classes,
        Arr.map(shapeFrom(classes)),
        Arr.some((shape) => Arr.contains(Rec.values(COMMON_CHORDS), shape)),
      )
    );
  },
  reached: (notes, _trace, isCommon) =>
    pipe(
      {
        "a common chord": isCommon,
        "a note in two spellings": pipe(notes, Arr.map(classOf), Arr.dedupe).length < notes.length,
      },
      Rec.filter(Boolean),
      Rec.keys,
    ),
  driver: (notes, observe) => {
    observe("common", isCommonChord(notes));
  },
  check: (_notes, observations, expected) =>
    differs("common", "the chord is a listed one", observations, [
      { checkpoint: "common", value: expected },
    ]) ?? pass,
});

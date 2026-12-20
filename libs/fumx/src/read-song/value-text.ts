import { Array as Arr, Match, pipe } from "effect";
import { Note } from "tonal";

import { fractionOf } from "#/ticks.ts";

import type { From } from "./problem.ts";
import type { Value } from "./values.ts";

/** @hime5 fumx.value-text.no-cents */
const NONE = 0;

export const pitchText: From<Extract<Value, { readonly kind: "pitch" }>, string> = (pitch) => {
  const name = Note.fromMidi(pitch.midi);
  if (pitch.cents === NONE) {
    return name;
  }
  if (pitch.cents > NONE) {
    return `${name}+${String(pitch.cents)}c`;
  }
  return `${name}${String(pitch.cents)}c`;
};

export const describe: From<Value, string> = (value) =>
  Match.value(value).pipe(
    Match.discriminatorsExhaustive("kind")({
      pitch: (pitch) => pitchText(pitch),
      duration: (duration) => fractionOf(duration.ticks),
      list: (list) =>
        `[${pipe(
          list.items,
          Arr.map((item) => describe(item)),
          Arr.join(", "),
        )}]`,
      none: () => "なし",
      number: (number) => String(number.value),
      decibels: (amount) => `${String(amount.value)}dB`,
      percent: (amount) => `${String(amount.value)}%`,
      hertz: (amount) => `${String(amount.value)}Hz`,
      time: (amount) => `${String(amount.value)}ms`,
      semitones: (amount) => `${String(amount.value)}st`,
      string: (text) => `"${text.value}"`,
      bool: (truth) => String(truth.value),
    }),
  );

export const sameValue: From<Value, From<Value, boolean>> = (left) => (right) =>
  describe(left) === describe(right);

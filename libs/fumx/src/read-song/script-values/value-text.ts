import { Array as Arr, Match, pipe } from "effect";
import { Note } from "tonal";

import type { From } from "#/read-song/problem.ts";
import { fractionOf } from "#/ticks.ts";

import type { ScriptValue } from "./values.ts";

/** @hime5 fumx.value-text.no-cents */
const NO_CENTS = 0;

export const pitchText: From<Extract<ScriptValue, { readonly kind: "pitch" }>, string> = (
  pitch,
) => {
  const name = Note.fromMidi(pitch.midi);
  if (pitch.cents === NO_CENTS) {
    return name;
  }
  if (pitch.cents > NO_CENTS) {
    return `${name}+${String(pitch.cents)}c`;
  }
  return `${name}${String(pitch.cents)}c`;
};

export const describe: From<ScriptValue, string> = (value) =>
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

export const sameValue: From<ScriptValue, From<ScriptValue, boolean>> = (left) => (right) =>
  describe(left) === describe(right);

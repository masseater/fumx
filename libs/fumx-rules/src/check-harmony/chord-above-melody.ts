import { defineRule } from "@r_masseater/fumx";
import { roles } from "@r_masseater/fumx/song";
import { Array as Arr, Option, Schema, pipe } from "effect";

import { numberOr } from "#/rule-options.ts";
import type { Rule, Sounding } from "#/song-types.ts";
import { hasRole, overlappingPairs, reporterOf } from "#/voices.ts";
import type { SoundingPair, Reporter } from "#/voices.ts";

/** @hime5 fumx-rules.chord-above-melody.unison */
const UNISON = 0;

/** @hime5 fumx-rules.chord-above-melody.options */
const Options = Schema.Struct({ within: numberOr(UNISON) });

const isMelody = hasRole([roles().melody]);

const isHarmony = hasRole([roles().harmony]);

const placementOf = (distance: number, room: number): Option.Option<string> => {
  if (distance < UNISON) {
    return Option.some("above");
  }
  if (distance > UNISON && distance <= room) {
    return Option.some("just below");
  }
  return Option.none();
};

const checkPair =
  (report: Reporter, room: number) =>
  (pair: SoundingPair): void => {
    const parts = Option.all({
      melody: pipe(pair, Arr.findFirst(isMelody)),
      chord: pipe(pair, Arr.findFirst(isHarmony)),
    });
    for (const { melody, chord } of Option.toArray(parts)) {
      for (const where of Option.toArray(placementOf(melody.midi - chord.midi, room))) {
        report(`${String(chord.line)}:${String(chord.column)}:${String(chord.bar)}`, {
          line: chord.line,
          column: chord.column,
          message: `${chord.spelling} in ${chord.track} sits ${where} the melody note ${melody.spelling}`,
          detail: "Keep the chord below the melody with some room between them",
        });
      }
    }
  };

const isPart = (sounding: Sounding): boolean => isMelody(sounding) || isHarmony(sounding);

/** @hime5 fumx-rules.chord-above-melody.rule */
export const chordAboveMelody: Rule = defineRule({
  meta: { description: "Chord parts stay below the lead melody" },
  options: Options,
  check: (context) => {
    const check = checkPair(reporterOf(context), context.options.within);
    for (const pair of overlappingPairs(pipe(context.soundings, Arr.filter(isPart)))) {
      check(pair);
    }
  },
});

import { defineRule } from "@r_masseater/fumx";
import { ticksPerWhole } from "@r_masseater/fumx/song";
import { Array as Arr, pipe } from "effect";

import { numberOption } from "#/number-option.ts";
import type { Rule, Sounding } from "#/song-types.ts";
import { MELODIC, hasRole, neighborsOf, reporterOf, topLineOf, tracksOf } from "#/voices.ts";
import type { Reporter } from "#/voices.ts";

/** @hime5 fumx-rules.melody-leap.octave */
const OCTAVE = 12;

const maxLeap = numberOption({ key: "max", fallback: OCTAVE });

const checkStep =
  (report: Reporter, max: number) =>
  ([previous, next]: readonly [Sounding, Sounding]): void => {
    const leap = Math.abs(next.midi - previous.midi);
    if (leap > max && next.start - previous.end < ticksPerWhole()) {
      report(`${String(next.line)}:${String(next.start)}`, {
        line: next.line,
        column: next.column,
        message: `${next.track} leaps ${String(leap)} semitones from ${previous.spelling} to ${next.spelling}`,
        detail: "Make the jump smaller, or step back the other way right after it",
      });
    }
  };

/** @hime5 fumx-rules.check-pop.melody-leap */
export const melodyLeap: Rule = defineRule({
  meta: { description: "A melody does not jump further than an octave from one note to the next" },
  check: (context) => {
    const check = checkStep(reporterOf(context), maxLeap(context.options));
    const melodic = pipe(context.soundings, Arr.filter(hasRole(MELODIC)));
    for (const track of tracksOf(melodic)) {
      for (const step of neighborsOf(topLineOf(track))) {
        check(step);
      }
    }
  },
});

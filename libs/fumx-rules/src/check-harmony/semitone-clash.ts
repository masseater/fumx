import { defineRule } from "@r_masseater/fumx";
import { roles } from "@r_masseater/fumx/song";
import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { pitchClassOf } from "#/pitch.ts";
import type { Rule, Sounding } from "#/song-types.ts";
import { hasRole, isPitched, pitchedPairsOf, reporterOf, soundingAt } from "#/voices.ts";
import type { SoundingPair, Reporter } from "#/voices.ts";

/** @hime5 fumx-rules.semitone-clash.minor-second */
const MINOR_SECOND = 1;

/** @hime5 fumx-rules.semitone-clash.minor-ninth */
const MINOR_NINTH = 13;

/** @hime5 fumx-rules.semitone-clash.cluster-floor */
const CLUSTER_FLOOR = 59;

/** @hime5 fumx-rules.semitone-clash.major-third */
const MAJOR_THIRD = 4;

/** @hime5 fumx-rules.semitone-clash.minor-seventh */
const MINOR_SEVENTH = 10;

const isBass = hasRole([roles().bass]);

/** @hime5 fumx-rules.semitone-clash.excused */
type Excused = (bottom: Sounding, top: Sounding) => boolean;

const dominantOver = (soundings: readonly Sounding[]): Excused => {
  const heardAt = soundingAt(soundings);
  return (bottom, top) => {
    if (!isBass(bottom) || top.midi - bottom.midi !== MINOR_NINTH) {
      return false;
    }
    const classes = pipe(
      heardAt(top.start),
      Arr.map((other) => pitchClassOf(other.midi - bottom.midi)),
    );
    return Arr.contains(classes, MAJOR_THIRD) && Arr.contains(classes, MINOR_SEVENTH);
  };
};

/** @hime5 fumx-rules.semitone-clash.names-by-gap */
const GAP_NAMES: Readonly<Record<string, string>> = {
  [MINOR_SECOND]: "minor 2nd",
  [MINOR_NINTH]: "minor 9th",
};

const fromLow = ([one, other]: SoundingPair): SoundingPair => {
  if (one.midi > other.midi) {
    return [other, one];
  }
  return [one, other];
};

const isCluster = (low: Sounding, high: Sounding): boolean =>
  low.track === high.track && high.midi - low.midi === MINOR_SECOND && low.midi >= CLUSTER_FLOOR;

const checkPair =
  (report: Reporter, excused: Excused) =>
  (pair: SoundingPair): void => {
    const [bottom, top] = fromLow(pair);
    const [, later] = pair;
    for (const name of Option.toArray(Rec.get(GAP_NAMES, String(top.midi - bottom.midi)))) {
      if (!isCluster(bottom, top) && !excused(bottom, top)) {
        report(`${String(later.line)}:${String(bottom.midi)}:${String(top.midi)}`, {
          line: later.line,
          column: later.column,
          message: `${top.spelling} (${top.track}) and ${bottom.spelling} (${bottom.track}) clash a ${name} apart`,
          detail: "Move one of the two notes to a chord note",
        });
      }
    }
  };

/** @hime5 fumx-rules.semitone-clash.rule */
export const semitoneClash: Rule = defineRule({
  meta: {
    description:
      "Parts do not sound a minor 2nd or minor 9th apart, except the flat 9th of a dominant over its bass",
  },
  check: (context) => {
    const pitched = pipe(context.soundings, Arr.filter(isPitched));
    const check = checkPair(reporterOf(context), dominantOver(pitched));
    for (const pair of pitchedPairsOf(context.soundings)) {
      check(pair);
    }
  },
});

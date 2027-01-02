import { defineRule } from "@r_masseater/fumx";
import { modes, roles, ticksPerWhole } from "@r_masseater/fumx/song";
import { Array as Arr, Number as Num, Option, Record as Rec, flow, pipe } from "effect";

import { keyAt, keysOf } from "#/keys.ts";
import { pitchClassOf } from "#/pitch.ts";
import type { KeySpan, Rule, Sounding } from "#/song-types.ts";
import { hasRole, isPitched, reporterOf, sortByStart, soundingAt } from "#/voices.ts";
import type { Reporter } from "#/voices.ts";

import { isCommonChord } from "./chords.ts";

/** @hime5 fumx-rules.out-of-key.eighths-per-whole */
const EIGHTHS_PER_WHOLE = 8;

/** @hime5 fumx-rules.out-of-key.ornament-length */
const ORNAMENT = ticksPerWhole() / EIGHTHS_PER_WHOLE;

/** @hime5 fumx-rules.out-of-key.half-step */
const HALF_STEP = 1;

/** @hime5 fumx-rules.out-of-key.whole-step */
const WHOLE_STEP = 2;

/** @hime5 fumx-rules.out-of-key.major-steps */
const MAJOR_STEPS = { tonic: 0, second: 2, third: 4, fourth: 5, fifth: 7, sixth: 9, seventh: 11 };

/** @hime5 fumx-rules.out-of-key.minor-steps */
const MINOR_STEPS = {
  tonic: 0,
  second: 2,
  flatThird: 3,
  fourth: 5,
  fifth: 7,
  flatSixth: 8,
  raisedSixth: 9,
  flatSeventh: 10,
  leadingTone: 11,
};

/** @hime5 fumx-rules.out-of-key.major-pitch-classes */
const MAJOR = Rec.values(MAJOR_STEPS);

/** @hime5 fumx-rules.out-of-key.minor-pitch-classes */
const MINOR = Rec.values(MINOR_STEPS);

const stepsOf = (key: KeySpan): readonly number[] => {
  if (key.mode === modes().major) {
    return MAJOR;
  }
  return MINOR;
};

const inScale =
  (key: KeySpan) =>
  (midi: number): boolean =>
    Arr.contains(stepsOf(key), pitchClassOf(midi - key.pitchClass));

/** @hime5 fumx-rules.out-of-key.fits */
type Fits = (sounding: Sounding) => boolean;

/** @hime5 fumx-rules.out-of-key.key-of */
type KeyOf = (bar: number) => Option.Option<KeySpan>;

const isHarmonic = hasRole([roles().bass, roles().harmony]);

const inChordOf = (soundings: readonly Sounding[]): Fits => {
  const harmony = pipe(soundings, Arr.filter(isHarmonic));
  const harmonyAt = soundingAt(harmony);
  return (sounding) => {
    const under = harmonyAt(sounding.start);
    const shared = pipe(
      under,
      Arr.some(
        (other) =>
          other.track !== sounding.track &&
          pitchClassOf(other.midi) === pitchClassOf(sounding.midi),
      ),
    );
    const voicesChord =
      isHarmonic(sounding) &&
      isCommonChord(
        pipe(
          under,
          Arr.map((other) => other.pitchClass),
        ),
      );
    return shared || voicesChord;
  };
};

const isStep = (from: Sounding, to: Sounding): boolean => {
  const distance = Math.abs(to.midi - from.midi);
  return Num.between(distance, { minimum: HALF_STEP, maximum: WHOLE_STEP });
};

/** @hime5 fumx-rules.check-pop.out-of-key.neighbours-of */
type NeighboursOf = (sounding: Sounding) => Option.Option<readonly [Sounding, Sounding]>;

const neighboursIn = (track: readonly Sounding[]): NeighboursOf => {
  const endingAt = new Map(
    pipe(
      track,
      Arr.map((other) => [other.end, other]),
    ),
  );
  const startingAt = new Map(
    pipe(
      Arr.reverse(track),
      Arr.map((other) => [other.start, other]),
    ),
  );
  return (sounding) =>
    Option.all([
      Option.fromUndefinedOr(endingAt.get(sounding.start)),
      Option.fromUndefinedOr(startingAt.get(sounding.end)),
    ]);
};

const neighboursOf = (soundings: readonly Sounding[]): NeighboursOf => {
  const byTrack = pipe(
    Arr.groupBy(soundings, (sounding) => sounding.track),
    Rec.map(flow(sortByStart, neighboursIn)),
  );
  return (sounding) =>
    pipe(
      Rec.get(byTrack, sounding.track),
      Option.flatMap((neighbours) => neighbours(sounding)),
    );
};

const isOrnament =
  (fits: Fits, neighbours: NeighboursOf) =>
  (sounding: Sounding): boolean =>
    sounding.end - sounding.start <= ORNAMENT &&
    pipe(
      neighbours(sounding),
      Option.exists(
        ([before, after]) =>
          isStep(before, sounding) && isStep(sounding, after) && fits(before) && fits(after),
      ),
    );

const fitsOf =
  (keyOf: KeyOf, inChord: Fits): Fits =>
  (sounding) =>
    pipe(
      keyOf(sounding.bar),
      Option.match({ onNone: () => true, onSome: (key) => inScale(key)(sounding.midi) }),
    ) || inChord(sounding);

/** @hime5 fumx-rules.out-of-key.note-check */
interface NoteCheck {
  readonly report: Reporter;
  readonly keyOf: KeyOf;
  readonly fits: Fits;
  readonly ornamental: Fits;
}

const checkNote =
  ({ report, keyOf, fits, ornamental }: NoteCheck) =>
  (sounding: Sounding): void => {
    for (const key of Option.toArray(keyOf(sounding.bar))) {
      if (!fits(sounding) && !ornamental(sounding)) {
        report(`${String(sounding.line)}:${String(sounding.column)}`, {
          line: sounding.line,
          column: sounding.column,
          message: `${sounding.spelling} in ${sounding.track} is outside ${key.tonic} ${key.mode} and the chord under it`,
          detail:
            "Move it a semitone, or turn the rule off for this song in overrides if the borrowed note is intended",
        });
      }
    }
  };

/** @hime5 fumx-rules.check-pop.out-of-key */
export const outOfKey: Rule = defineRule({
  meta: { description: "Notes stay in the key the notes around them imply" },
  check: (context) => {
    const keyOf = keyAt(keysOf(context.song));
    const pitched = pipe(context.soundings, Arr.filter(isPitched));
    const fits = fitsOf(keyOf, inChordOf(context.soundings));
    const ornamental = isOrnament(fits, neighboursOf(pitched));
    const check = checkNote({ report: reporterOf(context), keyOf, fits, ornamental });
    for (const sounding of pitched) {
      check(sounding);
    }
  },
});

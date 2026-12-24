import { defineRule } from "@r_masseater/fumx";
import { Array as Arr, Number as Num, Option, Predicate, Record as Rec, pipe } from "effect";

import { midiOf } from "#/pitch.ts";
import { InvalidOptions, refuseUnknown } from "#/rule-options.ts";
import type { Rule, RuleOptions, Sounding } from "#/song-types.ts";
import { reporterOf } from "#/voices.ts";
import type { Reporter } from "#/voices.ts";

/** @hime5 fumx-rules.part-range.range */
export type Range = readonly [string, string];

/** @hime5 fumx-rules.part-range.ranges */
export type Ranges = Readonly<Record<string, Range>>;

/** @hime5 fumx-rules.part-range.default-ranges */
export const DEFAULT_RANGES: Ranges = {
  melody: ["C3", "C6"],
  countermelody: ["C3", "C6"],
  bass: ["E1", "C4"],
};

/** @hime5 fumx-rules.part-range.bounds */
interface Bounds {
  readonly low: number;
  readonly high: number;
  readonly name: string;
}

/** @hime5 fumx-rules.part-range.ranges-key */
const RANGES = "ranges";

/** @hime5 fumx-rules.part-range.range-length */
const RANGE_LENGTH = 2;

const isRange = (value: unknown): value is Range =>
  Arr.isArray(value) && value.length === RANGE_LENGTH && pipe(value, Arr.every(Predicate.isString));

const boundsOf = ([low, high]: Range): Option.Option<Bounds> =>
  Option.all({ low: midiOf(low), high: midiOf(high), name: Option.some(`${low}-${high}`) });

const boundsAt = (value: unknown, key: string): Bounds =>
  pipe(
    Option.liftPredicate(value, isRange),
    Option.flatMap(boundsOf),
    Option.filter(({ low, high }) => low <= high),
    Option.getOrThrowWith(() =>
      InvalidOptions.make({
        message: `the range of ${key} must be two pitches from low to high, such as ["A3", "E5"]`,
      }),
    ),
  );

const rangesOf = (options: RuleOptions): Readonly<Record<string, Bounds>> => {
  refuseUnknown([RANGES])(options);
  const given = options[RANGES] ?? {};
  if (!Predicate.isObject(given)) {
    throw InvalidOptions.make({ message: `${RANGES} must map a track or a role to its range` });
  }
  return pipe({ ...DEFAULT_RANGES, ...given }, Rec.map(boundsAt));
};

const boundsFor =
  (ranges: Readonly<Record<string, Bounds>>) =>
  (sounding: Sounding): Option.Option<Bounds> =>
    pipe(
      ranges,
      Rec.get(sounding.track),
      Option.orElse(() =>
        pipe(
          sounding.role,
          Option.flatMap((role) => pipe(ranges, Rec.get(role))),
        ),
      ),
    );

const checkNote =
  (report: Reporter) =>
  (sounding: Sounding, bounds: Bounds): void => {
    if (!Num.between(sounding.midi, { minimum: bounds.low, maximum: bounds.high })) {
      report(`${String(sounding.line)}:${String(sounding.column)}`, {
        line: sounding.line,
        column: sounding.column,
        message: `${sounding.spelling} in ${sounding.track} is outside ${bounds.name}`,
        detail: "Move the phrase an octave, or set the range of this track",
      });
    }
  };

/** @hime5 fumx-rules.check-pop.part-range */
export const partRange: Rule = defineRule({
  meta: { description: "Each part stays inside the range its singer or instrument can play" },
  check: (context) => {
    const check = checkNote(reporterOf(context));
    const lookup = boundsFor(rangesOf(context.options));
    for (const sounding of context.soundings) {
      for (const bounds of Option.toArray(lookup(sounding))) {
        check(sounding, bounds);
      }
    }
  },
});

import { defineRule } from "@r_masseater/fumx";
import { Effect, Number as Num, Option, Record as Rec, Schema, pipe } from "effect";

import { midiOf } from "#/pitch.ts";
import type { Rule, Sounding } from "#/song-types.ts";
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

const boundsOf = ([low, high]: Range): Option.Option<Bounds> =>
  pipe(
    Option.all({ low: midiOf(low), high: midiOf(high), name: Option.some(`${low}-${high}`) }),
    Option.filter((bounds) => bounds.low <= bounds.high),
  );

/** @hime5 fumx-rules.part-range.range-schema */
const RangeSchema = Schema.Tuple([Schema.String, Schema.String]).check(
  Schema.makeFilter((range) => Option.isSome(boundsOf(range)), {
    expected: 'two pitches from low to high, such as ["A3", "E5"]',
  }),
);

/** @hime5 fumx-rules.part-range.ranges-schema */
const RangesSchema = Schema.Record(Schema.String, RangeSchema).pipe(
  Schema.withDecodingDefaultKey(Effect.succeed({})),
);

/** @hime5 fumx-rules.part-range.options */
const Options = Schema.Struct({ ranges: RangesSchema });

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
  options: Options,
  check: (context) => {
    const check = checkNote(reporterOf(context));
    const ranges = { ...DEFAULT_RANGES, ...context.options.ranges };
    const lookup = pipe(ranges, Rec.map(boundsOf), Rec.getSomes, boundsFor);
    for (const sounding of context.soundings) {
      for (const bounds of Option.toArray(lookup(sounding))) {
        check(sounding, bounds);
      }
    }
  },
});

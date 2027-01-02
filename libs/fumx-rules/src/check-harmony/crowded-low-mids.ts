import { defineRule } from "@r_masseater/fumx";
import { firstIndexIn, roles, ticksPerWhole } from "@r_masseater/fumx/song";
import { Array as Arr, Option, Order, Schema, pipe } from "effect";

import { numberOr } from "#/rule-options.ts";
import type { Bar, Rule, Sounding } from "#/song-types.ts";
import { hasRole, isPitched, reporterOf, soundingAt } from "#/voices.ts";
import type { Reporter } from "#/voices.ts";

/** @hime5 fumx-rules.crowded-low-mids.sixteenths-per-whole */
const SIXTEENTHS_PER_WHOLE = 16;

/** @hime5 fumx-rules.crowded-low-mids.sixteenth */
const SIXTEENTH = ticksPerWhole() / SIXTEENTHS_PER_WHOLE;

/** @hime5 fumx-rules.crowded-low-mids.bar-start */
const BAR_START = 0;

/** @hime5 fumx-rules.crowded-low-mids.low-mid-floor */
const LOW_MID_FLOOR = 45;

/** @hime5 fumx-rules.crowded-low-mids.bass-floor */
const BASS_FLOOR = 40;

/** @hime5 fumx-rules.crowded-low-mids.low-mid-ceiling */
const LOW_MID_CEILING = 59;

/** @hime5 fumx-rules.crowded-low-mids.default-max */
const DEFAULT_MAX = 3;

/** @hime5 fumx-rules.crowded-low-mids.options */
const Options = Schema.Struct({ max: numberOr(DEFAULT_MAX) });

const floorOf = (sounding: Sounding): number => {
  if (hasRole([roles().bass])(sounding)) {
    return BASS_FLOOR;
  }
  return LOW_MID_FLOOR;
};

const inLowMids = (sounding: Sounding): boolean =>
  isPitched(sounding) && sounding.midi <= LOW_MID_CEILING && sounding.midi >= floorOf(sounding);

/** @hime5 fumx-rules.crowded-low-mids.steps-of */
type StepsOf = (bar: Bar) => readonly number[];

const stepsIn = (low: readonly Sounding[]): StepsOf => {
  const found = pipe(
    low,
    Arr.map(({ start }) => start),
  );
  const starts = Arr.sort(new Set(found), Order.Number);
  const indexOf = firstIndexIn(starts);
  return ({ start, length }) =>
    pipe(
      starts.slice(
        indexOf((tick) => tick > start),
        indexOf((tick) => tick >= start + length),
      ),
      Arr.map((tick) => Math.ceil((tick - start) / SIXTEENTH)),
      Arr.prepend(BAR_START),
      Arr.map((step) => step * SIXTEENTH),
      Arr.filter((offset) => offset < length),
      Arr.map((offset) => start + offset),
    );
};

/** @hime5 fumx-rules.crowded-low-mids.crowd-at */
type CrowdAt = (tick: number) => readonly Sounding[];

const crowdIn = (low: readonly Sounding[]): CrowdAt => {
  const heardAt = soundingAt(low);
  return (tick) =>
    pipe(
      heardAt(tick),
      Arr.dedupeWith((left, right) => left.track === right.track && left.midi === right.midi),
    );
};

const spellingsOf = (notes: readonly Sounding[]): string =>
  pipe(
    notes,
    Arr.map((note) => note.spelling),
    Arr.join(", "),
  );

/** @hime5 fumx-rules.crowded-low-mids.bar-check */
interface BarCheck {
  readonly report: Reporter;
  readonly stepsOf: StepsOf;
  readonly crowdAt: CrowdAt;
  readonly max: number;
}

const checkBar =
  ({ report, stepsOf, crowdAt, max }: BarCheck) =>
  (bar: Bar): void => {
    const crowded = pipe(
      stepsOf(bar),
      Arr.map(crowdAt),
      Arr.findFirst((notes) => notes.length > max),
    );
    for (const notes of Option.toArray(crowded)) {
      for (const first of Option.toArray(Arr.head(notes))) {
        report(String(bar.index), {
          line: first.line,
          column: first.column,
          message: `${String(notes.length)} notes crowd the low mids in bar ${String(bar.index)}: ${spellingsOf(notes)}`,
          detail: "Thin the chord or move notes out of A2-B3",
        });
      }
    }
  };

/** @hime5 fumx-rules.crowded-low-mids.rule */
export const crowdedLowMids: Rule = defineRule({
  meta: { description: "Few notes pile up between A2 and B3 at once" },
  options: Options,
  check: (context) => {
    const low = pipe(context.soundings, Arr.filter(inLowMids));
    const check = checkBar({
      report: reporterOf(context),
      stepsOf: stepsIn(low),
      crowdAt: crowdIn(low),
      max: context.options.max,
    });
    for (const bar of context.song.bars) {
      check(bar);
    }
  },
});

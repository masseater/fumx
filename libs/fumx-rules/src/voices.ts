import { overlapOf, roles, ticksPerWhole } from "@r_masseater/fumx/song";
import { Array as Arr, Function as Func, Option, Order, Record as Rec, pipe } from "effect";

import type { Report, Role, RuleContext, Sounding } from "#/song-types.ts";

/** @hime5 fumx-rules.voices.sixteenths-per-whole */
const SIXTEENTHS_PER_WHOLE = 16;

/** @hime5 fumx-rules.voices.sixteenth */
const SIXTEENTH = ticksPerWhole() / SIXTEENTHS_PER_WHOLE;

/** @hime5 fumx-rules.voices.cells-per-whole */
const CELLS_PER_WHOLE = 4;

/** @hime5 fumx-rules.voices.cell */
const CELL = ticksPerWhole() / CELLS_PER_WHOLE;

/** @hime5 fumx-rules.voices.cell-step */
export const CELL_STEP = 1;

/** @hime5 fumx-rules.voices.value-step */
const VALUE_STEP = 1;

/** @hime5 fumx-rules.voices.melodic-roles */
export const MELODIC: readonly Role[] = [roles().melody, roles().countermelody];

export const hasRole =
  (wanted: readonly Role[]) =>
  (sounding: Sounding): boolean =>
    Option.exists(sounding.role, (role) => Arr.contains(wanted, role));

export const isPitched = (sounding: Sounding): boolean =>
  !Option.exists(sounding.role, (role) => role === roles().drums);

const byStart = Order.mapInput(Order.Number, (sounding: Sounding) => sounding.start);

const byPitch = Order.mapInput(Order.Number, (sounding: Sounding) => sounding.midi);

export const sortByStart = (soundings: readonly Sounding[]): readonly Sounding[] =>
  Arr.sort(soundings, byStart);

export const highest = (soundings: Arr.NonEmptyReadonlyArray<Sounding>): Sounding =>
  Arr.max(soundings, byPitch);

export const lowest = (soundings: Arr.NonEmptyReadonlyArray<Sounding>): Sounding =>
  Arr.min(soundings, byPitch);

/** @hime5 fumx-rules.voices.sounding-pair */
export type SoundingPair = readonly [Sounding, Sounding];

const stillSounding =
  (sounding: Sounding) =>
  (active: Sounding): boolean =>
    active.end > sounding.start;

export const overlappingPairs = (soundings: readonly Sounding[]): readonly SoundingPair[] => {
  const pairs: SoundingPair[] = [];
  let active: Sounding[] = [];
  for (const sounding of sortByStart(soundings)) {
    const sharedWith = overlapOf(sounding);
    active = pipe(active, Arr.filter(stillSounding(sounding)));
    for (const other of active) {
      if (sharedWith(other) >= SIXTEENTH) {
        pairs.push([other, sounding]);
      }
    }
    active.push(sounding);
  }
  return pairs;
};

export const pitchedPairsOf = Func.memoize((soundings: readonly Sounding[]) =>
  overlappingPairs(pipe(soundings, Arr.filter(isPitched))),
);

/** @hime5 fumx-rules.voices.reporter */
export type Reporter = (key: string, report: Report) => void;

export const reporterOf = (context: RuleContext): Reporter => {
  const seen = new Set<string>();
  return (key, report) => {
    if (!seen.has(key)) {
      seen.add(key);
      context.report(report);
    }
  };
};

const groupedBy = (
  soundings: readonly Sounding[],
  key: (sounding: Sounding) => string,
): readonly Arr.NonEmptyReadonlyArray<Sounding>[] => Rec.values(Arr.groupBy(soundings, key));

export const tracksOf = (soundings: readonly Sounding[]): readonly (readonly Sounding[])[] =>
  pipe(
    groupedBy(soundings, (sounding) => sounding.track),
    Arr.map(sortByStart),
  );

const cellOf = (tick: number): number => Math.floor(tick / CELL);

export const soundingAt = (
  soundings: readonly Sounding[],
): ((tick: number) => readonly Sounding[]) => {
  const cells = new Map<number, Sounding[]>();
  for (const sounding of soundings) {
    const last = cellOf(sounding.end);
    for (let cell = cellOf(sounding.start); cell <= last; cell += CELL_STEP) {
      cells.getOrInsertComputed(cell, () => []).push(sounding);
    }
  }
  return (tick) =>
    pipe(
      cells.get(cellOf(tick)) ?? [],
      Arr.filter((sounding) => sounding.start <= tick && tick < sounding.end),
    );
};

/** @hime5 fumx-rules.voices.onset */
export type Onset = Arr.NonEmptyReadonlyArray<Sounding>;

const byOnset = Order.mapInput(byStart, (group: Onset) => Arr.headNonEmpty(group));

export const onsetsOf = (soundings: readonly Sounding[]): readonly Onset[] =>
  Arr.sort(
    groupedBy(soundings, (sounding) => String(sounding.start)),
    byOnset,
  );

export const topLineOf = (soundings: readonly Sounding[]): readonly Sounding[] =>
  pipe(onsetsOf(soundings), Arr.map(highest));

export const neighborsOf = <Value>(
  values: readonly Value[],
): readonly (readonly [Value, Value])[] => Arr.zip(values, Arr.drop(values, VALUE_STEP));

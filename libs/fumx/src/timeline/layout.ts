import { Array as Arr, Option, pipe } from "effect";

import { firstIndexIn } from "#/first-index.ts";
import type { From } from "#/from.ts";
import { TICKS_PER_WHOLE, fractionOf } from "#/ticks.ts";

import type { Meter, TempoChange, Text, Timed, Timeline } from "./events.ts";
import { bpmOf, microsecondsOf } from "./tempo-units.ts";

/** @hime5 fumx.layout.song-start */
const SONG_START = 0;

/** @hime5 fumx.layout.fewest-decimals */
const FEWEST_DECIMALS = 0;

/** @hime5 fumx.layout.item-step */
const ITEM_STEP = 1;

/** @hime5 fumx.layout.common-time-beats */
const COMMON_TIME_BEATS = 4;

/** @hime5 fumx.layout.default-meter */
const DEFAULT_METER = { numerator: COMMON_TIME_BEATS, denominator: COMMON_TIME_BEATS };

/** @hime5 fumx.layout.default-microseconds */
const DEFAULT_MICROSECONDS = 500_000;

/** @hime5 fumx.layout.max-decimals */
const MAX_DECIMALS = 9;

/** @hime5 fumx.layout.laid-tempo */
export interface LaidTempo {
  readonly offset: number;
  readonly length: number;
  readonly microseconds: number;
  readonly target: Option.Option<number>;
}

/** @hime5 fumx.layout.span */
export interface Span {
  readonly start: number;
  readonly length: number;
}

/** @hime5 fumx.layout.laid-bar */
export interface LaidBar extends Span {
  readonly meter: string;
  readonly tempo: readonly LaidTempo[];
  readonly marks: readonly string[];
  readonly movedMarks: number;
}

/** @hime5 fumx.layout.signature */
interface Signature {
  readonly numerator: number;
  readonly denominator: number;
}

export const endOfSpan: From<Span, number> = (span) => span.start + span.length;

const nextAfter =
  (tick: number) =>
  (items: readonly Timed[]): number =>
    firstIndexIn(items)((item) => item.tick > tick);

const latestAt =
  (tick: number) =>
  <Item extends Timed>(items: readonly Item[]): Option.Option<Item> =>
    Arr.get(items, nextAfter(tick)(items) - ITEM_STEP);

const firstAfter =
  (tick: number) =>
  <Item extends Timed>(items: readonly Item[]): Option.Option<Item> =>
    Arr.get(items, nextAfter(tick)(items));

const heldIn =
  (span: Span) =>
  <Item extends Timed>(items: readonly Item[]): readonly Item[] => {
    const indexOf = firstIndexIn(items);
    return items.slice(
      indexOf((item) => item.tick >= span.start),
      indexOf((item) => item.tick >= endOfSpan(span)),
    );
  };

const lengthOf: From<Signature, number> = (signature) =>
  (TICKS_PER_WHOLE * signature.numerator) / signature.denominator;

const meterText =
  (signature: Signature): From<number, string> =>
  (length) => {
    const beats = (length * signature.denominator) / TICKS_PER_WHOLE;
    if (Number.isInteger(beats)) {
      return `${String(beats)}/${String(signature.denominator)}`;
    }
    return fractionOf(length);
  };

/** @hime5 fumx.layout.ramp */
interface Ramp {
  readonly start: TempoChange;
  readonly end: number;
  readonly target: number;
}

const rampAt =
  (tempos: readonly TempoChange[]): From<number, Option.Option<Ramp>> =>
  (tick) =>
    pipe(
      latestAt(tick)(tempos),
      Option.flatMap((start) =>
        pipe(
          start.target,
          Option.flatMap((target) =>
            pipe(
              firstAfter(start.tick)(tempos),
              Option.map((next) => ({ start, end: next.tick, target })),
            ),
          ),
        ),
      ),
    );

const interpolated =
  (ramp: Ramp): From<number, number> =>
  (tick) => {
    const from = bpmOf(ramp.start.microseconds);
    const to = bpmOf(ramp.target);
    const share = (tick - ramp.start.tick) / (ramp.end - ramp.start.tick);
    return microsecondsOf(from + (to - from) * share);
  };

const rampedAt =
  (tempos: readonly TempoChange[]) =>
  (tick: number, at: number): Option.Option<number> =>
    pipe(
      rampAt(tempos)(tick),
      Option.map((ramp) => interpolated(ramp)(at)),
    );

const steadyAt =
  (tempos: readonly TempoChange[]): From<number, number> =>
  (tick) =>
    pipe(
      latestAt(tick)(tempos),
      Option.match({
        onNone: () => DEFAULT_MICROSECONDS,
        onSome: (tempo) => tempo.microseconds,
      }),
    );

const tempoAt =
  (tempos: readonly TempoChange[]): From<number, number> =>
  (tick) =>
    Option.getOrElse(rampedAt(tempos)(tick, tick), () => steadyAt(tempos)(tick));

const tempoStepsOf =
  (tempos: readonly TempoChange[]): From<Span, readonly LaidTempo[]> =>
  (bar) => {
    const end = endOfSpan(bar);
    const points = [
      bar.start,
      ...pipe(
        heldIn(bar)(tempos),
        Arr.map((tempo) => tempo.tick),
        Arr.filter((tick) => tick > bar.start),
        Arr.dedupe,
      ),
    ];
    return pipe(
      points,
      Arr.map((tick, index) => {
        const stepEnd = Option.getOrElse(Arr.get(points, index + ITEM_STEP), () => end);
        return {
          offset: tick - bar.start,
          length: stepEnd - tick,
          microseconds: tempoAt(tempos)(tick),
          target: rampedAt(tempos)(tick, stepEnd),
        };
      }),
    );
  };

const marksOf =
  (markers: readonly Text[]): From<Span, Pick<LaidBar, "marks" | "movedMarks">> =>
  (bar) => {
    const inside = heldIn(bar)(markers);
    return {
      marks: pipe(
        inside,
        Arr.map((marker) => marker.text),
      ),
      movedMarks: Arr.countBy(inside, (marker) => marker.tick !== bar.start),
    };
  };

const spanAt =
  (meters: readonly Meter[]): From<number, Span & { readonly signature: Signature }> =>
  (start) => {
    const signature = Option.getOrElse(latestAt(start)(meters), () => DEFAULT_METER);
    const full = start + lengthOf(signature);
    const end = pipe(
      firstAfter(start)(meters),
      Option.match({ onNone: () => full, onSome: (meter) => Math.min(meter.tick, full) }),
    );
    return { start, length: end - start, signature };
  };

export const barsOf: From<Timeline, readonly LaidBar[]> = (timeline) =>
  Arr.unfold({ start: SONG_START, first: true }, (cursor) => {
    if (!cursor.first && cursor.start >= timeline.end) {
      return Option.none();
    }
    const span = spanAt(timeline.meters)(cursor.start);
    const bar: LaidBar = {
      start: span.start,
      length: span.length,
      meter: meterText(span.signature)(span.length),
      tempo: tempoStepsOf(timeline.tempos)(span),
      ...marksOf(timeline.markers)(span),
    };
    return Option.some([bar, { start: endOfSpan(span), first: false }] as const);
  });

export const bpmText: From<number, string> = (microseconds) => {
  const exact = bpmOf(microseconds);
  const text = pipe(
    Arr.range(FEWEST_DECIMALS, MAX_DECIMALS),
    Arr.map((decimals) => String(Number(exact.toFixed(decimals)))),
    Arr.findFirst((candidate) => microsecondsOf(Number(candidate)) === microseconds),
    Option.getOrElse(() => String(exact)),
  );
  return `${text}bpm`;
};

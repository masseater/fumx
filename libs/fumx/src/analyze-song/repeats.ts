import { Array as Arr, Order, pipe } from "effect";

import type { Song } from "#/song/index.ts";

import type { BarRange } from "./keys.ts";

/** @hime5 fumx.repeats.opening-bar */
const OPENING_BAR = 1;

/** @hime5 fumx.repeats.bar-step */
const BAR_STEP = 1;

/** @hime5 fumx.repeats.bars-apart */
const BARS_APART = 2;

/** @hime5 fumx.repeats.event-print */
interface EventPrint {
  readonly bar: number;
  readonly text: string;
}

const eventPrintsOf = (song: Song): readonly EventPrint[] => [
  ...pipe(
    song.notes,
    Arr.map(({ bar, track, offset, midi, length }) => ({
      bar,
      text: `${track}:${String(offset)}:${String(midi)}:${String(length)}`,
    })),
  ),
  ...pipe(
    song.hits,
    Arr.map(({ bar, track, offset, voice }) => ({
      bar,
      text: `${track}:${String(offset)}:${voice}`,
    })),
  ),
  ...pipe(
    song.slices,
    Arr.map(({ bar, track, offset, sample, index }) => ({
      bar,
      text: `${track}:${String(offset)}:${sample}:${String(index)}`,
    })),
  ),
];

const fingerprintOf = (song: Song): ((bar: number) => string) => {
  const printed = Map.groupBy(eventPrintsOf(song), ({ bar }) => bar);
  return (bar) =>
    pipe(
      printed.get(bar) ?? [],
      Arr.map(({ text }) => text),
      (texts) => Arr.sort(texts, Order.String),
      Arr.join("|"),
    );
};

const repeatOf =
  (prints: readonly string[]) =>
  (bar: number): boolean => {
    const print = prints[bar - OPENING_BAR] ?? "";
    return print !== "" && print === prints[bar - BARS_APART];
  };

const runsOf = (repeated: readonly number[]): readonly BarRange[] => {
  const bars = new Set(repeated);
  const heads = pipe(
    repeated,
    Arr.filter((bar) => !bars.has(bar - BAR_STEP)),
  );
  const lasts = pipe(
    repeated,
    Arr.filter((bar) => !bars.has(bar + BAR_STEP)),
  );
  return pipe(
    Arr.zip(heads, lasts),
    Arr.map(([head, last]) => ({ fromBar: head - BAR_STEP, toBar: last })),
  );
};

export const repeatsOf = (song: Song): readonly BarRange[] => {
  const bars = song.bars.length;
  const prints = pipe(Arr.range(OPENING_BAR, bars), Arr.map(fingerprintOf(song)));
  return pipe(Arr.range(BARS_APART, bars), Arr.filter(repeatOf(prints)), runsOf);
};

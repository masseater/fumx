import { ticksPerWhole } from "@r_masseater/fumx/song";
import { Array as Arr, Number as Num, pipe } from "effect";

import type { Bar, Song } from "#/song-types.ts";

/** @hime5 fumx-rules.time.seconds-per-minute */
const SECONDS_PER_MINUTE = 60;

/** @hime5 fumx-rules.time.quarters-per-whole */
const QUARTERS_PER_WHOLE = 4;

/** @hime5 fumx-rules.time.zero-seconds */
const NONE = 0;

/** @hime5 fumx-rules.time.nanosecond-digits */
const NANOSECOND_DIGITS = 9;

/** @hime5 fumx-rules.time.segment */
interface Segment {
  readonly start: number;
  readonly end: number;
  readonly bpm: number;
}

const segmentsIn = (bar: Bar): readonly Segment[] =>
  Arr.match(bar.tempoSteps, {
    onEmpty: () => [{ start: bar.start, end: bar.start + bar.length, bpm: bar.tempo.bpm }],
    onNonEmpty: (steps) =>
      pipe(
        steps,
        Arr.map((step) => ({
          start: bar.start + step.offset,
          end: bar.start + step.offset + step.length,
          bpm: step.bpm,
        })),
      ),
  });

const secondsPerTick = (bpm: number): number =>
  (SECONDS_PER_MINUTE * QUARTERS_PER_WHOLE) / (bpm * ticksPerWhole());

const clockOf = (song: Song): ((tick: number) => number) => {
  const segments = pipe(song.bars, Arr.flatMap(segmentsIn));
  return (tick) => {
    let seconds = NONE;
    for (const segment of segments) {
      if (segment.start < tick) {
        seconds += (Math.min(tick, segment.end) - segment.start) * secondsPerTick(segment.bpm);
      }
    }
    return seconds;
  };
};

/** @hime5 fumx-rules.time.seconds-between */
export type SecondsBetween = (from: number, to: number) => number;

export const secondsBetween = (song: Song): SecondsBetween => {
  const clock = clockOf(song);
  return (from, to) => Num.round(clock(to) - clock(from), NANOSECOND_DIGITS);
};

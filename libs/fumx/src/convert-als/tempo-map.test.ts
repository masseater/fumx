import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Effect, Number as Num, Option, Record as Rec, pipe } from "effect";
import { array, constantFrom, integer, oneof, record } from "fast-check";
import type { Arbitrary } from "fast-check";

import { tempoSegmentsOf } from "./tempo-map.ts";
import type { Point, TempoSegment } from "./tempo-map.ts";

/** @hime5 fumx.convert-als.tempo-map-test.runs */
const RUNS = 200;

/** @hime5 fumx.convert-als.tempo-map-test.song-start */
const SONG_START = 0;

/** @hime5 fumx.convert-als.tempo-map-test.no-points */
const NO_POINTS = 0;

/** @hime5 fumx.convert-als.tempo-map-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx.convert-als.tempo-map-test.whole-part */
const WHOLE_PART = 1;

/** @hime5 fumx.convert-als.tempo-map-test.point-step */
const POINT_STEP = 1;

/** @hime5 fumx.convert-als.tempo-map-test.lone-round */
const LONE_ROUND = 1;

/** @hime5 fumx.convert-als.tempo-map-test.last-points */
const LAST_POINTS = 1;

/** @hime5 fumx.convert-als.tempo-map-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx.convert-als.tempo-map-test.most */
const MOST = { points: 8, rounds: 50_000, samples: 80 };

/** @hime5 fumx.convert-als.tempo-map-test.finest-sample */
const FINEST_SAMPLE = 0.5;

/** @hime5 fumx.convert-als.tempo-map-test.decimals */
const DECIMALS = 6;

/** @hime5 fumx.convert-als.tempo-map-test.step */
interface Step {
  readonly gap: number;
  readonly value: number;
}

/** @hime5 fumx.convert-als.tempo-map-test.drawing */
interface Drawing {
  readonly first: number;
  readonly steps: readonly Step[];
  readonly rounds: number;
}

/** @hime5 fumx.convert-als.tempo-map-test.envelope */
interface Envelope {
  readonly points: readonly Point[];
  readonly beats: readonly number[];
}

/** @hime5 fumx.convert-als.tempo-map-test.tempos */
const TEMPOS = Rec.values({ slow: 60, calm: 90, brisk: 120, fast: 150 });

const step: Arbitrary<Step> = record({
  gap: integer({ min: 0, max: 4 }),
  value: constantFrom(...TEMPOS),
});

const drawings: Arbitrary<Drawing> = record({
  first: integer({ min: -6, max: 6 }),
  steps: array(step, { maxLength: MOST.points }),
  rounds: oneof({ arbitrary: constantFrom(LONE_ROUND), weight: 60 }, constantFrom(MOST.rounds)),
});

const envelopeOf = ({ first, steps, rounds }: Drawing): Envelope => {
  const repeated = pipe(
    Arr.makeBy(rounds, () => steps),
    Arr.flatten,
  );
  const [last, points] = pipe(
    repeated,
    Arr.mapAccum(first, (beat, { gap, value }) => [beat + gap, { beat: beat + gap, value }]),
  );
  const start = Option.match(Arr.head(points), {
    onNone: () => SONG_START,
    onSome: ({ beat }) => Math.max(beat, SONG_START),
  });
  const every = Math.max(Math.ceil((last - start) / MOST.samples), FINEST_SAMPLE);
  return { points, beats: Arr.makeBy(MOST.samples, (index) => start + index * every) };
};

const rounded = (value: number): number => Num.round(value, DECIMALS);

const tempoAt =
  (points: readonly Point[]) =>
  (beat: number): readonly number[] => {
    const before = pipe(
      points,
      Arr.findLast((point) => point.beat <= beat),
    );
    const after = pipe(
      points,
      Arr.findFirst((point) => point.beat > beat),
    );
    return pipe(
      Option.toArray(before),
      Arr.map((from) =>
        Option.match(after, {
          onNone: () => from.value,
          onSome: (to) => {
            const part = (beat - from.beat) / (to.beat - from.beat);
            return rounded(from.value * (WHOLE_PART - part) + to.value * part);
          },
        }),
      ),
    );
  };

const pairsOf = <Value>(values: readonly Value[]): readonly (readonly [Value, Value])[] =>
  pipe(values, Arr.zip(Arr.drop(values, POINT_STEP)));

const endOf = (segments: readonly TempoSegment[], index: number): number =>
  pipe(
    segments,
    Arr.drop(index + POINT_STEP),
    Arr.head,
    Option.match({ onNone: () => Number.POSITIVE_INFINITY, onSome: ({ beat }) => beat }),
  );

const playedAt =
  (segments: readonly TempoSegment[]) =>
  (beat: number): readonly number[] =>
    pipe(
      segments,
      Arr.map((segment, index) => ({ ...segment, index })),
      Arr.filter((segment) => segment.beat <= beat),
      Arr.takeRight(LAST_POINTS),
      Arr.map(({ beat: start, bpm, target, index }) => {
        const goal = Option.getOrElse(target, () => bpm);
        const part = (beat - start) / (endOf(segments, index) - start);
        return rounded(bpm + (goal - bpm) * part);
      }),
    );

oracleProperty({
  id: "fumx.convert-als.tempo",
  owns: ["src/convert-als/tempo-map.ts#tempoSegmentsOf"],
  law: {
    statement:
      "The segments give each beat of the song the tempo that the envelope has there, which moves in a straight line between two points and keeps the last value, one segment starts at a beat, and no steady segment repeats the tempo before it",
    authority: "libs/fumx/src/convert-als/tempo-map.ts#TempoSegment",
    limits: "beats from the first point on, tempos compared to six decimals",
  },
  histories: {
    arbitrary: drawings,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: [
      "an envelope without points",
      "a song that starts in a ramp",
      "a jump",
      "a tempo that stays",
    ],
    fixed: [
      {
        name: "a long envelope",
        history: {
          first: 0,
          steps: [
            { gap: 1, value: 90 },
            { gap: 1, value: 120 },
          ],
          rounds: MOST.rounds,
        },
      },
    ],
  },
  resolve: envelopeOf,
  model: ({ points, beats }) => {
    const tempoOn = tempoAt(points);
    return { tempos: pipe(beats, Arr.map(tempoOn)), isInOrder: true, isShort: true };
  },
  reached: ({ points }) => {
    const pairs = pairsOf(points);
    return pipe(
      {
        "an envelope without points": points.length === NO_POINTS,
        "a song that starts in a ramp": pipe(
          pairs,
          Arr.some(
            ([from, to]) =>
              from.beat < SONG_START && to.beat > SONG_START && from.value !== to.value,
          ),
        ),
        "a jump": pipe(
          pairs,
          Arr.some(([from, to]) => from.beat === to.beat && from.value !== to.value),
        ),
        "a tempo that stays": pipe(
          pairs,
          Arr.some(([from, to]) => from.beat < to.beat && from.value === to.value),
        ),
      },
      Rec.filter(Boolean),
      Rec.keys,
    );
  },
  driver: ({ points, beats }, observe) =>
    Effect.runPromise(
      Effect.sync(() => {
        const segments = tempoSegmentsOf(points);
        const playedOn = playedAt(segments);
        const pairs = pairsOf(segments);
        const isInOrder = pipe(
          pairs,
          Arr.every(([from, to]) => from.beat < to.beat),
        );
        const isShort = pipe(
          pairs,
          Arr.every(([from, to]) => {
            const isRamp = Option.isSome(from.target) || Option.isSome(to.target);
            return isRamp || from.bpm !== to.bpm;
          }),
        );
        observe("tempo", { tempos: pipe(beats, Arr.map(playedOn)), isInOrder, isShort });
      }),
    ),
  check: (_envelope, observations, expected) =>
    differs("tempo", "the tempo at each beat", observations, [
      { checkpoint: "tempo", value: expected },
    ]) ?? pass,
});

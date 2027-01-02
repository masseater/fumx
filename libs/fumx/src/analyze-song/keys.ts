import {
  Array as Arr,
  Function as Func,
  Number as Num,
  Option,
  Order,
  Record,
  Schema,
  pipe,
} from "effect";

import type { Song } from "#/song/index.ts";

import { endingAfter, heardIn, overlapOf, soundingsOf, startingFrom } from "./sounding.ts";
import type { Sounding, Span } from "./sounding.ts";

/** @hime5 fumx.keys.semitone */
const SEMITONE = 1;

/** @hime5 fumx.keys.no-weight */
const NO_WEIGHT = 0;

/** @hime5 fumx.keys.lowest-class */
const LOWEST_CLASS = 0;

/** @hime5 fumx.keys.octave */
const OCTAVE = 12;

/** @hime5 fumx.keys.square */
const SQUARE = 2;

/** @hime5 fumx.keys.correlation-digits */
const CORRELATION_DIGITS = 3;

/** @hime5 fumx.keys.unknown-tonic */
const UNKNOWN = "?";

/** @hime5 fumx.keys.major-profile */
const MAJOR_PROFILE = {
  tonic: 6.35,
  minorSecond: 2.23,
  majorSecond: 3.48,
  minorThird: 2.33,
  majorThird: 4.38,
  fourth: 4.09,
  tritone: 2.52,
  fifth: 5.19,
  minorSixth: 2.39,
  majorSixth: 3.66,
  minorSeventh: 2.29,
  majorSeventh: 2.88,
};

/** @hime5 fumx.keys.minor-profile */
const MINOR_PROFILE = {
  tonic: 6.33,
  minorSecond: 2.68,
  majorSecond: 3.52,
  minorThird: 5.38,
  majorThird: 2.6,
  fourth: 3.53,
  tritone: 2.54,
  fifth: 4.75,
  minorSixth: 3.98,
  majorSixth: 2.69,
  minorSeventh: 3.34,
  majorSeventh: 3.17,
};

/** @hime5 fumx.keys.major-tonics */
const MAJOR_TONICS = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

/** @hime5 fumx.keys.minor-tonics */
const MINOR_TONICS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"];

/** @hime5 fumx.keys.mode-schema */
const ModeSchema = Schema.Enum({ major: "major", minor: "minor" } as const);

type Mode = typeof ModeSchema.Type;

export const modes = (): typeof ModeSchema.enums => ModeSchema.enums;

/** @hime5 fumx.keys.bar-range-fields */
const barRangeFields = { fromBar: Schema.Int, toBar: Schema.Int };

/** @hime5 fumx.keys.bar-range-schema */
export const BarRangeSchema = Schema.Struct(barRangeFields);

export type BarRange = typeof BarRangeSchema.Type;

/** @hime5 fumx.keys.key-span-schema */
export const KeySpanSchema = Schema.Struct({
  ...barRangeFields,
  tonic: Schema.String,
  pitchClass: Schema.Int,
  mode: ModeSchema,
  correlation: Schema.Finite,
});

export type KeySpan = typeof KeySpanSchema.Type;

/** @hime5 fumx.keys.candidate */
interface Candidate {
  readonly tonic: string;
  readonly pitchClass: number;
  readonly mode: Mode;
  readonly correlation: number;
}

const pitchClassOf = (midi: number): number => ((midi % OCTAVE) + OCTAVE) % OCTAVE;

const add = (sum: number, value: number): number => sum + value;

const sumOf = (values: readonly number[]): number => Arr.reduce(values, NO_WEIGHT, add);

const meanOf = (values: readonly number[]): number => sumOf(values) / values.length;

const spreadOf = (values: readonly number[]): number => {
  const center = meanOf(values);
  const squares = pipe(
    values,
    Arr.map((value) => (value - center) ** SQUARE),
  );
  return Math.sqrt(sumOf(squares));
};

/** @hime5 fumx.keys.weights */
interface Weights {
  readonly values: readonly number[];
  readonly mean: number;
  readonly spread: number;
}

const weightsOf = (values: readonly number[]): Weights => ({
  values,
  mean: meanOf(values),
  spread: spreadOf(values),
});

const correlationOf =
  (profile: Weights) =>
  (heard: Weights): number => {
    const covariance = sumOf(
      pipe(
        Arr.zip(heard.values, profile.values),
        Arr.map(([weight, expected]) => (weight - heard.mean) * (expected - profile.mean)),
      ),
    );
    const scale = heard.spread * profile.spread;
    if (scale === NO_WEIGHT) {
      return NO_WEIGHT;
    }
    return covariance / scale;
  };

const rotated =
  (tonic: number) =>
  (profile: Readonly<Record<string, number>>): Weights => {
    const weights = Record.values(profile);
    return weightsOf(
      Arr.makeBy(OCTAVE, (index) => weights[(index - tonic + OCTAVE) % OCTAVE] ?? NO_WEIGHT),
    );
  };

/** @hime5 fumx.keys.scale */
interface Scale extends Omit<Candidate, "correlation"> {
  readonly profile: Weights;
}

const scalesOn = (pitchClass: number): readonly Scale[] => [
  {
    tonic: MAJOR_TONICS[pitchClass] ?? UNKNOWN,
    pitchClass,
    mode: ModeSchema.enums.major,
    profile: rotated(pitchClass)(MAJOR_PROFILE),
  },
  {
    tonic: MINOR_TONICS[pitchClass] ?? UNKNOWN,
    pitchClass,
    mode: ModeSchema.enums.minor,
    profile: rotated(pitchClass)(MINOR_PROFILE),
  },
];

/** @hime5 fumx.keys.scales */
const SCALES = pipe(Arr.range(LOWEST_CLASS, OCTAVE - SEMITONE), Arr.flatMap(scalesOn));

const byCorrelation = Order.flip(
  Order.mapInput(Order.Number, (candidate: Candidate) => candidate.correlation),
);

const spanOf = (bar: Song["bars"][number]): Span => ({
  start: bar.start,
  end: bar.start + bar.length,
});

const silence = (): number[] => Arr.makeBy(OCTAVE, () => NO_WEIGHT);

const histogramOf =
  (window: Span) =>
  (notes: readonly Sounding[]): readonly number[] => {
    const weights = silence();
    for (const note of notes) {
      const pitchClass = pitchClassOf(note.midi);
      weights[pitchClass] = (weights[pitchClass] ?? NO_WEIGHT) + overlapOf(note)(window);
    }
    return weights;
  };

const totalOf = (histograms: readonly (readonly number[])[]): readonly number[] => {
  const weights = silence();
  for (const histogram of histograms) {
    for (const [pitchClass, weight] of histogram.entries()) {
      weights[pitchClass] = (weights[pitchClass] ?? NO_WEIGHT) + weight;
    }
  }
  return weights;
};

/** @hime5 fumx.keys.bar-weights */
interface BarWeights {
  readonly spans: readonly Span[];
  readonly histograms: readonly (readonly number[])[];
}

const barWeightsOf = Func.memoize((song: Song): BarWeights => {
  const spans = pipe(song.bars, Arr.map(spanOf));
  const heard = pipe(soundingsOf(song), heardIn(spans));
  return {
    spans,
    histograms: pipe(
      Arr.zip(spans, heard),
      Arr.map(([span, notes]) => histogramOf(span)(notes)),
    ),
  };
});

const edgeOf =
  (song: Song) =>
  (index: number, end: boolean): number =>
    pipe(
      song.bars,
      Arr.findFirst((bar) => bar.index === index),
      Option.match({
        onNone: () => NO_WEIGHT,
        onSome: (bar) => bar.start + Number(end) * bar.length,
      }),
    );

const histogramIn =
  (song: Song) =>
  (range: BarRange): readonly number[] => {
    const { spans, histograms } = barWeightsOf(song);
    const edge = edgeOf(song);
    const first = startingFrom(spans)(edge(range.fromBar, false));
    const beyond = endingAfter(spans)(edge(range.toBar, true));
    return totalOf(histograms.slice(first, beyond));
  };

export const keyIn =
  (song: Song) =>
  (range: BarRange): Option.Option<KeySpan> => {
    const histogram = histogramIn(song)(range);
    const silent = pipe(
      histogram,
      Arr.every((weight) => weight === NO_WEIGHT),
    );
    if (silent) {
      return Option.none();
    }
    const heard = weightsOf(histogram);
    const candidates = pipe(
      SCALES,
      Arr.map(({ tonic, pitchClass, mode, profile }) => ({
        tonic,
        pitchClass,
        mode,
        correlation: correlationOf(profile)(heard),
      })),
    );
    return pipe(
      Arr.sort(candidates, byCorrelation),
      Arr.head,
      Option.map((best) => ({
        fromBar: range.fromBar,
        toBar: range.toBar,
        tonic: best.tonic,
        pitchClass: best.pitchClass,
        mode: best.mode,
        correlation: Num.round(best.correlation, CORRELATION_DIGITS),
      })),
    );
  };

import { chordsOf } from "@r_masseater/fumx/song";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";
import { Chord, Note } from "tonal";

import type { ChordSpan, KeySpan, Song, Sounding } from "#/song-types.ts";

import { keyAt, keysOf } from "./keys.ts";
import { pitchClassOf } from "./pitch.ts";
import { isPitched, sortByStart } from "./voices.ts";

/** @hime5 fumx-rules.degrees.roman-numerals */
const DEGREES = {
  first: "I",
  flatSecond: "bII",
  second: "II",
  flatThird: "bIII",
  third: "III",
  fourth: "IV",
  raisedFourth: "#IV",
  fifth: "V",
  flatSixth: "bVI",
  sixth: "VI",
  flatSeventh: "bVII",
  seventh: "VII",
};

/** @hime5 fumx-rules.degrees.numerals-by-semitone */
const DEGREE_NAMES = Rec.values(DEGREES);

/** @hime5 fumx-rules.degrees.seventh-suffixes */
const SEVENTHS: Readonly<Record<string, string>> = {
  "dominant seventh": "7",
  "major seventh": "M7",
  "minor seventh": "m7",
  "half-diminished": "m7b5",
  "diminished seventh": "dim7",
};

/** @hime5 fumx-rules.degrees.triad-suffixes */
const TRIADS: Readonly<Record<string, string>> = {
  Major: "",
  Minor: "m",
  Diminished: "dim",
  Augmented: "aug",
};

/** @hime5 fumx-rules.degrees.relative-major-offset */
const RELATIVE_MAJOR = 3;

/** @hime5 fumx-rules.degrees.previous-offset */
const FIRST = 1;

/** @hime5 fumx-rules.degrees.step */
export interface Step {
  readonly token: string;
  readonly bar: number;
  readonly line: number;
  readonly column: number;
}

const kindOf = (type: string, quality: string): Option.Option<string> =>
  pipe(
    Rec.get(SEVENTHS, type),
    Option.orElse(() => Rec.get(TRIADS, quality)),
  );

const majorTonicOf = (key: Pick<KeySpan, "mode" | "pitchClass">): number => {
  if (key.mode === "minor") {
    return key.pitchClass + RELATIVE_MAJOR;
  }
  return key.pitchClass;
};

/** @hime5 fumx-rules.degrees.read-chord */
export interface ReadChord {
  readonly chroma: number;
  readonly kind: string;
}

export const rootOf = (symbol: string): Option.Option<number> =>
  pipe(
    Option.fromNullishOr(Chord.get(symbol).tonic),
    Option.filter(Str.isNonEmpty),
    Option.map((name) => Note.chroma(name)),
  );

export const chordOf = (symbol: string): Option.Option<ReadChord> => {
  const { type, quality } = Chord.get(symbol);
  return Option.all({ chroma: rootOf(symbol), kind: kindOf(type, quality) });
};

export const degreeOf =
  (key: Pick<KeySpan, "mode" | "pitchClass">) =>
  (chord: ReadChord): Option.Option<string> => {
    const pitchClass = pitchClassOf(chord.chroma - majorTonicOf(key));
    return pipe(
      Arr.get(DEGREE_NAMES, pitchClass),
      Option.map((degree) => `${degree}${chord.kind}`),
    );
  };

export const tokenOf =
  (key: Pick<KeySpan, "mode" | "pitchClass">) =>
  (symbol: string): Option.Option<string> =>
    Option.flatMap(chordOf(symbol), degreeOf(key));

const placeOf =
  (soundings: readonly Sounding[]) =>
  (tick: number): Option.Option<Sounding> =>
    pipe(
      soundings,
      Arr.findFirst((sounding) => sounding.start >= tick),
    );

const stepOf =
  (keys: readonly KeySpan[], place: (tick: number) => Option.Option<Sounding>) =>
  (span: ChordSpan): Option.Option<Step> =>
    pipe(
      keyAt(keys)(span.from.bar),
      Option.flatMap((key) => tokenOf(key)(span.symbol)),
      Option.flatMap((token) =>
        Option.map(place(span.start), (sounding) => ({
          token,
          bar: span.from.bar,
          line: sounding.line,
          column: sounding.column,
        })),
      ),
    );

const isNewChord = (step: Step, index: number, steps: readonly Step[]): boolean =>
  !pipe(
    Arr.get(steps, index - FIRST),
    Option.exists((previous) => previous.token === step.token),
  );

export const progressionOf =
  (soundings: readonly Sounding[]) =>
  (song: Song): readonly Step[] => {
    const pitched = pipe(soundings, Arr.filter(isPitched));
    const step = stepOf(keysOf(song), placeOf(sortByStart(pitched)));
    const steps = pipe(chordsOf(song), Arr.map(step), Arr.getSomes);
    return pipe(
      steps,
      Arr.filter((each, index) => isNewChord(each, index, steps)),
    );
  };

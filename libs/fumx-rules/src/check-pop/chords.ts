import { Array as Arr, pipe } from "effect";
import { Chord, Note } from "tonal";

/** @hime5 fumx-rules.chords.common-qualities */
const COMMON = [
  "M",
  "m",
  "dim",
  "aug",
  "7",
  "maj7",
  "m7",
  "m7b5",
  "dim7",
  "sus4",
  "sus2",
  "6",
  "m6",
  "Madd9",
  "madd9",
  "9",
  "maj9",
  "m9",
  "7sus4",
  "m/ma7",
  "6add9",
  "m69",
  "5",
] as const;

/** @hime5 fumx-rules.chords.dyad */
const DYAD = 2;

const isCommonName = (name: string): boolean =>
  pipe(
    Chord.get(name).aliases,
    Arr.some((alias) => Arr.contains<string>(COMMON, alias)),
  );

const isSamePitch = (one: string, other: string): boolean =>
  Note.chroma(one) === Note.chroma(other);

export const isCommonChord = (pitchClasses: readonly string[]): boolean => {
  const names = Arr.dedupeWith(pitchClasses, isSamePitch);
  if (names.length < DYAD) {
    return true;
  }
  return pipe(Chord.detect(names), Arr.some(isCommonName));
};

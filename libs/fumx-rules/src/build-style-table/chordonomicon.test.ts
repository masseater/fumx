import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Option, Order, Record as Rec, String as Str, pipe } from "effect";
import { array, constantFrom, oneof, record } from "fast-check";

import { symbolOf, tokenReader } from "./chordonomicon.ts";

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.runs */
const RUNS = 500;

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.lowest-tonic */
const LOWEST_TONIC = 0;

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.common-choice */
const COMMON_CHOICE = 0;

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.tonic-words */
const TONIC_WORDS = 1;

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.last-tonic-step */
const LAST_TONIC_STEP = 1;

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.octave */
const OCTAVE = 12;

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.most-chords */
const MOST_CHORDS = 8;

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.naturals */
const NATURALS = [
  { written: "C", spelled: "C", step: 0 },
  { written: "D", spelled: "D", step: 2 },
  { written: "E", spelled: "E", step: 4 },
  { written: "F", spelled: "F", step: 5 },
  { written: "G", spelled: "G", step: 7 },
  { written: "A", spelled: "A", step: 9 },
  { written: "B", spelled: "B", step: 11 },
] as const;

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.roots */
const ROOTS = [
  ...NATURALS,
  { written: "Cs", spelled: "C#", step: 1 },
  { written: "Db", spelled: "Db", step: 1 },
  { written: "Eb", spelled: "Eb", step: 3 },
  { written: "Fs", spelled: "F#", step: 6 },
  { written: "Gs", spelled: "G#", step: 8 },
  { written: "Ab", spelled: "Ab", step: 8 },
  { written: "Bb", spelled: "Bb", step: 10 },
] as const;

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.triads */
const TRIADS = [
  { written: "", spelled: "", degree: Option.some("") },
  { written: "min", spelled: "m", degree: Option.some("m") },
  { written: "7", spelled: "7", degree: Option.some("7") },
] as const;

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.kinds */
const KINDS = [
  ...TRIADS,
  { written: "maj7", spelled: "maj7", degree: Option.some("M7") },
  { written: "min7", spelled: "m7", degree: Option.some("m7") },
  { written: "min7b5", spelled: "m7b5", degree: Option.some("m7b5") },
  { written: "dim", spelled: "dim", degree: Option.some("dim") },
  { written: "aug", spelled: "aug", degree: Option.some("aug") },
  { written: "add9", spelled: "add9", degree: Option.some("") },
  { written: "sus4", spelled: "sus4", degree: Option.none<string>() },
] as const;

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.skipped */
const SKIPPED = {
  none: "",
  section: "<verse_1> ",
  unknown: "nonsense ",
  rootless: "m7 ",
  gap: " ",
};

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.basses */
const BASSES = { none: "", chordTone: "/E", other: "/Bb" };

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.degrees */
const DEGREES = Str.split("I bII II bIII III IV #IV V bVI VI bVII VII", " ");

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.diatonic */
const DIATONIC = Str.split("I IM7 IIm IIm7 IIIm IIIm7 IV IVM7 V V7 VIm VIm7 VIIdim VIIm7b5", " ");

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.word */
interface Word {
  readonly before: string;
  readonly root: (typeof ROOTS)[number];
  readonly kind: (typeof KINDS)[number];
  readonly bass: string;
}

const writtenOf = ({ root, kind, bass }: Word): string => `${root.written}${kind.written}${bass}`;

const degreesIn = (words: readonly Word[], tonic: number): readonly string[] =>
  pipe(
    words,
    Arr.flatMap(({ root, kind }) =>
      pipe(
        kind.degree,
        Option.map((degree) => {
          const step = (root.step - tonic + OCTAVE) % OCTAVE;
          return `${DEGREES[step] ?? ""}${degree}`;
        }),
        Option.toArray,
      ),
    ),
  );

const fitOf = (words: readonly Word[], tonic: number): number =>
  Arr.countBy(degreesIn(words, tonic), (degree) => Arr.contains(DIATONIC, degree));

const firstOf = (words: readonly Word[]): readonly number[] =>
  pipe(
    words,
    Arr.take(TONIC_WORDS),
    Arr.map(({ root }) => root.step),
  );

const tonicOf = (words: readonly Word[]): number =>
  pipe(
    [...firstOf(words), ...Arr.range(LOWEST_TONIC, OCTAVE - LAST_TONIC_STEP)],
    Arr.sortWith((tonic) => fitOf(words, tonic), Order.flip(Order.Number)),
    Arr.head,
    Option.getOrElse(() => LOWEST_TONIC),
  );

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.before */
const before = constantFrom(...Rec.values(SKIPPED));

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.bass */
const bass = constantFrom(...Rec.values(BASSES));

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.plain-word */
const plainWord = record({
  before,
  root: constantFrom(...NATURALS),
  kind: constantFrom(...TRIADS),
  bass,
});

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.any-word */
const anyWord = record({
  before,
  root: constantFrom(...ROOTS),
  kind: constantFrom(...KINDS),
  bass,
});

/** @hime5 fumx-rules.build-style-table.chordonomicon-test.limits */
const limits = { maxLength: MOST_CHORDS };

const wordOf = (text: string): Word => {
  const [written, shape] = Str.split(text, ":");
  return {
    before: SKIPPED.none,
    root: pipe(
      ROOTS,
      Arr.findFirst((root) => root.written === written),
      Option.getOrElse(() => ROOTS[COMMON_CHOICE]),
    ),
    kind: pipe(
      KINDS,
      Arr.findFirst((kind) => kind.written === shape),
      Option.getOrElse(() => KINDS[COMMON_CHOICE]),
    ),
    bass: BASSES.none,
  };
};

const songOf = (text: string): readonly Word[] => pipe(Str.split(text, " "), Arr.map(wordOf));

oracleProperty({
  id: "fumx-rules.chordonomicon.tokens",
  owns: [
    "src/build-style-table/chordonomicon.ts#symbolOf",
    "src/build-style-table/chordonomicon.ts#tokenReader",
  ],
  law: {
    statement:
      "A song of the corpus becomes the degrees of its chords in the major key that fits most of them, which is the key on the first chord when that one fits as well, with repeated degrees joined and the words that name no chord skipped",
    authority: "the chord spelling of Chordonomicon and libs/fumx-rules/AGENTS.md",
    limits: "which degrees count as diatonic is taken from major scale harmony",
  },
  histories: {
    arbitrary: oneof(array(plainWord, limits), array(anyWord, limits)),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["a key on the first chord", "a key on another chord", "joined degrees", "no degree"],
    fixed: [
      { name: "a song in C with a dominant seventh", history: songOf("C F C G:7 C A:min") },
      { name: "a song in G", history: songOf("G C D E:min C D G") },
      {
        name: "a minor song is named by its relative major",
        history: songOf("A:min D:min E:min A:min"),
      },
      { name: "a suspended first chord still names the key", history: songOf("G:sus4 G C") },
    ],
  },
  model: (words: readonly Word[]) => ({
    symbols: pipe(
      words,
      Arr.map(({ root, kind }) => `${root.spelled}${kind.spelled}`),
    ),
    degrees: Arr.dedupeAdjacent(degreesIn(words, tonicOf(words))),
  }),
  reached: (words, _trace, { degrees }) => {
    const tonic = tonicOf(words);
    const isOnFirst = Arr.contains(firstOf(words), tonic);
    return pipe(
      {
        "a key on the first chord": isOnFirst,
        "a key on another chord": !isOnFirst,
        "joined degrees": degrees.length < degreesIn(words, tonic).length,
        "no degree": Arr.isReadonlyArrayEmpty(degrees),
      },
      Rec.filter(Boolean),
      Rec.keys,
    );
  },
  driver: (words, observe) => {
    const texts = pipe(
      words,
      Arr.map((word) => `${word.before}${writtenOf(word)}`),
    );
    observe("song", {
      symbols: pipe(
        words,
        Arr.map((word) => symbolOf(writtenOf(word))),
      ),
      degrees: tokenReader()(Arr.join(texts, " ")),
    });
  },
  check: (_words, observations, expected) =>
    differs("song", "the chords are read as these degrees", observations, [
      { checkpoint: "song", value: expected },
    ]) ?? pass,
});

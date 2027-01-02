import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Effect, Option, Record as Rec, String as Str, pipe } from "effect";
import { array, boolean, constantFrom, integer, oneof, record, subarray } from "fast-check";
import type { Arbitrary } from "fast-check";
import { Note as TonalNote } from "tonal";

import { readSong } from "#/read-song/index.ts";
import type { Song } from "#/song/index.ts";

import { analyze } from "./analysis.ts";
import type { KeySpan } from "./keys.ts";
import { soundingsOf } from "./sounding.ts";

/** @hime5 fumx.analyze-song.analysis-test.path */
const PATH = "/song.fumx";

/** @hime5 fumx.analyze-song.analysis-test.runs */
const RUNS = 100;

/** @hime5 fumx.analyze-song.analysis-test.no-bars */
const NO_BARS = 0;

/** @hime5 fumx.analyze-song.analysis-test.silent-pitch */
const SILENT_PITCH = 0;

/** @hime5 fumx.analyze-song.analysis-test.root-note */
const ROOT_NOTE = 0;

/** @hime5 fumx.analyze-song.analysis-test.no-parts */
const NO_PARTS = 0;

/** @hime5 fumx.analyze-song.analysis-test.no-beats */
const NO_BEATS = 0;

/** @hime5 fumx.analyze-song.analysis-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx.analyze-song.analysis-test.step-back */
const STEP_BACK = 1;

/** @hime5 fumx.analyze-song.analysis-test.opening-bar */
const OPENING_BAR = 1;

/** @hime5 fumx.analyze-song.analysis-test.next-phrase */
const NEXT_PHRASE = 1;

/** @hime5 fumx.analyze-song.analysis-test.lone-key */
const LONE_KEY = 1;

/** @hime5 fumx.analyze-song.analysis-test.last-span */
const LAST_SPAN = 1;

/** @hime5 fumx.analyze-song.analysis-test.fewest-patterns */
const FEWEST_PATTERNS = 1;

/** @hime5 fumx.analyze-song.analysis-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx.analyze-song.analysis-test.most */
const MOST = { bars: 6, phrases: 3, repeats: 9 };

/** @hime5 fumx.analyze-song.analysis-test.octave */
const OCTAVE = 12;

/** @hime5 fumx.analyze-song.analysis-test.beats */
const BEATS = 4;

/** @hime5 fumx.analyze-song.analysis-test.phrase */
const PHRASE = 4;

/** @hime5 fumx.analyze-song.analysis-test.beat */
const BEAT = 32_256_000;

/** @hime5 fumx.analyze-song.analysis-test.header */
const HEADER = `song "test"
kit studio { kick "kick.flac" snare "snare.flac" }
instrument piano sample "piano.flac" root C4
sample break "break.flac" slices 16
track drums kit studio role drums
track bass instrument piano role bass
track keys instrument piano role harmony
track lead instrument piano role melody
track quiet instrument piano role harmony mute
track loop audio
`;

/** @hime5 fumx.analyze-song.analysis-test.bar-text */
interface BarText {
  readonly divisions: number;
  readonly lines: string;
}

const inFour = (lines: string): BarText => ({ divisions: BEATS, lines });

const songText = (bars: readonly BarText[]): string => {
  const written = pipe(
    bars,
    Arr.map(
      ({ divisions, lines }) =>
        `bar meter ${String(divisions)}/${String(divisions)} tempo 120bpm {\n${lines}\n}\n`,
    ),
  );
  return Arr.join([HEADER, ...written], "");
};

const songFrom = Effect.fn(function* songFrom(bars: readonly BarText[]): Effect.fn.Return<Song> {
  const text = songText(bars);
  const source = yield* readSong({ path: PATH, read: () => Effect.succeed(text) });
  if (source.status === "invalid") {
    return yield* Effect.die({ text, issues: source.issues });
  }
  return source.song;
});

const statesOf = (states: Readonly<Record<string, boolean>>): readonly string[] =>
  pipe(states, Rec.filter(Boolean), Rec.keys);

/** @hime5 fumx.analyze-song.analysis-test.letters */
const LETTERS = [
  { letter: "C", semitones: 0 },
  { letter: "D", semitones: 2 },
  { letter: "E", semitones: 4 },
  { letter: "F", semitones: 5 },
  { letter: "G", semitones: 7 },
  { letter: "A", semitones: 9 },
  { letter: "B", semitones: 11 },
] as const;

/** @hime5 fumx.analyze-song.analysis-test.signs */
const SIGNS = ["bb", "b", "", "#", "##"] as const;

/** @hime5 fumx.analyze-song.analysis-test.natural */
const NATURAL = 2;

/** @hime5 fumx.analyze-song.analysis-test.roots */
const ROOTS = [
  { step: 0, shift: 0 },
  { step: 0, shift: 1 },
  { step: 1, shift: -1 },
  { step: 1, shift: 0 },
  { step: 2, shift: -1 },
  { step: 2, shift: 0 },
  { step: 3, shift: 0 },
  { step: 3, shift: 1 },
  { step: 4, shift: -1 },
  { step: 4, shift: 0 },
  { step: 5, shift: -1 },
  { step: 5, shift: 0 },
  { step: 6, shift: -1 },
  { step: 6, shift: 0 },
] as const;

/** @hime5 fumx.analyze-song.analysis-test.interval */
interface Interval {
  readonly steps: number;
  readonly semitones: number;
}

/** @hime5 fumx.analyze-song.analysis-test.quality */
interface Quality {
  readonly symbol: string;
  readonly intervals: readonly Interval[];
  readonly isAmbiguous: boolean;
}

const stacked = (symbol: string, intervals: string, isAmbiguous: boolean): Quality => ({
  symbol,
  intervals: pipe(
    Str.split(intervals, " "),
    Arr.map((text) => {
      const [steps, semitones = ""] = Str.split(text, ":");
      return { steps: Number(steps), semitones: Number(semitones) };
    }),
  ),
  isAmbiguous,
});

const QUALITIES: readonly Quality[] = [
  stacked("M", "0:0 2:4 4:7", false),
  stacked("m", "0:0 2:3 4:7", false),
  stacked("dim", "0:0 2:3 4:6", false),
  stacked("aug", "0:0 2:4 4:8", false),
  stacked("7", "0:0 2:4 4:7 6:10", false),
  stacked("maj7", "0:0 2:4 4:7 6:11", false),
  stacked("mMaj7", "0:0 2:3 4:7 6:11", false),
  stacked("7b9", "0:0 2:4 4:7 6:10 8:13", false),
  stacked("sus4", "0:0 3:5 4:7", true),
  stacked("6", "0:0 2:4 4:7 5:9", true),
  stacked("m7", "0:0 2:3 4:7 6:10", true),
  stacked("m7b5", "0:0 2:3 4:6 6:10", true),
];

/** @hime5 fumx.analyze-song.analysis-test.stack */
interface Stack {
  readonly root: (typeof ROOTS)[number];
  readonly quality: Quality;
  readonly inversion: number;
  readonly isDoubled: boolean;
}

/** @hime5 fumx.analyze-song.analysis-test.chord-bar */
interface ChordBar {
  readonly divisions: number;
  readonly first: Stack;
  readonly second: Stack;
  readonly split: number;
  readonly isSilent: boolean;
  readonly isMuted: boolean;
}

/** @hime5 fumx.analyze-song.analysis-test.named */
interface Named {
  readonly symbol: string;
  readonly bass: string;
  readonly others: readonly string[];
}

const spelledAt = (root: Stack["root"], { steps, semitones }: Interval): string => {
  const from = LETTERS[root.step].semitones + root.shift;
  const place = root.step + steps;
  const target = Option.getOrThrow(Arr.get(LETTERS, place % LETTERS.length));
  const natural = target.semitones + OCTAVE * Math.floor(place / LETTERS.length);
  const sign = Option.getOrThrow(Arr.get(SIGNS, from + semitones - natural + NATURAL));
  return `${target.letter}${sign}`;
};

const namedOf = ({ root, quality, inversion, isDoubled }: Stack): Named => {
  const notes = pipe(
    quality.intervals,
    Arr.map((interval) => spelledAt(root, interval)),
  );
  const lowest = (inversion % notes.length) * Number(!quality.isAmbiguous);
  const [bass = "", ...others] = [...Arr.drop(notes, lowest), ...Arr.take(notes, lowest)];
  const name = `${notes[ROOT_NOTE] ?? ""}${quality.symbol}`;
  const slash = pipe(
    [`/${bass}`],
    Arr.filter(() => lowest > SILENT_PITCH),
  );
  const doubled = pipe(
    [bass],
    Arr.filter(() => isDoubled),
  );
  return { symbol: Arr.join([name, ...slash], ""), bass, others: [...others, ...doubled] };
};

const lengthText = (beats: number): string => `${String(beats)}/4`;

/** @hime5 fumx.analyze-song.analysis-test.part */
interface Part {
  readonly named: Named;
  readonly beats: number;
}

const partsOf = ({ first, second, split, isSilent }: ChordBar): readonly Part[] =>
  pipe(
    [
      { named: namedOf(first), beats: BEATS - split },
      { named: namedOf(second), beats: split },
    ],
    Arr.filter(({ beats }) => beats > NO_BEATS && !isSilent),
  );

const lineOf = (track: string, parts: readonly string[]): readonly string[] =>
  pipe(
    [`  ${track}: ${Arr.join(parts, ", ")}`],
    Arr.filter(() => parts.length > NO_PARTS),
  );

const atOctave =
  (octave: string) =>
  (note: string): string =>
    `${note}${octave}`;

const chordLines = (bar: ChordBar): string => {
  const parts = partsOf(bar);
  const low = pipe(
    parts,
    Arr.map(({ named, beats }) => `${named.bass}2 ${lengthText(beats)}`),
  );
  const high = pipe(
    parts,
    Arr.map(({ named, beats }) => {
      const notes = pipe(named.others, Arr.map(atOctave("4")), Arr.join(" "));
      return `[${notes}] ${lengthText(beats)}`;
    }),
  );
  const tune = pipe(
    ["D#5 1/4", "F6 3/4"],
    Arr.filter(() => parts.length > NO_PARTS),
  );
  const muted = pipe(
    ["C#1 1/1"],
    Arr.filter(() => bar.isMuted),
  );
  return Arr.join(
    [
      ...lineOf("bass", low),
      ...lineOf("keys", high),
      ...lineOf("lead", tune),
      ...lineOf("quiet", muted),
    ],
    "\n",
  );
};

/** @hime5 fumx.analyze-song.analysis-test.chord-span */
interface ChordSpan {
  readonly start: number;
  readonly end: number;
  readonly symbol: string;
}

const joined = (spans: readonly ChordSpan[]): readonly ChordSpan[] =>
  pipe(
    spans,
    Arr.filter((span, index) => {
      const before = Arr.get(spans, index - STEP_BACK);
      return !Option.exists(
        before,
        ({ end, symbol }) => end === span.start && symbol === span.symbol,
      );
    }),
    Arr.map((span) => {
      const later = pipe(
        spans,
        Arr.filter(({ start }) => start >= span.start),
      );
      const same = pipe(
        later,
        Arr.takeWhile(
          ({ symbol, start }, index) =>
            symbol === span.symbol &&
            pipe(
              Arr.get(later, index - STEP_BACK),
              Option.map(({ end }) => end),
              Option.getOrElse(() => start),
            ) === start,
        ),
      );
      const [last = span] = Arr.takeRight(same, LAST_SPAN);
      return { ...span, end: last.end };
    }),
  );

const chordSpans = (bars: readonly ChordBar[]): readonly ChordSpan[] =>
  pipe(
    bars,
    Arr.flatMap((bar, index) => {
      const [, spans] = Arr.mapAccum(
        partsOf(bar),
        index * BEATS * BEAT,
        (start, { named, beats }): [number, ChordSpan] => {
          const end = start + beats * BEAT;
          return [end, { start, end, symbol: named.symbol }];
        },
      );
      return spans;
    }),
    joined,
  );

const spelledIn = (bars: readonly ChordBar[]): readonly string[] =>
  pipe(
    bars,
    Arr.flatMap((bar) => {
      const parts = partsOf(bar);
      const low = pipe(
        parts,
        Arr.map(({ named }) => `${named.bass}2`),
      );
      const high = pipe(
        parts,
        Arr.flatMap(({ named }) => pipe(named.others, Arr.map(atOctave("4")))),
      );
      const tune = pipe(
        ["D#5", "F6"],
        Arr.filter(() => parts.length > NO_PARTS),
      );
      return [...low, ...high, ...tune];
    }),
  );

/** @hime5 fumx.analyze-song.analysis-test.stacks */
const stacks = record({
  root: constantFrom(...ROOTS),
  quality: constantFrom(...QUALITIES),
  inversion: integer({ min: 0, max: 4 }),
  isDoubled: boolean(),
});

/** @hime5 fumx.analyze-song.analysis-test.seldom */
const seldom = oneof({ arbitrary: constantFrom(false), weight: MOST.bars }, constantFrom(true));

/** @hime5 fumx.analyze-song.analysis-test.divisions */
const DIVISIONS = { quarters: 4, sixteenths: 16, narrow: 1024, narrowest: 2_016_000 };

/** @hime5 fumx.analyze-song.analysis-test.divisions-arbitrary */
const divisions = constantFrom(...Rec.values(DIVISIONS));

/** @hime5 fumx.analyze-song.analysis-test.chord-bars */
const chordBars = array(
  record({
    divisions,
    first: stacks,
    second: stacks,
    split: integer({ min: 0, max: 3 }),
    isSilent: seldom,
    isMuted: boolean(),
  }),
  { maxLength: MOST.bars },
);

/** @hime5 fumx.analyze-song.analysis-test.held-bars */
const heldBars = chordBars.chain((bars) => {
  const index = integer({ min: 0, max: Math.max(bars.length - STEP_BACK, NO_BARS) });
  const turns = record({ index, times: integer({ min: 1, max: 2 }) });
  return array(turns, { maxLength: MOST.bars }).map((order) =>
    pipe(
      order,
      Arr.flatMap((turn) => Arr.replicate(Arr.get(bars, turn.index), turn.times)),
      Arr.getSomes,
    ),
  );
});

oracleProperty({
  id: "fumx.analyze-song.chords",
  owns: ["src/analyze-song/chords.ts#chordsOf", "src/analyze-song/sounding.ts#soundingsOf"],
  law: {
    statement:
      "The bass and harmony parts that sound together are named as the chord their notes are spelled as, with the lowest note after a slash when it is not the root, for as long as the chord stays",
    authority: "libs/fumx/src/analyze-song/chords.ts#ChordSpanSchema",
    limits:
      "chords of the listed qualities that change on a quarter of a bar, which has 4 to 2,016,000 beats; those that two names fit stand on their root",
  },
  histories: {
    arbitrary: heldBars,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: [
      "a chord over another note",
      "a chord held over a bar line",
      "a silent bar",
      "a bar of millions of beats",
    ],
  },
  model: (bars) => ({ chords: chordSpans(bars), spelled: spelledIn(bars) }),
  reached: (bars, _trace, { chords }) =>
    statesOf({
      "a chord over another note": pipe(
        chords,
        Arr.some(({ symbol }) => Str.includes("/")(symbol)),
      ),
      "a chord held over a bar line": pipe(
        chords,
        Arr.some(
          ({ start, end }) =>
            Math.floor(start / (BEATS * BEAT)) < Math.ceil(end / (BEATS * BEAT)) - STEP_BACK,
        ),
      ),
      "a silent bar": pipe(
        bars,
        Arr.some(({ isSilent }) => isSilent),
      ),
      "a bar of millions of beats": pipe(
        bars,
        Arr.some((bar) => bar.divisions === DIVISIONS.narrowest),
      ),
    }),
  driver: (bars, observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const song = yield* songFrom(
          pipe(
            bars,
            Arr.map((bar) => ({ divisions: bar.divisions, lines: chordLines(bar) })),
          ),
        );
        const chords = pipe(
          analyze(song).chords,
          Arr.map(({ start, end, symbol }) => ({ start, end, symbol })),
        );
        const spelled = pipe(
          soundingsOf(song),
          Arr.map(({ spelling }) => spelling),
        );
        observe("analysis", { chords, spelled });
      }),
    ),
  check: (_bars, observations, expected) =>
    differs("analysis", "the parts are named as the chord they spell", observations, [
      { checkpoint: "analysis", value: expected },
    ]) ?? pass,
});

/** @hime5 fumx.analyze-song.analysis-test.mode */
interface Mode {
  readonly mode: string;
  readonly chords: readonly string[];
}

const MODES: readonly Mode[] = [
  { mode: "major", chords: ["0 4 7", "5 9 12", "7 11 14", "0 4 7"] },
  { mode: "major", chords: ["0 4 7", "2 5 9", "7 11 14", "0 4 7"] },
  { mode: "minor", chords: ["0 3 7", "5 8 12", "7 11 14", "0 3 7"] },
  { mode: "minor", chords: ["0 3 7", "8 12 15", "10 14 17", "0 3 7"] },
];

/** @hime5 fumx.analyze-song.analysis-test.pitches */
const PITCHES = Str.split("C C# D D# E F F# G G# A A# B", " ");

/** @hime5 fumx.analyze-song.analysis-test.sung-phrase */
interface Phrase {
  readonly tonic: number;
  readonly cadence: Mode;
  readonly isSilent: boolean;
}

const pitchAt = (midi: number): string => {
  const name = Option.getOrThrow(Arr.get(PITCHES, midi % OCTAVE));
  return `${name}${String(Math.floor(midi / OCTAVE))}`;
};

/** @hime5 fumx.analyze-song.analysis-test.lowest */
const LOWEST = 24;

const phraseLines = ({ tonic, cadence, isSilent }: Phrase): readonly string[] =>
  pipe(
    cadence.chords,
    Arr.map((chord) => {
      const notes = pipe(
        Str.split(chord, " "),
        Arr.map((semitones) => tonic + Number(semitones)),
      );
      const [root] = notes;
      const high = pipe(
        notes,
        Arr.map((note) => pitchAt(note + LOWEST + OCTAVE)),
        Arr.join(" "),
      );
      const lines = [`  bass: ${pitchAt(root + LOWEST)} 1/1`, `  keys: [${high}] 1/1`];
      return pipe(
        lines,
        Arr.filter(() => !isSilent),
        Arr.join("\n"),
      );
    }),
  );

/** @hime5 fumx.analyze-song.analysis-test.written */
interface Written {
  readonly phrases: readonly Phrase[];
  readonly trailing: number;
}

/** @hime5 fumx.analyze-song.analysis-test.key */
interface Key {
  readonly fromBar: number;
  readonly toBar: number;
  readonly tonic: number;
  readonly mode: string;
  readonly isNamed: boolean;
}

const phrase: Arbitrary<Phrase> = record({
  tonic: integer({ min: 0, max: 11 }),
  cadence: constantFrom(...MODES),
  isSilent: seldom,
});

/** @hime5 fumx.analyze-song.analysis-test.following */
const following = array(record({ own: phrase, isSameKey: boolean() }), {
  maxLength: MOST.phrases,
});

const written: Arbitrary<Written> = record({
  first: phrase,
  following,
  trailing: integer({ min: 0, max: 3 }),
}).map(({ first, following: later, trailing }) => ({
  phrases: [
    first,
    ...pipe(
      later,
      Arr.map(({ own, isSameKey }) => {
        if (isSameKey) {
          return { ...first, isSilent: own.isSilent };
        }
        return own;
      }),
    ),
  ],
  trailing,
}));

const keysOf = ({ phrases }: Written): readonly Key[] =>
  pipe(
    phrases,
    Arr.map((four, index) => ({ ...four, index })),
    Arr.filter(({ isSilent }) => !isSilent),
    Arr.map(({ tonic, cadence, index }) => ({
      fromBar: index * PHRASE + OPENING_BAR,
      toBar: (index + NEXT_PHRASE) * PHRASE,
      tonic,
      mode: cadence.mode,
      isNamed: true,
    })),
  );

const changesKey = (song: Written): boolean =>
  pipe(
    keysOf(song),
    Arr.map(({ tonic, mode }) => `${String(tonic)} ${mode}`),
    Arr.dedupe,
  ).length > LONE_KEY;

oracleProperty({
  id: "fumx.analyze-song.keys",
  owns: ["src/analyze-song/keys.ts#keyIn"],
  law: {
    statement:
      "Each four bars that end a cadence on a tonic are in the key of that tonic and mode, four bars without notes are in no key, and a song of one key is in it as a whole",
    authority: "libs/fumx/src/analyze-song/keys.ts#KeySpanSchema",
    limits: "two cadences of each mode, one chord to a bar",
  },
  histories: {
    arbitrary: written,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["a phrase without notes", "a song that changes key", "a song of one key"],
  },
  model: (song): Readonly<Record<string, readonly Key[]>> => {
    const keys = keysOf(song);
    const whole = pipe(
      Arr.take(keys, LONE_KEY),
      Arr.filter(() => !changesKey(song)),
      Arr.map((key) => ({
        ...key,
        fromBar: OPENING_BAR,
        toBar: song.phrases.length * PHRASE + song.trailing,
      })),
    );
    return { keys, whole };
  },
  reached: (song) =>
    statesOf({
      "a phrase without notes": pipe(
        song.phrases,
        Arr.some(({ isSilent }) => isSilent),
      ),
      "a song that changes key": changesKey(song),
      "a song of one key": !changesKey(song) && keysOf(song).length > LONE_KEY,
    }),
  driver: (song, observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const empty = pipe(
          Arr.replicate("", song.trailing),
          Arr.filter(() => song.trailing > NO_BEATS),
        );
        const bars = [...pipe(song.phrases, Arr.flatMap(phraseLines)), ...empty];
        const sung = yield* songFrom(pipe(bars, Arr.map(inFour)));
        const { key, keys } = analyze(sung);
        const plain = Arr.map(({ fromBar, toBar, tonic, pitchClass, mode }: KeySpan) => ({
          fromBar,
          toBar,
          tonic: pitchClass,
          mode,
          isNamed: TonalNote.chroma(tonic) === pitchClass,
        }));
        const whole = pipe(
          Option.toArray(key),
          Arr.filter(() => !changesKey(song)),
        );
        observe("keys", { keys: plain(keys), whole: plain(whole) });
      }),
    ),
  check: (_song, observations, expected) =>
    differs("keys", "a phrase is in the key of its cadence", observations, [
      { checkpoint: "keys", value: expected },
    ]) ?? pass,
});

/** @hime5 fumx.analyze-song.analysis-test.patterns */
const PATTERNS: Readonly<Record<string, string>> = {
  silent: "",
  "one note": "  keys: C4 1/1",
  "two notes": "  keys: C4 1/2, C4 1/2",
  "a longer note": "  keys: C4 3/4, rest 1/4",
  "a later note": "  keys: rest 1/4, C4 3/4",
  "another pitch": "  keys: D4 1/1",
  "another track": "  bass: C4 1/1",
  "a note and a hit": "  keys: C4 1/1\n  drums: kick 1/1",
  "a hit and a note": "  drums: kick 1/1\n  keys: C4 1/1",
  "another voice": "  drums: snare 1/1",
  "a slice": "  loop: break.slice(0) 1/1",
  "another slice": "  loop: break.slice(1) 1/1",
};

/** @hime5 fumx.analyze-song.analysis-test.same */
const SAME: Readonly<Record<string, string>> = { "a hit and a note": "a note and a hit" };

const soundOf = (name: string): string => Option.getOrElse(Rec.get(SAME, name), () => name);

oracleProperty({
  id: "fumx.analyze-song.repeats",
  owns: ["src/analyze-song/repeats.ts#repeatsOf"],
  law: {
    statement:
      "The bars that play the same as the bar before them, in any order of lines, form runs that start at the bar they repeat, and bars without sound repeat nothing",
    authority: "libs/fumx/src/analyze-song/repeats.ts",
    limits: "bars of one meter",
  },
  histories: {
    arbitrary: subarray(Rec.keys(PATTERNS), { minLength: FEWEST_PATTERNS, maxLength: BEATS }).chain(
      (names) => array(constantFrom(...names), { maxLength: MOST.repeats }),
    ),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["a song without bars", "a run of three bars", "a run of silent bars"],
  },
  model: (names) => {
    const sounds = pipe(names, Arr.map(soundOf));
    const repeats = pipe(
      sounds,
      Arr.map((sound, index) => ({
        sound,
        fromBar: index + OPENING_BAR,
        toBar:
          index +
          pipe(
            Arr.drop(sounds, index),
            Arr.takeWhile((one) => one === sound),
          ).length,
      })),
      Arr.filter(
        ({ sound, fromBar, toBar }) =>
          sound !== "silent" &&
          toBar > fromBar &&
          !Option.contains(sound)(Arr.get(sounds, fromBar - STEP_BACK - STEP_BACK)),
      ),
      Arr.map(({ fromBar, toBar }) => ({ fromBar, toBar })),
    );
    return { bars: names.length, repeats };
  },
  reached: (names, _trace, { repeats }) =>
    statesOf({
      "a song without bars": names.length === NO_BARS,
      "a run of three bars": pipe(
        repeats,
        Arr.some(({ fromBar, toBar }) => toBar - fromBar > LONE_KEY),
      ),
      "a run of silent bars": Str.includes("silent silent")(Arr.join(names, " ")),
    }),
  driver: (names, observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const lines = pipe(
          names,
          Arr.map((name) =>
            pipe(
              Rec.get(PATTERNS, name),
              Option.getOrElse(() => ""),
              inFour,
            ),
          ),
        );
        const played = yield* songFrom(lines);
        const { bars, repeats } = analyze(played);
        observe("repeats", { bars, repeats });
      }),
    ),
  check: (_names, observations, expected) =>
    differs("repeats", "each run of equal bars is found once", observations, [
      { checkpoint: "repeats", value: expected },
    ]) ?? pass,
});

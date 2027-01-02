import { chordsOf, keyIn, readSong, soundingsOf, ticksPerWhole } from "@r_masseater/fumx/song";
import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import {
  Array as Arr,
  Effect,
  Number as Num,
  Option,
  Order,
  Predicate,
  Record as Rec,
  Schema,
  String as Str,
  Struct,
  pipe,
} from "effect";
import { array, constantFrom, integer, oneof, record, uniqueArray } from "fast-check";
import type { Arbitrary } from "fast-check";
import { Chord, Note as TonalNote } from "tonal";

import type { FumxSettings, RuleEntry } from "#/settings-types.ts";
import type { Report, Rule, Song } from "#/song-types.ts";

import { COMMON_CHORDS, LOWEST_NOTES } from "./chords.test.fixture.ts";
import { bachTable } from "./habits.ts";
import { bach, classical, harmony, pop, progressions, styleRules } from "./index.ts";

type RuleOptions = Exclude<RuleEntry, string>[1];

/** @hime5 fumx-rules.index-test.path */
const PATH = "/song.fumx";

/** @hime5 fumx-rules.index-test.roles */
const ROLES: Readonly<Record<string, string>> = {
  lead: "melody",
  counter: "countermelody",
  pad: "harmony",
  organ: "harmony",
  low: "bass",
  kit: "drums",
};

/** @hime5 fumx-rules.index-test.header */
const HEADER: readonly string[] = [
  'song "test"',
  'instrument keys sample "keys.flac" root C4',
  ...pipe(
    Rec.toEntries(ROLES),
    Arr.map(([track, role]) => `track ${track} instrument keys role ${role}`),
  ),
  "track free instrument keys",
];

/** @hime5 fumx-rules.index-test.runs */
const RUNS = 100;

/** @hime5 fumx-rules.index-test.song-start */
const SONG_START = 0;

/** @hime5 fumx-rules.index-test.unseen */
const UNSEEN = 0;

/** @hime5 fumx-rules.index-test.same-pitch */
const SAME_PITCH = 0;

/** @hime5 fumx-rules.index-test.same-class */
const SAME_CLASS = 0;

/** @hime5 fumx-rules.index-test.opening-token */
const OPENING_TOKEN = 0;

/** @hime5 fumx-rules.index-test.on-the-beat */
const ON_THE_BEAT = 0;

/** @hime5 fumx-rules.index-test.no-voices */
const NO_VOICES = 0;

/** @hime5 fumx-rules.index-test.no-steps */
const NO_STEPS = 0;

/** @hime5 fumx-rules.index-test.no-length */
const NO_LENGTH = 0;

/** @hime5 fumx-rules.index-test.lowest-step */
const LOWEST_STEP = 0;

/** @hime5 fumx-rules.index-test.lowest-class */
const LOWEST_CLASS = 0;

/** @hime5 fumx-rules.index-test.letter-start */
const LETTER_START = 0;

/** @hime5 fumx-rules.index-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx-rules.index-test.unison-classes */
const UNISON_CLASSES = 1;

/** @hime5 fumx-rules.index-test.step-back */
const STEP_BACK = 1;

/** @hime5 fumx-rules.index-test.step-ahead */
const STEP_AHEAD = 1;

/** @hime5 fumx-rules.index-test.steady-tempos */
const STEADY_TEMPOS = 1;

/** @hime5 fumx-rules.index-test.shortest-context */
const SHORTEST_CONTEXT = 1;

/** @hime5 fumx-rules.index-test.semitone */
const SEMITONE = 1;

/** @hime5 fumx-rules.index-test.one-voice */
const ONE_VOICE = 1;

/** @hime5 fumx-rules.index-test.octave-length */
const OCTAVE_LENGTH = 1;

/** @hime5 fumx-rules.index-test.octaves-below-zero */
const OCTAVES_BELOW_ZERO = 1;

/** @hime5 fumx-rules.index-test.letter-length */
const LETTER_LENGTH = 1;

/** @hime5 fumx-rules.index-test.first-place */
const FIRST_PLACE = 1;

/** @hime5 fumx-rules.index-test.fewest-parts */
const FEWEST_PARTS = 1;

/** @hime5 fumx-rules.index-test.closest-match */
const CLOSEST_MATCH = 1;

/** @hime5 fumx-rules.index-test.chord-a-bar */
const CHORD_A_BAR = 1;

/** @hime5 fumx-rules.index-test.bracket-length */
const BRACKET_LENGTH = 1;

/** @hime5 fumx-rules.index-test.halves */
const HALVES = 2;

/** @hime5 fumx-rules.index-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx-rules.index-test.whole */
const WHOLE = 32;

/** @hime5 fumx-rules.index-test.lengths */
const LENGTHS = {
  thirtySecond: 1,
  sixteenth: 2,
  dottedSixteenth: 3,
  eighth: 4,
  quarter: 8,
  dottedQuarter: 12,
  half: 16,
  whole: 32,
};

/** @hime5 fumx-rules.index-test.meters */
const METERS: Readonly<Record<string, number>> = { "4/4": 32, "3/4": 24, "6/8": 24 };

/** @hime5 fumx-rules.index-test.strong-beats */
const STRONG_BEATS: Readonly<Record<string, number>> = { "4/4": 16, "3/4": 24, "6/8": 12 };

/** @hime5 fumx-rules.index-test.tempos */
const TEMPOS = { slow: 60, middle: 90, fast: 120 };

/** @hime5 fumx-rules.index-test.tempo-product */
const TEMPO_PRODUCT = 360;

/** @hime5 fumx-rules.index-test.weight-per-second */
const WEIGHT_PER_SECOND = 48;

/** @hime5 fumx-rules.index-test.digits */
const DIGITS = 1;

/** @hime5 fumx-rules.index-test.steps */
const STEPS = "C D EF G A B";

/** @hime5 fumx-rules.index-test.signs */
const SIGNS: readonly string[] = ["", "#", "b"];

/** @hime5 fumx-rules.index-test.pitch-classes */
const PITCH_CLASSES = Str.split("C C# D Eb E F F# G Ab A Bb B", " ");

/** @hime5 fumx-rules.index-test.octave */
const OCTAVE = 12;

/** @hime5 fumx-rules.index-test.registers */
const REGISTERS: Readonly<Record<string, string>> = {
  low: "12",
  middle: "23",
  high: "34",
  wide: "12345",
};

/** @hime5 fumx-rules.index-test.most */
const MOST = { notes: 4, items: 5, parts: 4, bars: 3, tempos: 2, phrases: 3 };

/** @hime5 fumx-rules.index-test.limits-given */
const LIMITS_GIVEN = { none: 0, one: 1, third: 3, fourth: 4, fifth: 7, octave: 12 };

/** @hime5 fumx-rules.index-test.seconds */
const SECONDS = { short: 1.5, phrase: 4, long: 8 };

/** @hime5 fumx-rules.index-test.rests */
const RESTS = { breath: 0.15, half: 0.5 };

const RANGES: Readonly<Record<string, Range>> = {
  melody: ["C3", "C6"],
  countermelody: ["C3", "C6"],
  bass: ["E1", "C4"],
};

const GIVEN_RANGES: readonly Range[] = [
  ["A2", "E4"],
  ["C2", "C2"],
  ["Bb1", "F#5"],
];

/** @hime5 fumx-rules.index-test.cluster-floor */
const CLUSTER_FLOOR = "B3";

/** @hime5 fumx-rules.index-test.low-mids */
const LOW_MIDS = { floor: "A2", ceiling: "B3" };

/** @hime5 fumx-rules.index-test.low-mid-floors */
const LOW_MID_FLOORS: Readonly<Record<string, string>> = { low: "E2" };

/** @hime5 fumx-rules.index-test.clashes */
const CLASHES: Readonly<Record<string, string>> = { "1": "minor 2nd", "13": "minor 9th" };

/** @hime5 fumx-rules.index-test.dominant */
const DOMINANT = { third: 4, seventh: 10 };

/** @hime5 fumx-rules.index-test.chord-voices */
const CHORD_VOICES = 3;

/** @hime5 fumx-rules.index-test.nearby */
const NEARBY = 48;

/** @hime5 fumx-rules.index-test.scales */
const SCALES: Readonly<Record<string, string>> = {
  major: "x.x.xx.x.x.x",
  minor: "x.xx.x.xxxxx",
};

/** @hime5 fumx-rules.index-test.held */
const HELD = "x";

/** @hime5 fumx-rules.index-test.whole-step */
const WHOLE_STEP = 2;

/** @hime5 fumx-rules.index-test.perfects */
const PERFECTS: Readonly<Record<string, string>> = { "0": "octaves", "7": "fifths" };

/** @hime5 fumx-rules.index-test.dissonances */
const DISSONANCES = ".xx..xx...xx";

/** @hime5 fumx-rules.index-test.major-tonic */
const MAJOR_TONIC: Readonly<Record<string, number>> = { major: 0, minor: 3 };

/** @hime5 fumx-rules.index-test.degrees */
const DEGREES = Str.split("I bII II bIII III IV #IV V bVI VI bVII VII", " ");

/** @hime5 fumx-rules.index-test.sevenths */
const SEVENTHS: Readonly<Record<string, string>> = {
  "dominant seventh": "7",
  "major seventh": "M7",
  "minor seventh": "m7",
  "half-diminished": "m7b5",
  "diminished seventh": "dim7",
};

/** @hime5 fumx-rules.index-test.triads */
const TRIADS: Readonly<Record<string, string>> = {
  Major: "",
  Minor: "m",
  Diminished: "dim",
  Augmented: "aug",
};

/** @hime5 fumx-rules.index-test.progressions */
const PROGRESSIONS: Readonly<Record<string, string>> = {
  "丸サ進行 (Just the Two of Us)": "IVM7 III7 VIm7",
  王道進行: "IV V IIIm VIm",
  小室進行: "VIm IV V I",
  カノン進行: "I V VIm IIIm IV I IV V",
  "ii–V–I": "IIm V I",
  "Andalusian cadence": "VIm V IV III",
};

/** @hime5 fumx-rules.index-test.chords */
const CHORDS = [
  { token: "I", step: 0, shape: COMMON_CHORDS["major"] },
  { token: "IM7", step: 0, shape: COMMON_CHORDS["majorSeventh"] },
  { token: "IIm", step: 2, shape: COMMON_CHORDS["minor"] },
  { token: "IIm7", step: 2, shape: COMMON_CHORDS["minorSeventh"] },
  { token: "IIIm", step: 4, shape: COMMON_CHORDS["minor"] },
  { token: "III", step: 4, shape: COMMON_CHORDS["major"] },
  { token: "III7", step: 4, shape: COMMON_CHORDS["dominantSeventh"] },
  { token: "IV", step: 5, shape: COMMON_CHORDS["major"] },
  { token: "IVM7", step: 5, shape: COMMON_CHORDS["majorSeventh"] },
  { token: "IVsus4", step: 5, shape: COMMON_CHORDS["suspendedFourth"] },
  { token: "V", step: 7, shape: COMMON_CHORDS["major"] },
  { token: "V7", step: 7, shape: COMMON_CHORDS["dominantSeventh"] },
  { token: "VIm", step: 9, shape: COMMON_CHORDS["minor"] },
  { token: "VIm7", step: 9, shape: COMMON_CHORDS["minorSeventh"] },
  { token: "VIIm7b5", step: 11, shape: COMMON_CHORDS["halfDiminished"] },
  { token: "VIIdim", step: 11, shape: COMMON_CHORDS["diminished"] },
];

/** @hime5 fumx-rules.index-test.table-schema */
const TableSchema = Schema.Struct({
  name: Schema.String,
  order: Schema.Int,
  transitions: Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Int)),
});

type Table = typeof TableSchema.Type;

type Counts = Table["transitions"][string];

/** @hime5 fumx-rules.index-test.table-limits */
const TABLE_LIMITS = { share: 0.2, seen: 5 };

/** @hime5 fumx-rules.index-test.suggestions */
const SUGGESTIONS = 3;

/** @hime5 fumx-rules.index-test.percent */
const PERCENT = 100;

/** @hime5 fumx-rules.index-test.style-name */
const STYLE_NAME = "my songs";

/** @hime5 fumx-rules.index-test.habit-texts */
const HABIT_TEXTS = {
  keep: `${STYLE_NAME} keeps CHANGE here`,
  fix: `CHANGE is a habit ${STYLE_NAME} is fixing`,
  suggest: `CHANGE would fit ${STYLE_NAME} here`,
};

/** @hime5 fumx-rules.index-test.habits */
const HABITS = [
  { context: "I", next: "IV", kind: "keep", aim: "softer turns", reason: "warm" },
  { context: "IV V", next: "IIIm", kind: "keep", aim: "longer turns" },
  { context: "IV", next: "V", kind: "fix", aim: "fewer cadences" },
  { context: "V", next: "VIm", kind: "suggest", aim: "deceptive turns" },
] as const;

/** @hime5 fumx-rules.index-test.range */
type Range = readonly [string, string];

/** @hime5 fumx-rules.index-test.planned-notes */
interface PlannedNotes {
  readonly pitches: readonly string[];
  readonly length: number;
}

/** @hime5 fumx-rules.index-test.part */
interface Part {
  readonly track: string;
  readonly items: readonly PlannedNotes[];
}

/** @hime5 fumx-rules.index-test.bar */
interface Bar {
  readonly meter: string;
  readonly tempos: readonly number[];
  readonly section: string;
  readonly parts: readonly Part[];
}

/** @hime5 fumx-rules.index-test.limits */
interface Limits {
  readonly within: number;
  readonly crowd: number;
  readonly voices: number;
  readonly leap: number;
  readonly seconds: number;
  readonly rest: number;
  readonly ranges: Readonly<Record<string, Range>>;
}

/** @hime5 fumx-rules.index-test.plan */
interface Plan {
  readonly bars: readonly Bar[];
  readonly limits: Limits;
}

/** @hime5 fumx-rules.index-test.move */
interface Move {
  readonly bass: number;
  readonly above: number;
  readonly length: number;
}

/** @hime5 fumx-rules.index-test.written */
interface Written extends Plan {
  readonly moves: readonly Move[];
}

/** @hime5 fumx-rules.index-test.place */
interface Place {
  readonly bar: number;
  readonly barStart: number;
  readonly meter: string;
  readonly line: number;
  readonly column: number;
  readonly start: number;
}

/** @hime5 fumx-rules.index-test.note */
interface Note extends Place {
  readonly track: string;
  readonly name: string;
  readonly midi: number;
  readonly end: number;
}

/** @hime5 fumx-rules.index-test.finding */
interface Finding {
  readonly key: string;
  readonly at: Note;
  readonly message: string;
}

/** @hime5 fumx-rules.index-test.findings */
type Findings = Readonly<Record<string, readonly string[]>>;

/** @hime5 fumx-rules.index-test.phrases */
interface Phrases {
  readonly tonic: string;
  readonly phrases: readonly string[];
  readonly perBar: number;
}

/** @hime5 fumx-rules.index-test.step */
interface Step {
  readonly token: string;
  readonly bar: number;
  readonly at: Note;
}

/** @hime5 fumx-rules.index-test.change */
interface Change extends Step {
  readonly index: number;
  readonly context: string;
}

/** @hime5 fumx-rules.index-test.facts-schema */
const FactsSchema = Schema.Struct({
  keys: Schema.Array(
    Schema.Struct({
      fromBar: Schema.Int,
      toBar: Schema.Int,
      tonic: Schema.String,
      pitchClass: Schema.Int,
      mode: Schema.String,
    }),
  ),
  chords: Schema.Array(
    Schema.Struct({
      bar: Schema.Int,
      start: Schema.Finite,
      root: Schema.Int,
      type: Schema.String,
      quality: Schema.String,
    }),
  ),
});

type Facts = typeof FactsSchema.Type;

type Key = Facts["keys"][number];

const midiOf = (name: string): number => {
  const step = Str.indexOf(Str.slice(LETTER_START, LETTER_LENGTH)(name))(STEPS);
  const octave = Number(Str.slice(-OCTAVE_LENGTH)(name)) + OCTAVES_BELOW_ZERO;
  const shift = Number(Str.includes("#")(name)) - Number(Str.includes("b")(name));
  return octave * OCTAVE + Option.getOrElse(step, () => LOWEST_STEP) + shift;
};

const classFrom =
  (root: number) =>
  (midi: number): number =>
    (midi - root + OCTAVE * OCTAVE) % OCTAVE;

const lengthOf = (meter: string): number => METERS[meter] ?? WHOLE;

const runsOf = <Value>(
  values: readonly Value[],
  breaks: (previous: Value, next: Value) => boolean,
): readonly (readonly Value[])[] => {
  const starts = pipe(
    Arr.fromIterable(values.keys()),
    Arr.filter((index) =>
      pipe(
        Option.all([Arr.get(values, index - STEP_BACK), Arr.get(values, index)]),
        Option.match({ onNone: () => true, onSome: ([previous, next]) => breaks(previous, next) }),
      ),
    ),
  );
  return pipe(
    starts,
    Arr.map((from, index) => values.slice(from, starts[index + STEP_AHEAD])),
  );
};

const clippedTo = (whole: number, items: readonly PlannedNotes[]): readonly PlannedNotes[] => {
  const [used, kept] = Arr.mapAccum(items, SONG_START, (start, item) => {
    const length = Math.min(item.length, whole - start);
    return [start + length, { ...item, length }];
  });
  return pipe(
    Arr.append(kept, { pitches: [], length: whole - used }),
    Arr.filter((item) => item.length > NO_LENGTH),
  );
};

const headOf = (pitches: readonly string[]): string => {
  if (Arr.isReadonlyArrayEmpty(pitches)) {
    return "rest";
  }
  return `[${Arr.join(pitches, " ")}]`;
};

const textOf = ({ pitches, length }: PlannedNotes): string =>
  `${headOf(pitches)} ${String(length)}/${String(WHOLE)}`;

const notesOf = (track: string, item: PlannedNotes, place: Place): readonly Note[] => {
  const [, notes] = Arr.mapAccum(item.pitches, place.column + BRACKET_LENGTH, (column, name) => [
    column + name.length + BRACKET_LENGTH,
    { ...place, track, name, midi: midiOf(name), column, end: place.start + item.length },
  ]);
  return notes;
};

const writtenPart = ({ track, items }: Part, place: Place): readonly [string, readonly Note[]] => {
  const kept = clippedTo(lengthOf(place.meter), items);
  const prefix = `  ${track}: `;
  const first = { ...place, column: prefix.length + BRACKET_LENGTH };
  const [, notes] = Arr.mapAccum(kept, first, (at, item) => [
    { ...at, column: at.column + textOf(item).length + ", ".length, start: at.start + item.length },
    notesOf(track, item, at),
  ]);
  const texts = pipe(kept, Arr.map(textOf));
  return [`${prefix}${Arr.join(texts, ", ")}`, Arr.flatten(notes)];
};

const openingOf = ({ meter, tempos, section }: Bar): readonly string[] => {
  const named = pipe(
    Option.liftPredicate(section, Str.isNonEmpty),
    Option.match({ onNone: () => "", onSome: (name) => ` section ${name}` }),
  );
  const [first] = tempos;
  if (tempos.length === STEADY_TEMPOS) {
    return [`bar meter ${meter} tempo ${String(first)}bpm${named} {`];
  }
  const length = String(lengthOf(meter) / tempos.length);
  const steps = pipe(
    tempos,
    Arr.map((bpm) => `${String(bpm)}bpm ${length}/${String(WHOLE)}`),
  );
  return [`bar meter ${meter}${named} {`, `  tempo: ${Arr.join(steps, ", ")}`];
};

const scoreOf = (bars: readonly Bar[]): readonly [string, readonly Note[]] => {
  const first = { line: HEADER.length + FIRST_PLACE, start: SONG_START };
  const [, written] = Arr.mapAccum(bars, first, ({ line, start }, bar, index) => {
    const opening = openingOf(bar);
    const place = {
      bar: index + FIRST_PLACE,
      barStart: start,
      meter: bar.meter,
      column: FIRST_PLACE,
      start,
    };
    const parts = pipe(
      bar.parts,
      Arr.map((part, offset) =>
        writtenPart(part, { ...place, line: line + opening.length + offset }),
      ),
    );
    const [texts, notes] = Arr.unzip(parts);
    const lines = [...opening, ...texts, "}"];
    return [
      { line: line + lines.length, start: start + lengthOf(bar.meter) },
      [lines, Arr.flatten(notes)] as const,
    ];
  });
  const [lines, notes] = Arr.unzip(written);
  return [Arr.join([...HEADER, ...Arr.flatten(lines), ""], "\n"), Arr.flatten(notes)];
};

const secondsIn = (bars: readonly Bar[]): ((from: number, to: number) => number) => {
  const weights = pipe(
    bars,
    Arr.flatMap(({ meter, tempos }) =>
      pipe(
        tempos,
        Arr.flatMap((bpm) => Arr.replicate(TEMPO_PRODUCT / bpm, lengthOf(meter) / tempos.length)),
      ),
    ),
  );
  return (from, to) => Num.sumAll(weights.slice(from, Math.max(from, to))) / WEIGHT_PER_SECOND;
};

const playedBy =
  (...tracks: readonly string[]) =>
  (note: Note): boolean =>
    Arr.contains(tracks, note.track);

/** @hime5 fumx-rules.index-test.melodic */
const MELODIC: readonly string[] = ["lead", "counter"];

/** @hime5 fumx-rules.index-test.chordal */
const CHORDAL: readonly string[] = ["pad", "organ"];

const isPitched = (note: Note): boolean => !playedBy("kit")(note);

const soundsAt =
  (at: number) =>
  (note: Note): boolean =>
    note.start <= at && at < note.end;

const byStart = Order.mapInput(Order.Number, (note: Note) => note.start);

const byPitch = Order.mapInput(Order.Number, (note: Note) => note.midi);

const highestOf = (notes: readonly Note[]): Option.Option<Note> =>
  Arr.head(Arr.sort(notes, Order.flip(byPitch)));

const lowestOf = (notes: readonly Note[]): Option.Option<Note> =>
  Arr.head(Arr.sort(notes, byPitch));

const onsetsOf = (notes: readonly Note[]): readonly (readonly Note[])[] =>
  runsOf(Arr.sort(notes, byStart), (previous, next) => previous.start !== next.start);

const topLineOf = (notes: readonly Note[]): readonly Note[] =>
  pipe(onsetsOf(notes), Arr.map(highestOf), Arr.getSomes);

const followed = <Value>(values: readonly Value[]): readonly (readonly [Value, Value])[] =>
  Arr.zip(values, Arr.drop(values, STEP_AHEAD));

const pairsOf = (notes: readonly Note[]): readonly (readonly [Note, Note])[] => {
  const ordered = Arr.sort(notes, byStart);
  return pipe(
    ordered,
    Arr.flatMap((later, index) =>
      pipe(
        Arr.take(ordered, index),
        Arr.filter(({ end }) => Math.min(end, later.end) - later.start >= LENGTHS.sixteenth),
        Arr.map((earlier): readonly [Note, Note] => [earlier, later]),
      ),
    ),
  );
};

const isFlatNinth = (notes: readonly Note[], bottom: Note, top: Note): boolean => {
  const steps = pipe(
    notes,
    Arr.filter(soundsAt(top.start)),
    Arr.map(({ midi }) => classFrom(bottom.midi)(midi)),
  );
  return (
    playedBy("low")(bottom) &&
    top.midi - bottom.midi > OCTAVE &&
    Arr.contains(steps, DOMINANT.third) &&
    Arr.contains(steps, DOMINANT.seventh)
  );
};

const isCluster = (bottom: Note, top: Note): boolean =>
  bottom.track === top.track &&
  top.midi - bottom.midi === SEMITONE &&
  bottom.midi >= midiOf(CLUSTER_FLOOR);

const clashesIn = (all: readonly Note[]): readonly Finding[] => {
  const notes = pipe(all, Arr.filter(isPitched));
  return pipe(
    pairsOf(notes),
    Arr.flatMap(([earlier, later]) => {
      const bottom = Order.min(byPitch)(earlier, later);
      const top = Order.max(byPitch)(earlier, later);
      return pipe(
        Rec.get(CLASHES, String(top.midi - bottom.midi)),
        Option.filter(() => !isCluster(bottom, top) && !isFlatNinth(notes, bottom, top)),
        Option.map((name) => ({
          key: `${String(later.line)}:${String(bottom.midi)}:${String(top.midi)}`,
          at: later,
          message: `${top.name} (${top.track}) and ${bottom.name} (${bottom.track}) clash a ${name} apart`,
        })),
        Option.toArray,
      );
    }),
  );
};

const lowIntervalsIn = (all: readonly Note[]): readonly Finding[] =>
  pipe(
    all,
    Arr.filter(isPitched),
    pairsOf,
    Arr.flatMap(([earlier, later]) => {
      const low = Math.min(earlier.midi, later.midi);
      const gap = String(Math.abs(earlier.midi - later.midi));
      return pipe(
        Rec.get(LOWEST_NOTES, gap),
        Option.filter((limit) => low < midiOf(limit)),
        Option.map((limit) => ({
          key: `${String(later.line)}:${String(low)}:${gap}`,
          at: later,
          message: `${gap} semitones between ${earlier.name} (${earlier.track}) and ${later.name} (${later.track}) is below its limit ${limit}`,
        })),
        Option.toArray,
      );
    }),
  );

const isLowMid = (note: Note): boolean => {
  const floor = Option.getOrElse(Rec.get(LOW_MID_FLOORS, note.track), () => LOW_MIDS.floor);
  return isPitched(note) && note.midi >= midiOf(floor) && note.midi <= midiOf(LOW_MIDS.ceiling);
};

const crowdAt =
  (notes: readonly Note[], bar: string, max: number) =>
  (at: number): Option.Option<Finding> => {
    const crowd = pipe(
      notes,
      Arr.filter((note) => isLowMid(note) && soundsAt(at)(note)),
      Arr.dedupeWith((one, other) => one.track === other.track && one.midi === other.midi),
    );
    const names = pipe(
      crowd,
      Arr.map(({ name }) => name),
      Arr.join(", "),
    );
    return pipe(
      Arr.head(crowd),
      Option.filter(() => crowd.length > max),
      Option.map((first) => ({
        key: bar,
        at: first,
        message: `${String(crowd.length)} notes crowd the low mids in bar ${bar}: ${names}`,
      })),
    );
  };

const crowdsIn = ({ bars, limits }: Plan, notes: readonly Note[]): readonly Finding[] => {
  const [, found] = Arr.mapAccum(bars, SONG_START, (start, { meter }, index) => {
    const length = lengthOf(meter);
    const steps = Arr.makeBy(length / LENGTHS.sixteenth, (step) => step * LENGTHS.sixteenth);
    const crowded = crowdAt(notes, String(index + FIRST_PLACE), limits.crowd);
    return [
      start + length,
      pipe(
        steps,
        Arr.map((step) => crowded(start + step)),
        Arr.getSomes,
      ),
    ];
  });
  return Arr.flatten(found);
};

const placementOf = (room: number, within: number): Option.Option<string> => {
  if (room < NO_LENGTH) {
    return Option.some("above");
  }
  return Option.liftPredicate("just below", () => room > NO_LENGTH && room <= within);
};

const coveringIn =
  (within: number) =>
  (pair: readonly [Note, Note]): Option.Option<Finding> =>
    Option.gen(function* covering() {
      const melody = yield* Arr.findFirst(pair, playedBy("lead"));
      const chord = yield* Arr.findFirst(pair, playedBy(...CHORDAL));
      const where = yield* placementOf(melody.midi - chord.midi, within);
      return {
        key: `${String(chord.line)}:${String(chord.column)}`,
        at: chord,
        message: `${chord.name} in ${chord.track} sits ${where} the melody note ${melody.name}`,
      };
    });

/** @hime5 fumx-rules.index-test.voicing */
type Voicing = readonly number[];

const doublingsOf = (pitches: Voicing, extra: number): readonly Voicing[] => {
  if (extra === NO_VOICES) {
    return [[]];
  }
  return pipe(
    pitches,
    Arr.flatMap((pitch, index) =>
      pipe(
        doublingsOf(Arr.drop(pitches, index), extra - ONE_VOICE),
        Arr.map((others): Voicing => [pitch, ...others]),
      ),
    ),
  );
};

const voicingsOf = (notes: readonly Note[], voices: number): readonly Voicing[] => {
  const pitches = Arr.sort(
    pipe(
      notes,
      Arr.map(({ midi }) => midi),
    ),
    Order.Number,
  );
  return pipe(
    doublingsOf(pitches, Math.max(NO_VOICES, voices - pitches.length)),
    Arr.map((doubled) => Arr.sort([...pitches, ...doubled], Order.Number)),
  );
};

const movesOf = (from: readonly Note[], to: readonly Note[]): Voicing =>
  pipe(
    Arr.cartesianWith(
      voicingsOf(from, to.length),
      voicingsOf(to, from.length),
      (one, other): Voicing => Arr.zipWith(one, other, (start, end) => Math.abs(end - start)),
    ),
    Arr.sortWith(Num.sumAll, Order.Number),
    Arr.head,
    Option.getOrElse((): Voicing => []),
  );

const jumpBetween =
  (max: number) =>
  ([previous, next]: readonly [readonly Note[], readonly Note[]]): Option.Option<Finding> =>
    Option.gen(function* jump() {
      const from = yield* Arr.head(previous);
      const at = yield* Arr.head(next);
      const leaps = pipe(
        movesOf(previous, next),
        Arr.filter((move) => move > max),
      ).length;
      yield* Option.liftPredicate(leaps, () => leaps > NO_STEPS && at.start - from.start <= NEARBY);
      return {
        key: `${String(at.line)}:${String(at.start)}`,
        at,
        message: `${String(leaps)} voices of ${at.track} leap more than ${String(max)} semitones into the next chord`,
      };
    });

const byTrack = (notes: readonly Note[], tracks: readonly string[]): readonly (readonly Note[])[] =>
  pipe(
    tracks,
    Arr.map((track) => pipe(notes, Arr.filter(playedBy(track)))),
  );

const jumpsIn = ({ limits }: Plan, notes: readonly Note[]): readonly Finding[] =>
  pipe(
    byTrack(notes, CHORDAL),
    Arr.flatMap((part) =>
      pipe(
        onsetsOf(part),
        Arr.map(Arr.dedupeWith((one, other) => one.midi === other.midi)),
        Arr.filter((chord) => chord.length >= CHORD_VOICES),
        followed,
        Arr.map(jumpBetween(limits.voices)),
      ),
    ),
    Arr.getSomes,
  );

const breathlessIn = ({ bars, limits }: Plan, notes: readonly Note[]): readonly Finding[] => {
  const seconds = secondsIn(bars);
  return pipe(
    byTrack(notes, MELODIC),
    Arr.flatMap((part) =>
      runsOf(topLineOf(part), ({ end }, { start }) => seconds(end, start) >= limits.rest),
    ),
    Arr.flatMap((phrase) => {
      const end = Arr.reduce(phrase, SONG_START, (latest, note) => Num.max(latest, note.end));
      return pipe(
        Arr.head(phrase),
        Option.map((at) => ({ at, sung: seconds(at.start, end) })),
        Option.filter(({ sung }) => sung > limits.seconds),
        Option.map(({ at, sung }) => ({
          key: `${String(at.line)}:${String(at.start)}`,
          at,
          message: `${at.track} sings for ${sung.toFixed(DIGITS)} seconds without a rest`,
        })),
        Option.toArray,
      );
    }),
  );
};

const leapsIn = ({ limits }: Plan, notes: readonly Note[]): readonly Finding[] =>
  pipe(
    byTrack(notes, MELODIC),
    Arr.flatMap((part) => followed(topLineOf(part))),
    Arr.filter(
      ([from, to]) => Math.abs(to.midi - from.midi) > limits.leap && to.start - from.end < WHOLE,
    ),
    Arr.map(([from, at]) => ({
      key: `${String(at.line)}:${String(at.start)}`,
      at,
      message: `${at.track} leaps ${String(Math.abs(at.midi - from.midi))} semitones from ${from.name} to ${at.name}`,
    })),
  );

const isWithin = (value: number, minimum: number, maximum: number): boolean =>
  Num.between(value, { minimum, maximum });

const outOfRangeIn = ({ limits }: Plan, notes: readonly Note[]): readonly Finding[] => {
  const ranges = { ...RANGES, ...limits.ranges };
  return pipe(
    notes,
    Arr.flatMap((note) =>
      pipe(
        [note.track, ROLES[note.track] ?? ""],
        Arr.findFirst((name) => Rec.get(ranges, name)),
        Option.filter(([low, high]) => !isWithin(note.midi, midiOf(low), midiOf(high))),
        Option.map(([low, high]) => ({
          key: `${String(note.line)}:${String(note.column)}`,
          at: note,
          message: `${note.name} in ${note.track} is outside ${low}-${high}`,
        })),
        Option.toArray,
      ),
    ),
  );
};

const holdsStep = (shape: string, step: number): boolean =>
  Str.slice(step, step + LETTER_LENGTH)(shape) === HELD;

const isCommonChord = (midis: readonly number[]): boolean => {
  const classes = pipe(midis, Arr.map(classFrom(LOWEST_CLASS)), Arr.dedupe);
  return (
    classes.length === UNISON_CLASSES ||
    pipe(
      Arr.cartesian(classes, Rec.values(COMMON_CHORDS)),
      Arr.some(
        ([root, shape]) =>
          Str.split(shape, HELD).length - LETTER_LENGTH === classes.length &&
          pipe(
            classes,
            Arr.every((other) => holdsStep(shape, classFrom(root)(other))),
          ),
      ),
    )
  );
};

const keyAt = (keys: readonly Key[], bar: number): Option.Option<Key> =>
  pipe(
    keys,
    Arr.findFirst(({ fromBar, toBar }) => isWithin(bar, fromBar, toBar)),
  );

const belongs =
  (keys: readonly Key[], notes: readonly Note[]) =>
  (note: Note): boolean => {
    const isChordal = playedBy(...CHORDAL, "low");
    const under = pipe(
      notes,
      Arr.filter((other) => isChordal(other) && soundsAt(note.start)(other)),
    );
    const isShared = pipe(
      under,
      Arr.some(
        ({ track, midi }) => track !== note.track && classFrom(note.midi)(midi) === SAME_CLASS,
      ),
    );
    const isInScale = Option.match(keyAt(keys, note.bar), {
      onNone: () => true,
      onSome: ({ mode, pitchClass }) =>
        holdsStep(SCALES[mode] ?? "", classFrom(pitchClass)(note.midi)),
    });
    const voiced = pipe(
      under,
      Arr.map(({ midi }) => midi),
    );
    return isInScale || isShared || (isChordal(note) && isCommonChord(voiced));
  };

const isStep = (from: Note, to: Note): boolean =>
  from.midi !== to.midi && Math.abs(to.midi - from.midi) <= WHOLE_STEP;

const outsideIn = ({ keys }: Facts, notes: readonly Note[]): readonly Finding[] => {
  const fits = belongs(keys, notes);
  const isOrnament = (note: Note): boolean => {
    const part = pipe(
      Arr.sort(notes, byStart),
      Arr.filter((other) => other.track === note.track),
    );
    const before = pipe(
      part,
      Arr.findLast(({ end }) => end === note.start),
    );
    const after = pipe(
      part,
      Arr.findFirst(({ start }) => start === note.end),
    );
    return (
      note.end - note.start <= LENGTHS.eighth &&
      Option.exists(before, (other) => isStep(other, note) && fits(other)) &&
      Option.exists(after, (other) => isStep(other, note) && fits(other))
    );
  };
  return pipe(
    notes,
    Arr.filter((note) => isPitched(note) && !fits(note) && !isOrnament(note)),
    Arr.flatMap((note) =>
      pipe(
        keyAt(keys, note.bar),
        Option.map(({ tonic, mode }) => ({
          key: `${String(note.line)}:${String(note.column)}`,
          at: note,
          message: `${note.name} in ${note.track} is outside ${tonic} ${mode} and the chord under it`,
        })),
        Option.toArray,
      ),
    ),
  );
};

const lowestAt = (notes: readonly Note[], at: number): Option.Option<Note> =>
  pipe(
    notes,
    Arr.filter((note) => playedBy("low")(note) && soundsAt(at)(note)),
    lowestOf,
  );

const topAt = (notes: readonly Note[], at: number): Option.Option<Note> =>
  pipe(
    notes,
    Arr.filter((note) => playedBy(...MELODIC)(note) && soundsAt(at)(note)),
    highestOf,
  );

const parallelsIn = (notes: readonly Note[]): readonly Finding[] => {
  const outer = pipe(
    notes,
    Arr.filter(playedBy(...MELODIC, "low")),
    onsetsOf,
    Arr.map(Arr.head),
    Arr.getSomes,
    Arr.map(({ start }) =>
      Option.gen(function* pair() {
        const top = yield* topAt(notes, start);
        const bass = yield* lowestAt(notes, start);
        return { top, bass, at: start, gap: classFrom(bass.midi)(top.midi) };
      }),
    ),
    Arr.getSomes,
  );
  return pipe(
    followed(outer),
    Arr.filter(
      ([from, to]) =>
        from.gap === to.gap &&
        (to.top.midi - from.top.midi) * (to.bass.midi - from.bass.midi) > SAME_PITCH,
    ),
    Arr.flatMap(([from, to]) =>
      pipe(
        Rec.get(PERFECTS, String(to.gap)),
        Option.map((name) => ({
          key: `${String(to.top.line)}:${String(to.at)}`,
          at: to.top,
          message: `Parallel ${name}: ${from.top.name}/${from.bass.name} to ${to.top.name}/${to.bass.name} between ${to.top.track} and ${to.bass.track}`,
        })),
        Option.toArray,
      ),
    ),
  );
};

const unresolvedIn = (notes: readonly Note[]): readonly Finding[] =>
  pipe(
    byTrack(notes, MELODIC),
    Arr.flatMap((part) => {
      const line = topLineOf(part);
      return pipe(
        line,
        Arr.filter(
          (note) =>
            (note.start - note.barStart) % (STRONG_BEATS[note.meter] ?? WHOLE) === ON_THE_BEAT &&
            Option.exists(lowestAt(notes, note.start), (bass) =>
              holdsStep(DISSONANCES, classFrom(bass.midi)(note.midi)),
            ),
        ),
        Arr.filter((note) =>
          pipe(
            Arr.findFirst(line, ({ start }) => start > note.start),
            Option.match({
              onNone: () => true,
              onSome: (next) => next.midi >= note.midi || !isStep(note, next),
            }),
          ),
        ),
      );
    }),
    Arr.map((at) => ({
      key: `${String(at.line)}:${String(at.start)}`,
      at,
      message: `${at.name} in ${at.track} is dissonant against the bass and does not step down`,
    })),
  );

const linesOf = (findings: readonly Finding[]): readonly string[] =>
  Arr.sort(
    pipe(
      findings,
      Arr.dedupeWith((one, other) => one.key === other.key),
      Arr.map(({ at, message }) => `${String(at.line)}:${String(at.column)} ${message}`),
    ),
    Order.String,
  );

const factsIn = (trace: readonly Observation[]): Facts =>
  pipe(
    trace,
    Arr.map(({ value }) => value),
    Arr.findFirst(Schema.is(FactsSchema)),
    Option.getOrElse((): Facts => ({ keys: [], chords: [] })),
  );

const tableIn = (trace: readonly Observation[]): Table =>
  pipe(
    trace,
    Arr.map(({ value }) => value),
    Arr.findFirst(Schema.is(TableSchema)),
    Option.getOrElse((): Table => ({ name: "", order: SHORTEST_CONTEXT, transitions: {} })),
  );

const noteFindingsOf = (plan: Plan, facts: Facts): Findings => {
  const [, notes] = scoreOf(plan.bars);
  const covering = coveringIn(plan.limits.within);
  return pipe(
    {
      "harmony/semitone-clash": clashesIn(notes),
      "harmony/low-interval-limit": lowIntervalsIn(notes),
      "harmony/crowded-low-mids": crowdsIn(plan, notes),
      "harmony/chord-above-melody": pipe(pairsOf(notes), Arr.map(covering), Arr.getSomes),
      "harmony/voice-jump": jumpsIn(plan, notes),
      "pop/breath": breathlessIn(plan, notes),
      "pop/melody-leap": leapsIn(plan, notes),
      "pop/part-range": outOfRangeIn(plan, notes),
      "pop/out-of-key": outsideIn(facts, notes),
      "classical/parallel-perfects": parallelsIn(notes),
      "classical/unresolved-dissonance": unresolvedIn(notes),
    },
    Rec.map(linesOf),
  );
};

const stepsIn = ({ keys, chords }: Facts, notes: readonly Note[]): readonly Step[] => {
  const pitched = pipe(Arr.sort(notes, byStart), Arr.filter(isPitched));
  const placeFrom = (tick: number): Option.Option<Note> =>
    pipe(
      pitched,
      Arr.findFirst((note) => note.start >= tick),
    );
  const steps = pipe(
    chords,
    Arr.map(({ bar, start, root, type, quality }) =>
      pipe(
        Option.all({
          key: keyAt(keys, bar),
          kind: Option.fromNullishOr(SEVENTHS[type] ?? TRIADS[quality]),
          at: placeFrom(start),
        }),
        Option.map(({ key, kind, at }) => {
          const step = classFrom(key.pitchClass + (MAJOR_TONIC[key.mode] ?? LOWEST_CLASS))(root);
          return { token: `${DEGREES[step] ?? ""}${kind}`, bar, at };
        }),
      ),
    ),
    Arr.getSomes,
  );
  return pipe(
    runsOf(steps, (previous, next) => previous.token !== next.token),
    Arr.flatMap(Arr.take(CLOSEST_MATCH)),
  );
};

const tokensOf = (steps: readonly Step[]): string =>
  pipe(
    steps,
    Arr.map(({ token }) => token),
    Arr.join(" "),
  );

const triadsOf = (tokens: string): string =>
  pipe(tokens, Str.replaceAll("m7b5", "dim"), Str.replaceAll("M7", ""), Str.replaceAll("7", ""));

const namedIn = (steps: readonly Step[]): readonly Finding[] =>
  pipe(
    Rec.toEntries(PROGRESSIONS),
    Arr.flatMap(([name, degrees]) => {
      const { length } = Str.split(degrees, " ");
      return pipe(
        steps,
        Arr.filter(
          (_step, index) =>
            triadsOf(tokensOf(steps.slice(index, index + length))) === triadsOf(degrees),
        ),
        Arr.map(({ bar, at }) => ({
          key: `${name}:${String(at.line)}`,
          at,
          message: `${name} (${Str.replaceAll(" ", "–")(degrees)}) starts in bar ${String(bar)} []`,
        })),
      );
    }),
  );

const changesOf = (steps: readonly Step[], length: number): readonly Change[] =>
  pipe(
    steps,
    Arr.map((step, index) => ({
      ...step,
      index,
      context: tokensOf(steps.slice(Math.max(OPENING_TOKEN, index - length), index)),
    })),
    Arr.drop(length),
  );

const totalOf = (counts: Counts): number => Num.sumAll(Rec.values(counts));

const shareOf = (counts: Counts, token: string): number =>
  Option.getOrElse(Rec.get(counts, token), () => UNSEEN) / totalOf(counts);

const percentOf = (counts: Counts, token: string): string =>
  `${String(Math.round(shareOf(counts, token) * PERCENT))}%`;

const usualIn = (counts: Counts): string =>
  pipe(
    Rec.toEntries(counts),
    Arr.sortWith(([, count]) => count, Order.flip(Order.Number)),
    Arr.take(SUGGESTIONS),
    Arr.map(([next]) => `${next} (${percentOf(counts, next)})`),
    Arr.join(", "),
  );

const rareIn = (steps: readonly Step[], table: Table): readonly Finding[] =>
  pipe(
    Arr.range(SHORTEST_CONTEXT, table.order),
    Arr.reverse,
    Arr.flatMap((length) => changesOf(steps, length)),
    Arr.flatMap((change) =>
      pipe(
        Rec.get(table.transitions, change.context),
        Option.map((counts) => ({ ...change, counts })),
        Option.toArray,
      ),
    ),
    Arr.filter(({ counts }) => totalOf(counts) >= TABLE_LIMITS.seen),
    Arr.dedupeWith((one, other) => one.index === other.index),
    Arr.filter(({ counts, token }) => shareOf(counts, token) < TABLE_LIMITS.share),
    Arr.map(({ context, token, index, at, counts }) => ({
      key: String(index),
      at,
      message: `${context} → ${token} is rare in ${table.name} (${percentOf(counts, token)}) [${table.name} usually goes to ${usualIn(counts)}]`,
    })),
  );

const habitsIn = (steps: readonly Step[], kind: keyof typeof HABIT_TEXTS): readonly Finding[] =>
  pipe(
    HABITS,
    Arr.filter((habit) => habit.kind === kind),
    Arr.flatMap(({ context, next, aim, ...rest }) => {
      const reasons = pipe([aim, ...Rec.values(Struct.omit(rest, ["kind"]))], Arr.join(": "));
      const change = `${context} → ${next}`;
      const text = Str.replace("CHANGE", change)(HABIT_TEXTS[kind]);
      return pipe(
        changesOf(steps, Str.split(context, " ").length),
        Arr.filter(
          (made) => made.context === context && (made.token === next) === (kind === "fix"),
        ),
        Arr.map(({ index, at }) => ({
          key: `${change} ${String(index)}`,
          at,
          message: `${text} [${reasons}]`,
        })),
      );
    }),
  );

const chordFindingsOf = (bars: readonly Bar[], facts: Facts, table: Table): Findings => {
  const [, notes] = scoreOf(bars);
  const steps = stepsIn(facts, notes);
  return pipe(
    {
      "progressions/named": namedIn(steps),
      "bach/rare-transition": rareIn(steps, table),
      "mine/keep": habitsIn(steps, "keep"),
      "mine/fix": habitsIn(steps, "fix"),
      "mine/suggest": habitsIn(steps, "suggest"),
    },
    Rec.map(linesOf),
  );
};

const optionsOf = (limits: Limits): Readonly<Record<string, RuleOptions>> => ({
  "harmony/crowded-low-mids": { max: limits.crowd },
  "harmony/chord-above-melody": { within: limits.within },
  "harmony/voice-jump": { max: limits.voices },
  "pop/breath": { seconds: limits.seconds, rest: limits.rest },
  "pop/melody-leap": { max: limits.leap },
  "pop/part-range": { ranges: limits.ranges },
});

const spansOf = (bars: readonly Bar[]): readonly Pick<Key, "fromBar" | "toBar">[] => {
  const [, named] = Arr.mapAccum(bars, "", (current, { section }, index) => {
    const name = pipe(
      Option.liftPredicate(section, Str.isNonEmpty),
      Option.getOrElse(() => current),
    );
    return [name, { name, bar: index + FIRST_PLACE }];
  });
  return pipe(
    runsOf(named, (previous, next) => previous.name !== next.name),
    Arr.flatMap((run) =>
      pipe(
        Option.all([Arr.head(run), Arr.last(run)]),
        Option.map(([from, to]) => ({ fromBar: from.bar, toBar: to.bar })),
        Option.toArray,
      ),
    ),
  );
};

const factsOf = (song: Song, bars: readonly Bar[]): Facts => ({
  keys: pipe(spansOf(bars), Arr.map(keyIn(song)), Arr.getSomes),
  chords: pipe(
    chordsOf(song),
    Arr.flatMap(({ symbol, from, start }) => {
      const { tonic, type, quality } = Chord.get(symbol);
      const place = { bar: from.bar, start: (start * WHOLE) / ticksPerWhole() };
      return pipe(
        Option.fromNullishOr(tonic),
        Option.map((name) => ({ ...place, root: TonalNote.chroma(name), type, quality })),
        Option.toArray,
      );
    }),
  ),
});

const songOf = Effect.fn(function* songOf(bars: readonly Bar[]) {
  const [text] = scoreOf(bars);
  const source = yield* readSong({ path: PATH, read: () => Effect.succeed(text) });
  if (source.status === "invalid") {
    return yield* Effect.die(source.issues);
  }
  return source.song;
});

/** @hime5 fumx-rules.index-test.rules */
type Rules = Readonly<Record<string, Rule>>;

const rulesIn = (settings: FumxSettings): Rules =>
  pipe(
    Rec.toEntries(settings.plugins ?? {}),
    Arr.flatMap(([plugin, entry]) => {
      if (!Predicate.hasProperty(entry, "rules")) {
        return [];
      }
      return pipe(
        Rec.toEntries(entry.rules),
        Arr.map(([name, rule]) => [`${plugin}/${name}`, rule] as const),
      );
    }),
    Rec.fromEntries,
  );

const isDecoded = (value: unknown): value is never => Predicate.isObject(value);

const decodedOptions = ({ options = Schema.Struct({}) }: Rule, given: RuleOptions): never =>
  pipe(Schema.decodeOption(options)(given), Option.filter(isDecoded), Option.getOrThrow);

const findingsIn =
  (song: Song, rules: Rules) =>
  (options: Readonly<Record<string, RuleOptions>>, tell: (report: Report) => string): Findings =>
    pipe(
      rules,
      Rec.map((rule, id) => {
        const found: string[] = [];
        rule.check({
          filename: PATH,
          song,
          soundings: soundingsOf(song),
          options: decodedOptions(rule, options[id] ?? {}),
          report: (report) => {
            found.push(`${String(report.line)}:${String(report.column)} ${tell(report)}`);
          },
        });
        return Arr.sort(found, Order.String);
      }),
    );

const foundIn = (observations: readonly Observation[], expected: Findings): Verdict => {
  const found = pipe(
    observations,
    Arr.filter(({ checkpoint }) => checkpoint === "findings"),
    Arr.map(({ value }) => value),
  );
  return differs("findings", "every rule reports these places", found, [expected]) ?? pass;
};

const firingIn = (expected: Findings): readonly string[] =>
  pipe(expected, Rec.filter(Arr.isReadonlyArrayNonEmpty), Rec.keys);

const pitchesIn = (octaves: string): readonly string[] =>
  pipe(
    Str.split(STEPS, ""),
    Arr.filter((letter) => letter !== " "),
    Arr.cartesianWith(SIGNS, (letter, sign) => `${letter}${sign}`),
    Arr.cartesianWith(Str.split(octaves, ""), (name, octave) => `${name}${octave}`),
  );

const barsIn = (octaves: string): Arbitrary<readonly Bar[]> => {
  const pitch = constantFrom(...pitchesIn(octaves));
  const item = record({
    pitches: uniqueArray(pitch, { maxLength: MOST.notes, selector: midiOf }),
    length: constantFrom(...Rec.values(LENGTHS)),
  });
  const part = record({
    track: constantFrom(...Rec.keys(ROLES), "free"),
    items: array(item, { minLength: FEWEST_PARTS, maxLength: MOST.items }),
  });
  const tempo = constantFrom(...Rec.values(TEMPOS));
  const bar = record({
    meter: constantFrom(...Rec.keys(METERS)),
    tempos: array(tempo, { minLength: FEWEST_PARTS, maxLength: MOST.tempos }),
    section: constantFrom("", "verse", "chorus"),
    parts: array(part, { maxLength: MOST.parts }),
  });
  return array(bar, { minLength: FEWEST_PARTS, maxLength: MOST.bars });
};

/** @hime5 fumx-rules.index-test.register-bars */
const REGISTER_BARS = pipe(Rec.values(REGISTERS), Arr.map(barsIn));

/** @hime5 fumx-rules.index-test.above */
const ABOVE = { fifth: 19, octave: 24, third: 16, sixth: 21 };

/** @hime5 fumx-rules.index-test.range-arbitrary */
const range = constantFrom(...GIVEN_RANGES);

/** @hime5 fumx-rules.index-test.limits-arbitrary */
const limitsArbitrary = record({
  within: constantFrom(LIMITS_GIVEN.none, LIMITS_GIVEN.third),
  crowd: constantFrom(LIMITS_GIVEN.one, LIMITS_GIVEN.third),
  voices: constantFrom(LIMITS_GIVEN.one, LIMITS_GIVEN.fourth, LIMITS_GIVEN.fifth),
  leap: constantFrom(LIMITS_GIVEN.fifth, LIMITS_GIVEN.octave),
  seconds: constantFrom(...Rec.values(SECONDS)),
  rest: constantFrom(...Rec.values(RESTS)),
  ranges: record(
    { lead: range, melody: range, bass: range, pad: range, harmony: range },
    { requiredKeys: [] },
  ),
});

const DEFAULTS: Limits = {
  within: LIMITS_GIVEN.none,
  crowd: LIMITS_GIVEN.third,
  voices: LIMITS_GIVEN.fourth,
  leap: LIMITS_GIVEN.octave,
  seconds: SECONDS.long,
  rest: RESTS.breath,
  ranges: {},
};

const chord = (pitches: string, length: number): PlannedNotes => ({
  pitches: Str.split(pitches, " "),
  length,
});

const REST: PlannedNotes = { pitches: [], length: LENGTHS.quarter };

const plainBar = (parts: Readonly<Record<string, readonly PlannedNotes[]>>): Bar => ({
  meter: "4/4",
  tempos: [TEMPOS.fast],
  section: "",
  parts: pipe(
    Rec.toEntries(parts),
    Arr.map(([track, items]) => ({ track, items })),
  ),
});

const pitchAt = (midi: number): string =>
  `${PITCH_CLASSES[midi % OCTAVE] ?? ""}${String(Math.floor(midi / OCTAVE) - OCTAVES_BELOW_ZERO)}`;

/** @hime5 fumx-rules.index-test.lows */
const LOWS = { min: midiOf("C2"), max: midiOf("C3") };

/** @hime5 fumx-rules.index-test.move-arbitrary */
const move = record({
  bass: integer(LOWS),
  above: constantFrom(...Rec.values(ABOVE)),
  length: constantFrom(LENGTHS.quarter, LENGTHS.half),
});

/** @hime5 fumx-rules.index-test.moves */
const moves = array(move, { maxLength: MOST.items });

const movingBar = (played: readonly Move[]): Bar =>
  plainBar({
    low: pipe(
      played,
      Arr.map(({ bass, length }) => chord(pitchAt(bass), length)),
    ),
    lead: pipe(
      played,
      Arr.map(({ bass, above, length }) => chord(pitchAt(bass + above), length)),
    ),
  });

const planOf = ({ bars, limits, moves: played }: Written): Plan => ({
  bars: [...bars, ...pipe([played], Arr.filter(Arr.isReadonlyArrayNonEmpty), Arr.map(movingBar))],
  limits,
});

const restOf = (length: number): PlannedNotes => ({ pitches: [], length });

const sungAfterSlowBar = (rest: number, items: readonly PlannedNotes[]): Plan => ({
  limits: { ...DEFAULTS, seconds: SECONDS.short, rest },
  bars: [
    { ...plainBar({}), tempos: [TEMPOS.slow] },
    { ...plainBar({ lead: items }), tempos: [TEMPOS.middle] },
  ],
});

/** @hime5 fumx-rules.index-test.plans */
const PLANS: readonly { readonly name: string; readonly plan: Plan }[] = [
  {
    name: "a flat ninth of a dominant over its bass, then the same ninth without it",
    plan: {
      limits: DEFAULTS,
      bars: [
        plainBar({
          low: [chord("G2", LENGTHS.whole)],
          pad: [REST, chord("B3 F4 Ab3", LENGTHS.half)],
        }),
        plainBar({
          low: [chord("C2", LENGTHS.whole)],
          pad: [REST, chord("C#3 E3 A3", LENGTHS.half)],
        }),
      ],
    },
  },
  {
    name: "a close cluster voiced from B3 up, then one below it",
    plan: {
      limits: DEFAULTS,
      bars: [
        plainBar({
          pad: [chord("B3 C4 E4", LENGTHS.half), chord("A3 Bb3 D4", LENGTHS.half)],
        }),
      ],
    },
  },
  {
    name: "parallel fifths and a dissonance that leaps away",
    plan: {
      limits: DEFAULTS,
      bars: [
        plainBar({
          lead: [chord("G4", LENGTHS.half), chord("A4", LENGTHS.half)],
          low: [chord("C3", LENGTHS.half), chord("D3", LENGTHS.half)],
        }),
        plainBar({
          lead: [chord("F4", LENGTHS.half), chord("G4", LENGTHS.half)],
          low: [chord("C3", LENGTHS.whole)],
        }),
      ],
    },
  },
  {
    name: "a line that is sung exactly as long as the limit after a slower bar",
    plan: sungAfterSlowBar(RESTS.breath, [
      restOf(LENGTHS.eighth),
      restOf(LENGTHS.dottedSixteenth),
      chord("C4", LENGTHS.quarter),
      chord("D4", LENGTHS.quarter),
      chord("E4", LENGTHS.sixteenth),
    ]),
  },
  {
    name: "a rest exactly as long as the shortest rest after a slower bar",
    plan: sungAfterSlowBar(RESTS.half, [
      restOf(LENGTHS.quarter),
      chord("C4", LENGTHS.dottedQuarter),
      restOf(LENGTHS.dottedSixteenth),
      restOf(LENGTHS.dottedSixteenth),
      chord("E4", LENGTHS.eighth),
    ]),
  },
  {
    name: "a line that is sung for two and a quarter seconds after a slower bar",
    plan: sungAfterSlowBar(RESTS.breath, [
      restOf(LENGTHS.sixteenth),
      chord("C4", LENGTHS.dottedQuarter),
      chord("D4", LENGTHS.dottedQuarter),
      chord("E4", LENGTHS.dottedSixteenth),
    ]),
  },
];

oracleProperty({
  id: "fumx-rules.notes.findings",
  owns: [
    "src/check-harmony/semitone-clash.ts#semitoneClash",
    "src/check-harmony/low-interval-limit.ts#lowIntervalLimit",
    "src/check-harmony/crowded-low-mids.ts#crowdedLowMids",
    "src/check-harmony/chord-above-melody.ts#chordAboveMelody",
    "src/check-harmony/voice-jump.ts#voiceJump",
    "src/check-pop/breath.ts#breath",
    "src/check-pop/melody-leap.ts#melodyLeap",
    "src/check-pop/part-range.ts#partRange",
    "src/check-pop/out-of-key.ts#outOfKey",
    "src/check-classical/parallel-perfects.ts#parallelPerfects",
    "src/check-classical/unresolved-dissonance.ts#unresolvedDissonance",
  ],
  law: {
    statement:
      "Each rule about notes reports exactly the notes that its description names, once each and at the place where they are written",
    authority: "libs/fumx-rules/README.md and the description of each rule",
    limits: "the keys are the ones that fumx finds; the choice of the thresholds is not judged",
  },
  histories: {
    arbitrary: record({ bars: oneof(...REGISTER_BARS), limits: limitsArbitrary, moves }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: [
      "harmony/semitone-clash",
      "harmony/low-interval-limit",
      "harmony/crowded-low-mids",
      "harmony/chord-above-melody",
      "harmony/voice-jump",
      "pop/breath",
      "pop/melody-leap",
      "pop/part-range",
      "pop/out-of-key",
      "classical/parallel-perfects",
      "classical/unresolved-dissonance",
    ],
    fixed: pipe(
      PLANS,
      Arr.map(({ name, plan }) => ({ name, history: { ...plan, moves: [] } })),
    ),
  },
  resolve: planOf,
  model: (plan: Plan, trace): Findings => noteFindingsOf(plan, factsIn(trace)),
  reached: (_plan, _trace, expected: Findings) => firingIn(expected),
  driver: ({ bars, limits }: Plan, observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const song = yield* songOf(bars);
        const rules = { ...rulesIn(harmony()), ...rulesIn(pop()), ...rulesIn(classical()) };
        observe("facts", factsOf(song, bars));
        const found = findingsIn(song, rules)(optionsOf(limits), ({ message }) => message);
        observe("findings", found);
      }),
    ),
  check: (_plan, observations, expected: Findings) => foundIn(observations, expected),
});

const barsOf = ({ tonic, phrases, perBar }: Phrases): readonly Bar[] => {
  const length = WHOLE / perBar;
  const playedOn = (root: number, shape: string): PlannedNotes => ({
    pitches: pipe(
      Arr.range(LOWEST_CLASS, OCTAVE - SEMITONE),
      Arr.filter((step) => holdsStep(shape, step)),
      Arr.map((step) => pitchAt(root + step)),
    ),
    length,
  });
  return pipe(
    phrases,
    Arr.flatMap((phrase) => Str.split(phrase, " ")),
    Arr.flatMap((token) =>
      pipe(
        CHORDS,
        Arr.filter((known) => known.token === token),
      ),
    ),
    Arr.map(({ step, shape }) => ({
      low: playedOn(midiOf(`${tonic}2`) + step, HELD),
      pad: playedOn(midiOf(`${tonic}3`) + step, shape ?? ""),
    })),
    Arr.chunksOf(perBar),
    Arr.map((held) =>
      plainBar({
        low: pipe(
          held,
          Arr.map(({ low }) => low),
        ),
        pad: pipe(
          held,
          Arr.map(({ pad }) => pad),
        ),
      }),
    ),
  );
};

/** @hime5 fumx-rules.index-test.mine */
const MINE = {
  name: STYLE_NAME,
  habits: pipe(
    HABITS,
    Arr.map(({ context, next, ...rest }) => ({
      habit: { type: "chord" as const, context, next },
      ...rest,
    })),
  ),
};

/** @hime5 fumx-rules.index-test.fixed-phrases */
const PHRASES = [
  ...Rec.values(PROGRESSIONS),
  ...pipe(
    CHORDS,
    Arr.map(({ token }) => token),
  ),
];

/** @hime5 fumx-rules.index-test.phrase */
const phrase = constantFrom(...PHRASES);

oracleProperty({
  id: "fumx-rules.chords.findings",
  owns: [
    "src/degrees.ts#progressionOf",
    "src/style-table.ts#longestContext",
    "src/check-progressions/named.ts#namedProgression",
    "src/check-style/rare-transition.ts#rareTransitionOf",
    "src/check-habits/habit-rule.ts#habitRuleOf",
    "src/check-habits/occasions.ts#occasionsOf",
  ],
  law: {
    statement:
      "Each rule about chord changes reads the chords as degrees of the key and reports exactly the changes that its table, its habits or its names cover",
    authority: "libs/fumx-rules/README.md and the description of each rule",
    limits: "the chords and the keys are the ones that fumx finds",
  },
  histories: {
    arbitrary: record({
      tonic: constantFrom(...PITCH_CLASSES),
      phrases: array(phrase, { minLength: FEWEST_PARTS, maxLength: MOST.phrases }),
      perBar: constantFrom(CHORD_A_BAR, HALVES),
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: [
      "progressions/named",
      "bach/rare-transition",
      "mine/keep",
      "mine/fix",
      "mine/suggest",
    ],
    fixed: [
      {
        name: "a named progression in a key with flats, then its tonic",
        history: { tonic: "Eb", phrases: ["IV V IIIm VIm", "I"], perBar: CHORD_A_BAR },
      },
      {
        name: "sevenths in the place of the triads of a named progression",
        history: { tonic: "A", phrases: ["IIm7", "V7", "I"], perBar: CHORD_A_BAR },
      },
      {
        name: "two chords a bar that leave every habit",
        history: { tonic: "C", phrases: ["I V VIm IIIm IV I IV V", "I", "V"], perBar: HALVES },
      },
    ],
  },
  resolve: barsOf,
  model: (bars: readonly Bar[], trace): Findings =>
    chordFindingsOf(bars, factsIn(trace), tableIn(trace)),
  reached: (_bars, _trace, expected: Findings) => firingIn(expected),
  driver: (bars: readonly Bar[], observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const song = yield* songOf(bars);
        const rules = {
          ...rulesIn(progressions()),
          ...rulesIn(styleRules({ plugin: "mine", rules: MINE })),
          ...rulesIn(bach()),
        };
        observe("facts", factsOf(song, bars));
        observe("table", bachTable());
        const found = findingsIn(song, rules)(
          { "bach/rare-transition": TABLE_LIMITS },
          ({ message, detail }) => `${message} [${detail ?? ""}]`,
        );
        observe("findings", found);
      }),
    ),
  check: (_bars, observations, expected: Findings) => foundIn(observations, expected),
});

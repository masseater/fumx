import { differs, oracleProperty, pass } from "@tanstack/oracles";
import {
  Array as Arr,
  Effect,
  Number as Num,
  Option,
  Record as Rec,
  String as Str,
  Struct,
  pipe,
} from "effect";
import { array, constantFrom, oneof, record, tuple, uniqueArray } from "fast-check";
import type { Arbitrary } from "fast-check";

import type { Bar, Control, Edit, Hit, Note, Slice, Song } from "#/song/index.ts";

import { readSong } from "./read-song.ts";

/** @hime5 fumx.read-song.read-song-test.path */
const PATH = "/song.fumx";

/** @hime5 fumx.read-song.read-song-test.runs */
const RUNS = 100;

/** @hime5 fumx.read-song.read-song-test.song-start */
const SONG_START = 0;

/** @hime5 fumx.read-song.read-song-test.unplaced */
const UNPLACED = 0;

/** @hime5 fumx.read-song.read-song-test.no-target */
const NO_TARGET = 0;

/** @hime5 fumx.read-song.read-song-test.no-length */
const NO_LENGTH = 0;

/** @hime5 fumx.read-song.read-song-test.bare-note */
const BARE_NOTE = 0;

/** @hime5 fumx.read-song.read-song-test.lowest-height */
const LOWEST_HEIGHT = 0;

/** @hime5 fumx.read-song.read-song-test.first-piece */
const FIRST_PIECE = 0;

/** @hime5 fumx.read-song.read-song-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx.read-song.read-song-test.whole-term */
const WHOLE_TERM = 1;

/** @hime5 fumx.read-song.read-song-test.separator */
const SEPARATOR = 1;

/** @hime5 fumx.read-song.read-song-test.opening-bar */
const OPENING_BAR = 1;

/** @hime5 fumx.read-song.read-song-test.octaves-below-zero */
const OCTAVES_BELOW_ZERO = 1;

/** @hime5 fumx.read-song.read-song-test.lone-head */
const LONE_HEAD = 1;

/** @hime5 fumx.read-song.read-song-test.last-offset */
const LAST_OFFSET = 1;

/** @hime5 fumx.read-song.read-song-test.full-gate */
const FULL_GATE = 1;

/** @hime5 fumx.read-song.read-song-test.fewest-inner */
const FEWEST_INNER = 1;

/** @hime5 fumx.read-song.read-song-test.bar-step */
const BAR_STEP = 1;

/** @hime5 fumx.read-song.read-song-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx.read-song.read-song-test.most */
const MOST = { bars: 5, shapes: 6, grouped: 5, pitches: 3 };

/** @hime5 fumx.read-song.read-song-test.whole */
const WHOLE = 129_024_000;

/** @hime5 fumx.read-song.read-song-test.octave */
const OCTAVE = 12;

/** @hime5 fumx.read-song.read-song-test.highest */
const HIGHEST = 127;

/** @hime5 fumx.read-song.read-song-test.header */
const HEADER: readonly string[] = [
  'song "test"',
  'kit studio { kick "kick.flac" snare "snare.flac" }',
  'instrument piano sample "piano.flac" root C4',
  'sample break "break.flac" slices 16',
  "track drums kit studio",
  "track keys instrument piano",
  "track lead instrument piano role melody",
  "track loop audio",
];

/** @hime5 fumx.read-song.read-song-test.unset */
const UNSET = "none";

/** @hime5 fumx.read-song.read-song-test.detail */
type Detail = Readonly<Record<string, unknown>>;

/** @hime5 fumx.read-song.read-song-test.event-list */
type EventList = "notes" | "hits" | "slices" | "edits" | "controls";

/** @hime5 fumx.read-song.read-song-test.line */
interface Line {
  readonly text: string;
  readonly track: string;
  readonly detail: Detail;
}

/** @hime5 fumx.read-song.read-song-test.mark */
interface Mark {
  readonly text: string;
  readonly detail: Detail;
}

/** @hime5 fumx.read-song.read-song-test.head */
interface Head extends Mark {
  readonly list: EventList;
  readonly height: number;
}

/** @hime5 fumx.read-song.read-song-test.written-length */
interface WrittenLength {
  readonly text: string;
  readonly ticks: number;
}

/** @hime5 fumx.read-song.read-song-test.gate */
interface Gate {
  readonly text: string;
  readonly share: number;
}

/** @hime5 fumx.read-song.read-song-test.shape */
interface Shape {
  readonly ratio: string;
  readonly inner: readonly Shape[];
  readonly heads: readonly Head[];
  readonly value: WrittenLength;
  readonly marks: readonly Mark[];
  readonly gate: Gate;
  readonly release: Mark;
}

/** @hime5 fumx.read-song.read-song-test.heard */
interface Heard {
  readonly list: EventList;
  readonly what: string;
  readonly column: number;
  readonly start: number;
  readonly length: number;
  readonly sounding: number;
  readonly detail: Detail;
}

/** @hime5 fumx.read-song.read-song-test.written */
interface Written {
  readonly text: string;
  readonly length: number;
  readonly heard: readonly Heard[];
}

/** @hime5 fumx.read-song.read-song-test.meter */
interface Meter {
  readonly text: string;
  readonly length: number;
  readonly detail: Pick<Bar["meter"], "numerator" | "denominator" | "groups">;
}

/** @hime5 fumx.read-song.read-song-test.tempo-step */
interface TempoStep {
  readonly bpm: number;
  readonly target: number;
}

/** @hime5 fumx.read-song.read-song-test.tempo-mark */
interface TempoMark {
  readonly header: string;
  readonly from: number;
  readonly target: number;
  readonly over: number;
  readonly steps: readonly TempoStep[];
}

/** @hime5 fumx.read-song.read-song-test.name */
interface Name {
  readonly text: string;
  readonly value: string;
}

/** @hime5 fumx.read-song.read-song-test.bar-plan */
interface BarPlan {
  readonly meter: Meter;
  readonly tempo: TempoMark;
  readonly section: Name;
  readonly mark: Name;
  readonly automation: Mark;
}

/** @hime5 fumx.read-song.read-song-test.plan */
interface Plan {
  readonly first: BarPlan;
  readonly later: readonly BarPlan[];
  readonly lines: Readonly<Record<string, readonly Shape[]>>;
}

/** @hime5 fumx.read-song.read-song-test.frame */
interface Frame extends BarPlan {
  readonly index: number;
  readonly start: number;
  readonly length: number;
}

/** @hime5 fumx.read-song.read-song-test.piece */
interface Piece {
  readonly frame: Frame;
  readonly start: number;
  readonly length: number;
}

/** @hime5 fumx.read-song.read-song-test.placed */
interface Placed {
  readonly frame: Frame;
  readonly written: Written;
}

/** @hime5 fumx.read-song.read-song-test.fact */
interface Fact {
  readonly list: EventList;
  readonly what: string;
  readonly line: number;
  readonly column: number;
  readonly bar: number;
  readonly offset: number;
  readonly start: number;
  readonly length: number;
  readonly sounding: number;
  readonly detail: Detail;
}

const ticksOf = (text: string): number => {
  const [numerator, denominator] = Str.split(text, "/");
  return (WHOLE * Number(numerator)) / Number(denominator);
};

const groupsOf = (text: string): readonly number[] => pipe(Str.split(text, "+"), Arr.map(Number));

/** @hime5 fumx.read-song.read-song-test.pedal */
const PEDAL = { kind: "cc", number: 64 };

const LINES: Readonly<Record<string, Line>> = {
  kicks: { text: "drums", track: "drums", detail: {} },
  snares: { text: "drums", track: "drums", detail: {} },
  keys: { text: "keys", track: "keys", detail: {} },
  lead: { text: "lead", track: "lead", detail: {} },
  loop: { text: "loop", track: "loop", detail: {} },
  pedal: { text: "keys.cc 64", track: "keys", detail: PEDAL },
  bends: { text: "keys.bend", track: "keys", detail: { kind: "bend" } },
  touch: { text: "keys.pressure", track: "keys", detail: { kind: "pressure", midi: UNSET } },
  press: { text: "lead.pressure C4", track: "lead", detail: { kind: "pressure", midi: 60 } },
  programs: { text: "lead.program", track: "lead", detail: { kind: "program" } },
};

/** @hime5 fumx.read-song.read-song-test.tied */
const TIED: readonly string[] = ["kicks", "snares", "keys", "lead"];

const NO_MARK: Mark = { text: "", detail: {} };

const VELOCITIES: readonly Mark[] = [
  NO_MARK,
  { text: "vel 0.5", detail: { velocity: 0.5 } },
  { text: "vel 0.709", detail: { velocity: 0.709 } },
  { text: "vel 1", detail: { velocity: 1 } },
];

const RELEASES: readonly Mark[] = [
  NO_MARK,
  { text: "off 0", detail: { release: 0 } },
  { text: "off 0.25", detail: { release: 0.25 } },
  { text: "off 1", detail: { release: 1 } },
];

const NO_GATE: Gate = { text: "", share: 1 };

const GATES: readonly Gate[] = [
  NO_GATE,
  { text: "gate 50%", share: 0.5 },
  { text: "gate 12.5%", share: 0.125 },
];

const STYLES: readonly Mark[] = [
  NO_MARK,
  { text: "staccato", detail: { articulation: "staccato" } },
  { text: "legato", detail: { articulation: "legato" } },
  { text: "accent", detail: { articulation: "accent" } },
];

const LYRICS: readonly Mark[] = [
  NO_MARK,
  { text: 'lyric "la"', detail: { lyric: { kind: "syllable", text: "la" } } },
  { text: "lyric _", detail: { lyric: { kind: "melisma" } } },
];

const BENDS: readonly Mark[] = [
  NO_MARK,
  {
    text: "bend 0ms:0st 100ms:+2st",
    detail: {
      bend: [
        { milliseconds: 0, seconds: 0, semitones: 0 },
        { milliseconds: 100, seconds: 0.1, semitones: 2 },
      ],
    },
  },
];

const TURNS: readonly Mark[] = [NO_MARK, { text: "reverse", detail: { params: ["reverse"] } }];

const DEFAULTS: Readonly<Record<EventList, Detail>> = {
  notes: { velocity: 1, release: UNSET, articulation: UNSET, lyric: UNSET, bend: [] },
  hits: { velocity: 1, release: UNSET, bend: [] },
  slices: { velocity: 1, params: [] },
  edits: { every: UNSET, count: UNSET, fade: UNSET },
  controls: { target: UNSET },
};

/** @hime5 fumx.read-song.read-song-test.letters */
const LETTERS = [
  { letter: "C", step: 0 },
  { letter: "D", step: 2 },
  { letter: "E", step: 4 },
  { letter: "F", step: 5 },
  { letter: "G", step: 7 },
  { letter: "A", step: 9 },
  { letter: "B", step: 11 },
];

/** @hime5 fumx.read-song.read-song-test.signs */
const SIGNS = [
  { sign: "", shift: 0 },
  { sign: "#", shift: 1 },
  { sign: "b", shift: -1 },
  { sign: "##", shift: 2 },
  { sign: "bb", shift: -2 },
];

/** @hime5 fumx.read-song.read-song-test.tunings */
const TUNINGS = [
  { tuning: "", cents: 0 },
  { tuning: "+50c", cents: 50 },
  { tuning: "-25c", cents: -25 },
];

/** @hime5 fumx.read-song.read-song-test.octaves */
const OCTAVES = pipe(
  Str.split("4 3 -1 9 0 1 2 5 6 7 8", " "),
  Arr.map((text) => ({ text, start: (Number(text) + OCTAVES_BELOW_ZERO) * OCTAVE })),
);

const PITCHES: readonly Head[] = pipe(
  OCTAVES,
  Arr.cartesian(LETTERS),
  Arr.cartesian(SIGNS),
  Arr.cartesian(TUNINGS),
  Arr.map(([[[octave, { letter, step }], { sign, shift }], { tuning, cents }]) => {
    const midi = octave.start + step + shift;
    return {
      list: "notes" as const,
      text: `${letter}${sign}${octave.text}${tuning}`,
      height: midi,
      detail: { midi, cents },
    };
  }),
  Arr.filter(({ height }) => Num.between(height, { minimum: LOWEST_HEIGHT, maximum: HIGHEST })),
);

const headOf =
  (list: EventList) =>
  (text: string, detail: Detail): Head => ({ list, text, detail, height: LOWEST_HEIGHT });

/** @hime5 fumx.read-song.read-song-test.kick */
const KICK = headOf("hits")("kick", {});

/** @hime5 fumx.read-song.read-song-test.snare */
const SNARE = headOf("hits")("snare", {});

const CUTS: readonly Head[] = [
  headOf("slices")("break.slice(0)", { sample: "break", index: 0 }),
  headOf("slices")("break.slice(15)", { sample: "break", index: 15 }),
];

const EDITS: readonly Head[] = [
  headOf("edits")("mute", {}),
  headOf("edits")("stutter", {}),
  headOf("edits")("tapestop", {}),
  headOf("edits")("reverse-slice", {}),
];

const REPEATS: readonly Mark[] = [
  NO_MARK,
  { text: "every 1/32 x8", detail: { every: ticksOf("1/32"), count: 8 } },
  { text: "every 1/16", detail: { every: ticksOf("1/16") } },
];

const FADES: readonly Mark[] = [NO_MARK, { text: "fade 5ms", detail: { fade: 5 } }];

const BYTES: readonly Head[] = [
  headOf("controls")("0", { value: 0 }),
  headOf("controls")("127", { value: 127 }),
  headOf("controls")("64", { value: 64 }),
];

const SLIDES: readonly Head[] = [headOf("controls")("0 -> 127", { value: 0, target: 127 })];

const RAMPS: readonly Head[] = [
  headOf("controls")("+0.5st", { value: 0.5 }),
  headOf("controls")("-2st -> 0st", { value: -2, target: 0 }),
];

const VALUES: readonly WrittenLength[] = pipe(
  Str.split("1/4 1/8 1/16 1/32 3/32 3/16 3/8 1/2 2/8 3/4 1/1 3/2", " "),
  Arr.map((text) => ({ text, ticks: ticksOf(text) })),
);

const NO_VALUE: WrittenLength = { text: "", ticks: NO_LENGTH };

const NO_TIME: WrittenLength = { text: "0/1", ticks: NO_LENGTH };

const RATIOS: Readonly<Record<string, Pick<Bar["meter"], "numerator" | "denominator">>> = {
  "3:2": { numerator: 2, denominator: 3 },
  "5:4": { numerator: 4, denominator: 5 },
};

const NO_METER: Meter = {
  text: "",
  length: NO_LENGTH,
  detail: { numerator: 0, denominator: 0, groups: [] },
};

const COMMON_TIME: Meter = {
  text: "4/4",
  length: WHOLE,
  detail: { numerator: 4, denominator: 4, groups: [] },
};

const NEW_METERS: readonly Meter[] = [
  COMMON_TIME,
  {
    text: "7/8 (2+2+3)",
    length: ticksOf("7/8"),
    detail: { numerator: 7, denominator: 8, groups: groupsOf("2+2+3") },
  },
  {
    text: "5/4 (3+2)",
    length: ticksOf("5/4"),
    detail: { numerator: 5, denominator: 4, groups: groupsOf("3+2") },
  },
  {
    text: "6/8",
    length: ticksOf("6/8"),
    detail: { numerator: 6, denominator: 8, groups: [] },
  },
];

const steady = (bpm: number): TempoMark => ({
  header: `${String(bpm)}bpm`,
  from: bpm,
  target: bpm,
  over: NO_LENGTH,
  steps: [],
});

const NO_TEMPO: TempoMark = { ...steady(NO_TARGET), header: "" };

/** @hime5 fumx.read-song.read-song-test.bpm */
const BPM = 120;

/** @hime5 fumx.read-song.read-song-test.slow */
const SLOW = 90;

/** @hime5 fumx.read-song.read-song-test.fast */
const FAST = 150.5;

/** @hime5 fumx.read-song.read-song-test.plain-tempo */
const PLAIN_TEMPO = steady(BPM);

const NEW_TEMPOS: readonly TempoMark[] = [
  PLAIN_TEMPO,
  steady(FAST),
  { header: "90bpm -> 120bpm over 2bar", from: 90, target: 120, over: 2, steps: [] },
  { header: "180bpm -> 60bpm over 4bar", from: 180, target: 60, over: 4, steps: [] },
  { header: "100bpm -> 130bpm over 1bar", from: 100, target: 130, over: 1, steps: [] },
  {
    ...NO_TEMPO,
    steps: [
      { bpm: BPM, target: NO_TARGET },
      { bpm: SLOW, target: FAST },
    ],
  },
  {
    ...NO_TEMPO,
    steps: [
      { bpm: SLOW, target: FAST },
      { bpm: BPM, target: NO_TARGET },
    ],
  },
];

const NO_NAME: Name = { text: "", value: UNSET };

const SECTIONS: readonly Name[] = [
  NO_NAME,
  { text: "verse", value: "verse" },
  { text: "chorus-2", value: "chorus-2" },
  { text: "mark", value: "mark" },
];

const MARKS: readonly Name[] = [
  NO_NAME,
  { text: '"start"', value: "start" },
  { text: String.raw`"Odd \"meter\""`, value: 'Odd "meter"' },
];

const AUTOMATIONS: readonly Mark[] = [
  NO_MARK,
  {
    text: "automate keys.volume -12dB -> 0dB over 2bar",
    detail: {
      target: "keys",
      parameter: "volume",
      from: { unit: "decibels", value: -12 },
      to: { unit: "decibels", value: 0 },
      bars: 2,
      curve: "linear",
    },
  },
  {
    text: "automate lead.pan -50% -> 50% over 1bar curve exp",
    detail: {
      target: "lead",
      parameter: "pan",
      from: { unit: "share", value: -0.5 },
      to: { unit: "share", value: 0.5 },
      bars: 1,
      curve: "exp",
    },
  },
];

const NO_SHAPES: readonly Shape[] = [];

const NO_HEADS: readonly Head[] = [];

const NO_MARKS: readonly Mark[] = [];

const isRest = ({ heads }: Shape): boolean => Arr.isReadonlyArrayEmpty(heads);

const ratioOf = ({ ratio }: Shape): Pick<Bar["meter"], "numerator" | "denominator"> =>
  Option.getOrElse(Rec.get(RATIOS, ratio), () => ({
    numerator: WHOLE_TERM,
    denominator: WHOLE_TERM,
  }));

const lengthOf = (shape: Shape): number => {
  const { numerator, denominator } = ratioOf(shape);
  const inside = Num.sumAll(pipe(shape.inner, Arr.map(lengthOf)));
  return shape.value.ticks + (inside * numerator) / denominator;
};

const divisorOf = (left: number, right: number): number => {
  if (right === NO_LENGTH) {
    return left;
  }
  return divisorOf(right, left % right);
};

const fractionOf = (ticks: number): string => {
  const divisor = divisorOf(ticks, WHOLE);
  return `${String(ticks / divisor)}/${String(WHOLE / divisor)}`;
};

const saidIn = (words: readonly string[]): string =>
  pipe(words, Arr.filter(Str.isNonEmpty), Arr.join(" "));

const inOrder = (parts: readonly Written[]): Written => {
  const [[, length], placed] = Arr.mapAccum(
    parts,
    [NO_LENGTH, NO_LENGTH] as readonly [number, number],
    ([column, start], part) => [
      [column + part.text.length + ", ".length, start + part.length] as const,
      pipe(
        part.heard,
        Arr.map((one) => ({ ...one, column: one.column + column, start: one.start + start })),
      ),
    ],
  );
  const texts = pipe(
    parts,
    Arr.map(({ text }) => text),
  );
  return { text: Arr.join(texts, ", "), length, heard: Arr.flatten(placed) };
};

const headsText = (heads: readonly Head[]): string => {
  const names = pipe(
    heads,
    Arr.map(({ text }) => text),
    Arr.join(" "),
  );
  if (heads.length === BARE_NOTE) {
    return "rest";
  }
  if (heads.length === LONE_HEAD) {
    return names;
  }
  return `[${names}]`;
};

const heardOf = (shape: Shape, last: number): readonly Heard[] => {
  const { ticks } = shape.value;
  const [, heard] = Arr.mapAccum(
    shape.heads,
    Math.min(LAST_OFFSET, shape.heads.length - LAST_OFFSET),
    (column, { list, text, detail }) => {
      const details = [...shape.marks, shape.release];
      return [
        column + text.length + SEPARATOR,
        {
          list,
          what: text,
          column,
          start: SONG_START,
          length: ticks,
          sounding: ticks - last + last * shape.gate.share,
          detail: pipe(
            [
              DEFAULTS[list],
              detail,
              ...pipe(
                details,
                Arr.map((mark) => mark.detail),
              ),
            ],
            Arr.flatMap(Rec.toEntries),
            Rec.fromEntries,
          ),
        },
      ];
    },
  );
  return heard;
};

const marksText = (marks: readonly Mark[]): string =>
  saidIn(
    pipe(
      marks,
      Arr.map(({ text }) => text),
    ),
  );

const writtenWhole = (shape: Shape): Written => {
  if (shape.ratio === "") {
    return {
      text: saidIn([
        headsText(shape.heads),
        shape.value.text,
        marksText(shape.marks),
        shape.gate.text,
        shape.release.text,
      ]),
      length: shape.value.ticks,
      heard: heardOf(shape, shape.value.ticks),
    };
  }
  const opening = `tuplet ${shape.ratio} { `;
  const inside = inOrder(pipe(shape.inner, Arr.map(writtenWhole)));
  const { numerator, denominator } = ratioOf(shape);
  const scale = (ticks: number): number => (ticks * numerator) / denominator;
  return {
    text: `${opening}${inside.text} }`,
    length: scale(inside.length),
    heard: pipe(
      inside.heard,
      Arr.map((one) => ({
        ...one,
        column: one.column + opening.length,
        start: scale(one.start),
        length: scale(one.length),
        sounding: scale(one.sounding),
      })),
    ),
  };
};

const writtenPiece =
  (shape: Shape, pieces: readonly Piece[]) =>
  (piece: Piece, index: number): Placed => {
    const isFirst = index === FIRST_PIECE;
    const lengths = pipe(
      pieces,
      Arr.map(({ length }) => length),
    );
    const opened = pipe(
      Option.liftPredicate(shape, () => isFirst),
      Option.map(({ marks }) => marksText(marks)),
      Option.getOrElse(() => ""),
    );
    const closed = pipe(
      Option.liftPredicate("tie", () => index < pieces.length - LAST_OFFSET),
      Option.getOrElse(() => saidIn([shape.gate.text, shape.release.text])),
    );
    const held = { ...shape, value: { ...shape.value, ticks: Num.sumAll(lengths) } };
    const last = Option.getOrElse(Arr.last(lengths), () => NO_LENGTH);
    const text = saidIn([headsText(shape.heads), fractionOf(piece.length), opened]);
    if (isRest(shape)) {
      return { frame: piece.frame, written: { text, length: piece.length, heard: [] } };
    }
    return {
      frame: piece.frame,
      written: {
        text: saidIn([text, closed]),
        length: piece.length,
        heard: pipe(
          heardOf(held, last),
          Arr.filter(() => isFirst),
        ),
      },
    };
  };

const piecesOf = (frames: readonly Frame[], at: number, length: number): readonly Piece[] =>
  pipe(
    frames,
    Arr.map((frame) => {
      const start = Math.max(at, frame.start);
      const end = Math.min(at + length, frame.start + frame.length);
      return { frame, start, length: end - start };
    }),
    Arr.filter(
      (piece) =>
        piece.length > NO_LENGTH ||
        (piece.length === length && at < piece.frame.start + piece.frame.length),
    ),
  );

const placedIn =
  (frames: readonly Frame[]) =>
  (line: string, shapes: readonly Shape[]): readonly Placed[] => {
    const [, placed] = Arr.mapAccum(
      shapes,
      SONG_START,
      (at, shape): [number, readonly Placed[]] => {
        const length = lengthOf(shape);
        const pieces = piecesOf(frames, at, length);
        const covered = Num.sumAll(
          pipe(
            pieces,
            Arr.map((piece) => piece.length),
          ),
        );
        const whole = pipe(
          Arr.head(pieces),
          Option.filter((piece) => piece.length === length),
        );
        if (Option.isSome(whole)) {
          return [at + length, [{ frame: whole.value.frame, written: writtenWhole(shape) }]];
        }
        if (shape.ratio === "" && (isRest(shape) || Arr.contains(TIED, line))) {
          return [at + covered, pipe(pieces, Arr.map(writtenPiece(shape, pieces)))];
        }
        return [at, []];
      },
    );
    return Arr.flatten(placed);
  };

const writtenLine =
  (placed: readonly Placed[]) =>
  (frame: Frame): Option.Option<Written> => {
    const parts = pipe(
      placed,
      Arr.filter((one) => one.frame === frame),
      Arr.map(({ written }) => written),
    );
    const { length } = inOrder(parts);
    const rest = {
      text: `rest ${fractionOf(frame.length - length)}`,
      length: NO_LENGTH,
      heard: [],
    };
    if (parts.length === BARE_NOTE) {
      return Option.none();
    }
    if (length === frame.length) {
      return Option.some(inOrder(parts));
    }
    return Option.some(inOrder([...parts, rest]));
  };

const framesOf = (bars: readonly BarPlan[]): readonly Frame[] => {
  const [, frames] = Arr.mapAccum(
    bars,
    { start: SONG_START, length: NO_LENGTH, index: OPENING_BAR },
    ({ start, length, index }, bar) => {
      const kept = Math.max(bar.meter.length, length * Number(bar.meter.text === ""));
      return [
        { start: start + kept, length: kept, index: index + BAR_STEP },
        { ...bar, index, start, length: kept },
      ];
    },
  );
  return frames;
};

const hasTempo = ({ tempo }: BarPlan): boolean =>
  Str.isNonEmpty(tempo.header) || Arr.isReadonlyArrayNonEmpty(tempo.steps);

const namedAfter = (word: string, text: string): string => {
  if (text === "") {
    return "";
  }
  return `${word} ${text}`;
};

const stepText = ({ bpm, target }: TempoStep, length: number): string => {
  if (target === NO_TARGET) {
    return `${String(bpm)}bpm ${fractionOf(length)}`;
  }
  return `${String(bpm)}bpm -> ${String(target)}bpm ${fractionOf(length)}`;
};

const openingOf = (frame: Frame): readonly string[] => {
  const { meter, tempo, section, mark, automation, length } = frame;
  const head = saidIn([
    "bar",
    namedAfter("meter", meter.text),
    namedAfter("tempo", tempo.header),
    namedAfter("section", section.text),
    namedAfter("mark", mark.text),
    "{",
  ]);
  const steps = pipe(
    tempo.steps,
    Arr.map((step) => stepText(step, length / tempo.steps.length)),
  );
  const tempoLine = pipe(steps, Arr.join(", "), Str.replace(/^(?=.)/u, "  tempo: "));
  const automated = pipe(automation.text, Str.replace(/^(?=.)/u, "  "));
  return [head, ...pipe([tempoLine, automated], Arr.filter(Str.isNonEmpty))];
};

const factOf =
  ({ text, track, detail }: Line, frame: Frame, line: number) =>
  (heard: Heard): Fact => {
    const place = {
      list: heard.list,
      bar: frame.index,
      offset: heard.start,
      start: frame.start + heard.start,
      length: heard.length,
      sounding: heard.sounding,
      detail: { ...detail, ...heard.detail },
    };
    if (heard.list === "controls") {
      return { what: track, line: UNPLACED, column: UNPLACED, ...place };
    }
    return {
      what: `${track} ${heard.what}`,
      line,
      column: `  ${text}: `.length + heard.column + SEPARATOR,
      ...place,
    };
  };

/** @hime5 fumx.read-song.read-song-test.score */
interface Score {
  readonly text: string;
  readonly facts: readonly Fact[];
}

const barsOf = ({ first, later }: Plan): readonly BarPlan[] => [first, ...later];

const scoreOf = (plan: Plan): Score => {
  const frames = framesOf(barsOf(plan));
  const lines = pipe(
    Rec.toEntries(LINES),
    Arr.map(([name, line]) => {
      const shapes = Option.getOrElse(Rec.get(plan.lines, name), () => NO_SHAPES);
      return { line, writtenIn: writtenLine(placedIn(frames)(name, shapes)) };
    }),
  );
  const [, written] = Arr.mapAccum(frames, HEADER.length + SEPARATOR, (at, frame) => {
    const opening = openingOf(frame);
    const played = pipe(
      lines,
      Arr.map(({ line, writtenIn }) => Option.map(writtenIn(frame), (one) => ({ line, one }))),
      Arr.getSomes,
    );
    const texts = pipe(
      played,
      Arr.map(({ line, one }) => `  ${line.text}: ${one.text}`),
    );
    const facts = pipe(
      played,
      Arr.flatMap(({ line, one }, index) =>
        pipe(one.heard, Arr.map(factOf(line, frame, at + opening.length + index))),
      ),
    );
    const all = [...opening, ...texts, "}"];
    return [at + all.length, { all, facts }];
  });
  const texts = pipe(
    written,
    Arr.flatMap(({ all }) => all),
  );
  return {
    text: Arr.join([...HEADER, ...texts, ""], "\n"),
    facts: pipe(
      written,
      Arr.flatMap(({ facts }) => facts),
    ),
  };
};

const orUnset = <Content>(option: Option.Option<Content>): Content | string =>
  Option.getOrElse(option, () => UNSET);

const tempoAt = (frames: readonly Frame[], frame: Frame): Detail => {
  const own = pipe(
    frames,
    Arr.findLast((one) => one.index <= frame.index && hasTempo(one)),
    Option.getOrElse(() => frame),
  );
  const { from, target, over, steps } = own.tempo;
  const later = frame.index - own.index;
  const first = pipe(
    Arr.head(steps),
    Option.filter(() => later === NO_TARGET),
  );
  const last = pipe(
    Arr.last(steps),
    Option.map((step) => step.target + step.bpm * Number(step.target === NO_TARGET)),
    Option.getOrElse(() => target),
  );
  if (Option.isSome(first)) {
    return { bpm: first.value.bpm, ramp: UNSET };
  }
  if (later < over) {
    return {
      bpm: from + ((target - from) * later) / over,
      ramp: { bpm: target, bars: over - later },
    };
  }
  return { bpm: last, ramp: UNSET };
};

const meterAt = (frames: readonly Frame[], frame: Frame): Meter["detail"] =>
  pipe(
    frames,
    Arr.findLast((one) => one.index <= frame.index && Str.isNonEmpty(one.meter.text)),
    Option.getOrElse(() => frame),
  ).meter.detail;

const barFactsOf = (frames: readonly Frame[]): readonly Detail[] =>
  pipe(
    frames,
    Arr.map((frame) => ({
      index: frame.index,
      start: frame.start,
      length: frame.length,
      meter: meterAt(frames, frame),
      tempo: tempoAt(frames, frame),
      steps: pipe(
        frame.tempo.steps,
        Arr.map(({ bpm, target }, index) => {
          const length = frame.length / frame.tempo.steps.length;
          return {
            offset: index * length,
            length,
            bpm,
            target: orUnset(Option.liftPredicate(target, (one) => one > NO_TARGET)),
          };
        }),
      ),
      section: frame.section.value,
      mark: frame.mark.value,
    })),
  );

type Timed = Pick<
  Note,
  "track" | "sourceLine" | "sourceColumn" | "bar" | "offset" | "start" | "length" | "gate"
>;

const heardIn =
  (list: EventList) =>
  (what: string, timed: Timed, detail: Detail): Fact => ({
    list,
    what: `${timed.track} ${what}`,
    line: timed.sourceLine,
    column: timed.sourceColumn,
    bar: timed.bar,
    offset: timed.offset,
    start: timed.start,
    length: timed.length,
    sounding: Math.round(timed.length * timed.gate),
    detail,
  });

const barStart = ({ bars }: Song, index: number): number =>
  pipe(
    Arr.get(bars, index - BAR_STEP),
    Option.map(({ start }) => start),
    Option.getOrElse(() => SONG_START),
  );

const controllerOf = (controller: Control["controller"]): Detail => {
  if (controller.kind === "pressure") {
    return { ...controller, midi: orUnset(controller.midi) };
  }
  return controller;
};

/** @hime5 fumx.read-song.read-song-test.facts */
type Facts = Readonly<Record<EventList, readonly unknown[]>> &
  Readonly<{ bars: readonly unknown[]; automations: readonly unknown[] }>;

const barFacts = ({ tempo, tempoSteps, section, mark, ...bar }: Bar): Detail => ({
  ...bar,
  tempo: { bpm: tempo.bpm, ramp: orUnset(tempo.ramp) },
  steps: pipe(
    tempoSteps,
    Arr.map((step) => ({ ...step, target: orUnset(step.target) })),
  ),
  section: orUnset(section),
  mark: orUnset(mark),
});

const noteFact = (note: Note): Fact =>
  heardIn("notes")(note.spelling, note, {
    ...Struct.pick(note, ["midi", "cents", "velocity", "bend"]),
    release: orUnset(note.releaseVelocity),
    articulation: orUnset(note.articulation),
    lyric: orUnset(note.lyric),
  });

const hitFact = (hit: Hit): Fact =>
  heardIn("hits")(
    hit.voice,
    { ...hit, gate: FULL_GATE },
    {
      ...Struct.pick(hit, ["velocity", "bend"]),
      release: orUnset(hit.releaseVelocity),
    },
  );

const sliceFact = (slice: Slice): Fact =>
  heardIn("slices")(
    `${slice.sample}.slice(${String(slice.index)})`,
    { ...slice, gate: FULL_GATE },
    {
      ...Struct.pick(slice, ["sample", "index", "velocity"]),
      params: pipe(
        slice.params,
        Arr.map(({ kind }) => kind),
      ),
    },
  );

const editFact = (edit: Edit): Fact => {
  const every = pipe(
    edit.every,
    Option.map(({ ticks }) => ticks),
  );
  const count = pipe(
    edit.every,
    Option.flatMap((repeat) => repeat.count),
  );
  return heardIn("edits")(
    edit.edit,
    { ...edit, gate: FULL_GATE },
    {
      every: orUnset(every),
      count: orUnset(count),
      fade: orUnset(edit.fadeMilliseconds),
    },
  );
};

const controlFact =
  (song: Song) =>
  (control: Control): Fact => ({
    list: "controls",
    what: control.track,
    line: UNPLACED,
    column: UNPLACED,
    bar: control.bar,
    offset: control.start - barStart(song, control.bar),
    start: control.start,
    length: control.length,
    sounding: control.length,
    detail: {
      ...controllerOf(control.controller),
      value: control.value,
      target: orUnset(control.target),
    },
  });

const songFactsOf = (song: Song): Facts => ({
  bars: pipe(song.bars, Arr.map(barFacts)),
  notes: pipe(song.notes, Arr.map(noteFact)),
  hits: pipe(song.hits, Arr.map(hitFact)),
  slices: pipe(song.slices, Arr.map(sliceFact)),
  edits: pipe(song.edits, Arr.map(editFact)),
  controls: pipe(song.controls, Arr.map(controlFact(song))),
  automations: song.automations,
});

const expectedOf = (plan: Plan): Facts => {
  const frames = framesOf(barsOf(plan));
  const { facts } = scoreOf(plan);
  const listed = (list: EventList): readonly Fact[] =>
    pipe(
      facts,
      Arr.filter((fact) => fact.list === list),
    );
  return {
    bars: barFactsOf(frames),
    notes: listed("notes"),
    hits: listed("hits"),
    slices: listed("slices"),
    edits: listed("edits"),
    controls: listed("controls"),
    automations: pipe(
      frames,
      Arr.filter(({ automation }) => Str.isNonEmpty(automation.text)),
      Arr.map(({ automation, index, start }) => ({ ...automation.detail, bar: index, start })),
    ),
  };
};

const barsUnder =
  (frames: readonly Frame[]) =>
  ({ start, length }: Fact): number =>
    pipe(
      frames,
      Arr.filter((frame) => frame.start < start + length && start < frame.start + frame.length),
    ).length;

/** @hime5 fumx.read-song.read-song-test.long */
const LONG = 3;

const statesOf = (plan: Plan): readonly string[] => {
  const { text, facts } = scoreOf(plan);
  const frames = framesOf(barsOf(plan));
  const spans = pipe(facts, Arr.map(barsUnder(frames)));
  const says = (word: string): boolean => Str.includes(word)(text);
  return pipe(
    {
      "a sound over a bar line": pipe(
        spans,
        Arr.some((bars) => bars > OPENING_BAR),
      ),
      "a sound over three bars": pipe(
        spans,
        Arr.some((bars) => bars >= LONG),
      ),
      "a sound of no length": pipe(
        facts,
        Arr.some(({ length }) => length === NO_LENGTH),
      ),
      "a chord": says(": [") || says(", ["),
      "a tuplet": says("tuplet"),
      "a tuplet in a tuplet": says("{ tuplet"),
      "a tempo that ramps over bars": says("over 4bar"),
      "a tempo that changes in a bar": says("  tempo: "),
      "a bar that keeps the meter": pipe(
        plan.later,
        Arr.some(({ meter }) => Str.isEmpty(meter.text)),
      ),
      "a bar that changes the meter": pipe(
        plan.later,
        Arr.some(({ meter }) => Str.isNonEmpty(meter.text)),
      ),
      "a mark with a quote": says(String.raw`\"`),
      "an automation": says("automate"),
      "a controller": says("keys.cc"),
      "a pitch bend that slides": says("st -> 0st"),
      "an edit that repeats": says("x8"),
    },
    Rec.filter(Boolean),
    Rec.keys,
  );
};

/** @hime5 fumx.read-song.read-song-test.closing */
interface Closing {
  readonly values: Arbitrary<WrittenLength>;
  readonly gates: Arbitrary<Gate>;
  readonly releases: Arbitrary<Mark>;
}

const leafOf = (
  heads: Arbitrary<readonly Head[]>,
  marks: Arbitrary<readonly Mark[]>,
  closing: Closing,
): Arbitrary<Shape> =>
  record({
    ratio: constantFrom(""),
    inner: constantFrom(NO_SHAPES),
    heads,
    value: closing.values,
    marks,
    gate: closing.gates,
    release: closing.releases,
  });

/** @hime5 fumx.read-song.read-song-test.unmarked */
const unmarked = constantFrom(NO_MARKS);

const open: Closing = {
  values: constantFrom(...VALUES),
  gates: constantFrom(NO_GATE),
  releases: constantFrom(NO_MARK),
};

const voiced: Closing = {
  values: constantFrom(...VALUES, NO_TIME),
  gates: constantFrom(...GATES),
  releases: constantFrom(...RELEASES),
};

/** @hime5 fumx.read-song.read-song-test.rest */
const rest = leafOf(constantFrom(NO_HEADS), unmarked, open);

const lineOf = (shape: Arbitrary<Shape>): Arbitrary<readonly Shape[]> =>
  array(oneof({ arbitrary: shape, weight: LONG }, rest), { maxLength: MOST.shapes });

const tupletOf = (inner: Arbitrary<Shape>): Arbitrary<Shape> =>
  record({
    ratio: constantFrom(...Rec.keys(RATIOS)),
    inner: array(inner, { minLength: FEWEST_INNER, maxLength: MOST.grouped }),
    heads: constantFrom(NO_HEADS),
    value: constantFrom(NO_VALUE),
    marks: unmarked,
    gate: open.gates,
    release: open.releases,
  });

const voiceOf = (leaf: Arbitrary<Shape>): Arbitrary<readonly Shape[]> => {
  const plain = oneof(leaf, rest);
  const nested = tupletOf(oneof(plain, tupletOf(plain)));
  return lineOf(oneof({ arbitrary: leaf, weight: LONG }, nested));
};

/** @hime5 fumx.read-song.read-song-test.pitch */
const pitch = constantFrom(...PITCHES);

/** @hime5 fumx.read-song.read-song-test.heads */
const heads = oneof(
  tuple(pitch),
  uniqueArray(pitch, {
    minLength: 2,
    maxLength: MOST.pitches,
    selector: ({ height }) => height,
  }),
);

/** @hime5 fumx.read-song.read-song-test.sung */
const sung = tuple(
  constantFrom(...VELOCITIES),
  constantFrom(...STYLES),
  constantFrom(...LYRICS),
  constantFrom(...BENDS),
);

/** @hime5 fumx.read-song.read-song-test.struck */
const struck = tuple(constantFrom(...VELOCITIES), constantFrom(...BENDS));

/** @hime5 fumx.read-song.read-song-test.notes */
const notes = voiceOf(leafOf(heads, sung, voiced));

/** @hime5 fumx.read-song.read-song-test.cut */
const cut = leafOf(
  tuple(constantFrom(...CUTS)),
  tuple(constantFrom(...VELOCITIES), constantFrom(...TURNS)),
  open,
);

/** @hime5 fumx.read-song.read-song-test.edit */
const edit = leafOf(
  tuple(constantFrom(...EDITS)),
  tuple(constantFrom(...REPEATS), constantFrom(...FADES)),
  open,
);

const controlOf = (values: readonly Head[]): Arbitrary<readonly Shape[]> => {
  const value = tuple(constantFrom(...values));
  return lineOf(leafOf(value, unmarked, open));
};

const barOf = (meters: readonly Meter[], tempos: readonly TempoMark[]): Arbitrary<BarPlan> =>
  record({
    meter: constantFrom(...meters),
    tempo: constantFrom(...tempos),
    section: constantFrom(...SECTIONS),
    mark: constantFrom(...MARKS),
    automation: constantFrom(...AUTOMATIONS),
  });

/** @hime5 fumx.read-song.read-song-test.following */
const following = barOf([NO_METER, ...NEW_METERS], [NO_TEMPO, ...NEW_TEMPOS]);

/** @hime5 fumx.read-song.read-song-test.kick-leaf */
const kick = leafOf(tuple(constantFrom(KICK)), struck, { ...voiced, gates: open.gates });

/** @hime5 fumx.read-song.read-song-test.snare-leaf */
const snare = leafOf(tuple(constantFrom(SNARE)), struck, { ...voiced, gates: open.gates });

/** @hime5 fumx.read-song.read-song-test.lines */
const lines = record({
  kicks: voiceOf(kick),
  snares: voiceOf(snare),
  keys: notes,
  lead: notes,
  loop: voiceOf(oneof(cut, edit)),
  pedal: controlOf([...BYTES, ...SLIDES]),
  bends: controlOf(RAMPS),
  touch: controlOf(BYTES),
  press: controlOf([...BYTES, ...SLIDES]),
  programs: controlOf(BYTES),
});

oracleProperty({
  id: "fumx.read-song.bars",
  owns: ["src/read-song/read-song.ts#readSong"],
  law: {
    statement:
      "Each sound, controller and automation of a song starts where the bars and values before it end, lasts its value through ties and tuplets, and keeps what was written for it and where",
    authority: "libs/fumx/skills/write-songs/SKILL.md",
    limits:
      "plain bars of up to five meters without computed values, imports or plugins; tuplets of three in two and five in four, nested once",
  },
  histories: {
    arbitrary: record({
      first: barOf(NEW_METERS, NEW_TEMPOS),
      later: array(following, { maxLength: MOST.bars - OPENING_BAR }),
      lines,
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: [
      "a sound over a bar line",
      "a sound over three bars",
      "a sound of no length",
      "a chord",
      "a tuplet",
      "a tuplet in a tuplet",
      "a tempo that ramps over bars",
      "a tempo that changes in a bar",
      "a bar that keeps the meter",
      "a bar that changes the meter",
      "a mark with a quote",
      "an automation",
      "a controller",
      "a pitch bend that slides",
      "an edit that repeats",
    ],
  },
  model: expectedOf,
  reached: statesOf,
  driver: (plan, observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const { text } = scoreOf(plan);
        const source = yield* readSong({ path: PATH, read: () => Effect.succeed(text) });
        if (source.status === "invalid") {
          observe("refused", { text, issues: source.issues });
          return;
        }
        const facts = songFactsOf(source.song);
        for (const [checkpoint, value] of Rec.toEntries(facts)) {
          observe(checkpoint, value);
        }
      }),
    ),
  check: (_plan, observations, expected) =>
    differs(
      "bars",
      "every sound starts where the ones before it end and keeps what was written",
      observations,
      pipe(
        Rec.toEntries(expected),
        Arr.map(([checkpoint, value]) => ({ checkpoint, value })),
      ),
    ) ?? pass,
});

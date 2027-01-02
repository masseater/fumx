import { differs, oracleProperty, pass } from "@tanstack/oracles";
import {
  Array as Arr,
  Effect,
  Number as Num,
  Option,
  Order,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import { array, constantFrom, integer, oneof, record, uniqueArray } from "fast-check";
import type { Arbitrary } from "fast-check";
import { writeMidi } from "midi-file";
import type { MidiEvent } from "midi-file";

import { midiToFumx } from "#/convert-midi/index.ts";
import { readSong } from "#/read-song/index.ts";
import type { Controller, Song } from "#/song/index.ts";
import { compareWithSong } from "#/timeline/index.ts";
import type { Comparison } from "#/timeline/index.ts";

import { LABELS, PLACES, PROGRAMS, VOICES, WORDS } from "./midi-to-fumx.test.fixture.ts";
import type { Label, Words } from "./midi-to-fumx.test.fixture.ts";
import { convertMidiFile } from "./midi-to-fumx.ts";

/** @hime5 fumx.midi-to-fumx-test.path */
const PATH = "/song.fumx";

/** @hime5 fumx.midi-to-fumx-test.title */
const TITLE = "fixture";

/** @hime5 fumx.midi-to-fumx-test.runs */
const RUNS = 100;

/** @hime5 fumx.midi-to-fumx-test.song-start */
const SONG_START = 0;

/** @hime5 fumx.midi-to-fumx-test.on-grid */
const ON_GRID = 0;

/** @hime5 fumx.midi-to-fumx-test.no-length */
const NO_LENGTH = 0;

/** @hime5 fumx.midi-to-fumx-test.no-count */
const NO_COUNT = 0;

/** @hime5 fumx.midi-to-fumx-test.first-track */
const FIRST_TRACK = 0;

/** @hime5 fumx.midi-to-fumx-test.first-program */
const FIRST_PROGRAM = 0;

/** @hime5 fumx.midi-to-fumx-test.first-channel */
const FIRST_CHANNEL = 0;

/** @hime5 fumx.midi-to-fumx-test.file-start */
const FILE_START = 0;

/** @hime5 fumx.midi-to-fumx-test.file-edge */
const FILE_EDGE = 0;

/** @hime5 fumx.midi-to-fumx-test.even-choice */
const EVEN_CHOICE = 0;

/** @hime5 fumx.midi-to-fumx-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx.midi-to-fumx-test.smallest-change */
const SMALLEST_CHANGE = 1;

/** @hime5 fumx.midi-to-fumx-test.second-channel */
const SECOND_CHANNEL = 1;

/** @hime5 fumx.midi-to-fumx-test.one-tick */
const ONE_TICK = 1;

/** @hime5 fumx.midi-to-fumx-test.odd-choice */
const ODD_CHOICE = 1;

/** @hime5 fumx.midi-to-fumx-test.lowest-number */
const LOWEST_NUMBER = 1;

/** @hime5 fumx.midi-to-fumx-test.lone-track */
const LONE_TRACK = 1;

/** @hime5 fumx.midi-to-fumx-test.following-step */
const FOLLOWING_STEP = 1;

/** @hime5 fumx.midi-to-fumx-test.fewest-tracks */
const FEWEST_TRACKS = 1;

/** @hime5 fumx.midi-to-fumx-test.code-parts */
const CODE_PARTS = 1;

/** @hime5 fumx.midi-to-fumx-test.channel-offset */
const CHANNEL_OFFSET = 1;

/** @hime5 fumx.midi-to-fumx-test.default-bend-range */
const DEFAULT_BEND_RANGE = 2;

/** @hime5 fumx.midi-to-fumx-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx.midi-to-fumx-test.most */
const MOST = {
  tracks: 3,
  channels: 2,
  notes: 5,
  changes: 5,
  points: 2,
  texts: 3,
  rare: 8,
  bends: 4,
};

/** @hime5 fumx.midi-to-fumx-test.whole */
const WHOLE = 129_024_000;

/** @hime5 fumx.midi-to-fumx-test.quarters */
const QUARTERS = 4;

/** @hime5 fumx.midi-to-fumx-test.twelfths */
const TWELFTHS = 12;

/** @hime5 fumx.midi-to-fumx-test.minute */
const MINUTE = 60_000_000;

/** @hime5 fumx.midi-to-fumx-test.calm */
const CALM = 500_000;

/** @hime5 fumx.midi-to-fumx-test.full */
const FULL = 127;

/** @hime5 fumx.midi-to-fumx-test.neutral */
const NEUTRAL = 64;

/** @hime5 fumx.midi-to-fumx-test.drums */
const DRUMS = 9;

/** @hime5 fumx.midi-to-fumx-test.cents-per-semitone */
const CENTS_PER_SEMITONE = 100;

/** @hime5 fumx.midi-to-fumx-test.plain-ppq */
const PLAIN_PPQ = 100;

/** @hime5 fumx.midi-to-fumx-test.long-tail */
const LONG_TAIL = 100;

/** @hime5 fumx.midi-to-fumx-test.bend-half */
const BEND_HALF = 8192;

/** @hime5 fumx.midi-to-fumx-test.bend-steps */
const BEND_STEPS = BEND_HALF * CENTS_PER_SEMITONE;

/** @hime5 fumx.midi-to-fumx-test.steps-of-twelve-decimals */
const STEPS_OF_TWELVE_DECIMALS = 8;

/** @hime5 fumx.midi-to-fumx-test.header */
const HEADER = 14;

/** @hime5 fumx.midi-to-fumx-test.size-at */
const SIZE_AT = 4;

/** @hime5 fumx.midi-to-fumx-test.chunk-head */
const CHUNK_HEAD = 8;

/** @hime5 fumx.midi-to-fumx-test.order */
const ORDER = { off: 0, change: 1, on: 2, lateOff: 3 };

const numbersOf = (names: Readonly<Record<string, string>>): readonly number[] =>
  pipe(Rec.keys(names), Arr.map(Number));

/** @hime5 fumx.midi-to-fumx-test.pitches */
const PITCHES = numbersOf(VOICES);

/** @hime5 fumx.midi-to-fumx-test.lengths */
const LENGTHS = Rec.values({ none: 0, sixteenth: 3, third: 4, beat: 12, bar: 48, long: 60 });

/** @hime5 fumx.midi-to-fumx-test.resolutions */
const RESOLUTIONS = Rec.values({ coarse: 96, usual: 480, fine: 960, uneven: 110 });

/** @hime5 fumx.midi-to-fumx-test.numerators */
const NUMERATORS = Rec.values({ none: 0, two: 2, three: 3, four: 4, seven: 7 });

/** @hime5 fumx.midi-to-fumx-test.denominators */
const DENOMINATORS = Rec.values({ whole: 1, half: 2, quarter: 4, eighth: 8 });

/** @hime5 fumx.midi-to-fumx-test.tempos */
const TEMPOS = Rec.values({
  calm: CALM,
  brisk: 400_000,
  odd: 476_191,
  none: 0,
  slowest: 16_777_215,
});

type WithoutDelta<Event> = Event extends MidiEvent ? Omit<Event, "deltaTime"> : never;

/** @hime5 fumx.midi-to-fumx-test.body */
type Body = WithoutDelta<MidiEvent>;

/** @hime5 fumx.midi-to-fumx-test.timed */
interface Timed {
  readonly at: number;
}

/** @hime5 fumx.midi-to-fumx-test.note */
interface Note extends Timed {
  readonly length: number;
  readonly pitch: number;
  readonly velocity: number;
  readonly release: number;
  readonly isEnded: boolean;
}

/** @hime5 fumx.midi-to-fumx-test.change */
interface Change extends Timed {
  readonly kind: string;
  readonly number: number;
  readonly value: number;
  readonly fine: number;
  readonly bend: number;
  readonly program: number;
  readonly pitch: number;
}

/** @hime5 fumx.midi-to-fumx-test.channel */
interface Channel {
  readonly channel: number;
  readonly notes: readonly Note[];
  readonly changes: readonly Change[];
}

/** @hime5 fumx.midi-to-fumx-test.spoken */
interface Spoken extends Timed {
  readonly words: Words;
}

/** @hime5 fumx.midi-to-fumx-test.track */
interface Track {
  readonly label: Option.Option<Label>;
  readonly channels: readonly Channel[];
  readonly lyrics: readonly Spoken[];
  readonly tail: number;
}

/** @hime5 fumx.midi-to-fumx-test.meter */
interface Meter extends Timed {
  readonly numerator: number;
  readonly denominator: number;
}

/** @hime5 fumx.midi-to-fumx-test.tempo */
interface Tempo extends Timed {
  readonly microseconds: number;
}

/** @hime5 fumx.midi-to-fumx-test.file */
interface File {
  readonly ppq: number;
  readonly tracks: readonly Track[];
  readonly meters: readonly Meter[];
  readonly tempos: readonly Tempo[];
  readonly marks: readonly Spoken[];
  readonly others: readonly ("text" | "copyrightNotice")[];
}

const usually = <Value>(value: Value, rarely: Value): Arbitrary<Value> =>
  oneof({ arbitrary: constantFrom(value), weight: MOST.rare }, constantFrom(rarely));

const placesIn = (ppq: number, twelfths: readonly number[]): Arbitrary<number> => {
  const beats = pipe(
    twelfths,
    Arr.filter((twelfth) => twelfth % TWELFTHS === ON_GRID),
  );
  const place = oneof(constantFrom(...beats), constantFrom(...twelfths));
  const odd = usually(EVEN_CHOICE, ODD_CHOICE);
  return record({ place, odd }).map((drawn) =>
    Num.sum(Math.floor((drawn.place * ppq) / TWELFTHS), drawn.odd),
  );
};

/** @hime5 fumx.midi-to-fumx-test.byte */
const byte = integer({ min: 0, max: 127 });

const channelsAt = (at: Arbitrary<number>, length: Arbitrary<number>): Arbitrary<Channel> => {
  const pitch = constantFrom(...PITCHES);
  const note = record({
    at,
    length,
    pitch,
    velocity: integer({ min: 1, max: 127 }),
    release: byte,
    isEnded: usually(true, false),
  });
  const change = record({
    at,
    kind: constantFrom("cc", "bend", "bend range", "tuning", "program", "pressure", "key pressure"),
    number: constantFrom(LOWEST_NUMBER, NEUTRAL),
    value: byte,
    fine: integer({ min: 0, max: 99 }),
    bend: integer({ min: -8192, max: 8191 }),
    program: constantFrom(...numbersOf(PROGRAMS)),
    pitch,
  });
  return record({
    channel: constantFrom(FIRST_CHANNEL, SECOND_CHANNEL, DRUMS),
    notes: array(note, { maxLength: MOST.notes }),
    changes: array(change, { maxLength: MOST.changes }),
  });
};

const spokenAt = (at: Arbitrary<number>, maxLength: number): Arbitrary<readonly Spoken[]> =>
  array(record({ at, words: constantFrom(...WORDS) }), { maxLength });

/** @hime5 fumx.midi-to-fumx-test.labelled */
const LABELLED = pipe(
  LABELS,
  Arr.map((label) => Option.some(label)),
  Arr.append(Option.none<Label>()),
);

const selector = ({ channel }: Channel): number => channel;

const tracksAt = (at: Arbitrary<number>, length: Arbitrary<number>): Arbitrary<Track> =>
  record({
    label: constantFrom(...LABELLED),
    channels: uniqueArray(channelsAt(at, length), { maxLength: MOST.channels, selector }),
    lyrics: spokenAt(at, MOST.texts),
    tail: constantFrom(SONG_START, ONE_TICK, LONG_TAIL),
  });

const filesOf = (ppq: number): Arbitrary<File> => {
  const at = placesIn(ppq, Rec.values(PLACES));
  const meter = record({
    at,
    numerator: constantFrom(...NUMERATORS),
    denominator: constantFrom(...DENOMINATORS),
  });
  const tempo = record({ at, microseconds: constantFrom(...TEMPOS) });
  const track = tracksAt(at, placesIn(ppq, LENGTHS));
  return record({
    ppq: constantFrom(ppq),
    tracks: array(track, { minLength: FEWEST_TRACKS, maxLength: MOST.tracks }),
    meters: array(meter, { maxLength: MOST.points }),
    tempos: array(tempo, { maxLength: MOST.points }),
    marks: spokenAt(at, MOST.points),
    others: array(constantFrom("text", "copyrightNotice"), { maxLength: MOST.texts }),
  });
};

/** @hime5 fumx.midi-to-fumx-test.files */
const files = constantFrom(...RESOLUTIONS).chain(filesOf);

const byTime = Order.mapInput(Order.Number, ({ at }: Timed) => at);

const latestIn = (times: readonly number[]): number => Math.max(SONG_START, ...times);

const pointsOf = ({ meters, tempos, marks }: File, track: number): readonly Timed[] =>
  pipe(
    [...meters, ...tempos, ...marks],
    Arr.filter(() => track === FIRST_TRACK),
  );

const timesOf = (file: File, index: number): readonly number[] => {
  const tracks = Option.toArray(Arr.get(file.tracks, index));
  const channels = pipe(
    tracks,
    Arr.flatMap((track) => track.channels),
  );
  const notes = pipe(
    channels,
    Arr.flatMap((channel) => channel.notes),
  );
  const offs = pipe(
    notes,
    Arr.filter(({ isEnded }) => isEnded),
    Arr.map(({ at, length }) => ({ at: at + length })),
  );
  const changes = pipe(
    channels,
    Arr.flatMap((channel) => channel.changes),
  );
  const lyrics = pipe(
    tracks,
    Arr.flatMap((track) => track.lyrics),
  );
  return pipe(
    [...notes, ...offs, ...changes, ...lyrics, ...pointsOf(file, index)],
    Arr.map(({ at }) => at),
  );
};

const endOf = (file: File, index: number): number => {
  const latest = latestIn(timesOf(file, index));
  const track = Arr.get(file.tracks, index);
  return Option.match(track, { onNone: () => latest, onSome: ({ tail }) => latest + tail });
};

/** @hime5 fumx.midi-to-fumx-test.placed */
interface Placed extends Timed {
  readonly order: number;
  readonly body: Body;
}

const controllers = (channel: number, values: Readonly<Record<string, number>>): readonly Body[] =>
  pipe(
    Rec.toEntries(values),
    Arr.map(([number, value]) => ({
      type: "controller" as const,
      channel,
      controllerType: Number(number),
      value,
    })),
  );

const SENDS: Readonly<Record<string, (channel: number, change: Change) => readonly Body[]>> = {
  cc: (channel, { number, value }) => controllers(channel, { [String(number)]: value }),
  "bend range": (channel, { value, fine }) => [
    ...controllers(channel, { "101": 0 }),
    ...controllers(channel, { "100": 0 }),
    ...controllers(channel, { "6": value, "38": fine }),
  ],
  tuning: (channel, { value }) => [
    ...controllers(channel, { "101": 0 }),
    ...controllers(channel, { "100": 1 }),
    ...controllers(channel, { "6": value }),
  ],
  bend: (channel, { bend }) => [{ type: "pitchBend", channel, value: bend }],
  program: (channel, { program }) => [{ type: "programChange", channel, programNumber: program }],
  pressure: (channel, { value }) => [{ type: "channelAftertouch", channel, amount: value }],
  "key pressure": (channel, { pitch, value }) => [
    { type: "noteAftertouch", channel, noteNumber: pitch, amount: value },
  ],
};

const notePlaced = (channel: number, note: Note): readonly Placed[] => {
  const { at, length, pitch, velocity, release, isEnded } = note;
  const late = Option.liftPredicate(ORDER.lateOff, () => length === NO_LENGTH);
  const off: Placed = {
    at: at + length,
    order: Option.getOrElse(late, () => ORDER.off),
    body: { type: "noteOff", channel, noteNumber: pitch, velocity: release },
  };
  return [
    { at, order: ORDER.on, body: { type: "noteOn", channel, noteNumber: pitch, velocity } },
    ...pipe(
      [off],
      Arr.filter(() => isEnded),
    ),
  ];
};

const channelPlaced = ({ channel, notes, changes }: Channel): readonly Placed[] => [
  ...pipe(
    changes,
    Arr.flatMap((change) =>
      pipe(
        Option.toArray(Rec.get(SENDS, change.kind)),
        Arr.flatMap((send) => send(channel, change)),
        Arr.map((body) => ({ at: change.at, order: ORDER.change, body })),
      ),
    ),
  ),
  ...pipe(
    notes,
    Arr.flatMap((note) => notePlaced(channel, note)),
  ),
];

/** @hime5 fumx.midi-to-fumx-test.spoken-type */
type SpokenType = "lyrics" | "marker";

const spokenPlaced = (type: SpokenType, spoken: readonly Spoken[]): readonly Placed[] =>
  pipe(
    spoken,
    Arr.map(({ at, words }) => ({
      at,
      order: ORDER.change,
      body: { type, meta: true, text: words.written },
    })),
  );

const conductorPlaced = ({ meters, tempos, marks, others }: File): readonly Placed[] => [
  ...pipe(
    others,
    Arr.map((type): Placed => ({
      at: SONG_START,
      order: ORDER.change,
      body: { type, meta: true, text: "made by hand" },
    })),
  ),
  ...pipe(
    meters,
    Arr.map(({ at, numerator, denominator }): Placed => ({
      at,
      order: ORDER.change,
      body: {
        type: "timeSignature",
        meta: true,
        numerator,
        denominator,
        metronome: 24,
        thirtyseconds: 8,
      },
    })),
  ),
  ...pipe(
    tempos,
    Arr.map(({ at, microseconds }): Placed => ({
      at,
      order: ORDER.change,
      body: { type: "setTempo", meta: true, microsecondsPerBeat: microseconds },
    })),
  ),
  ...spokenPlaced("marker", marks),
];

const byOrder = Order.mapInput(Order.Number, ({ order }: Placed) => order);

const trackEvents = (
  file: File,
  { label, channels, lyrics }: Track,
  index: number,
): MidiEvent[] => {
  const names = pipe(
    Option.toArray(label),
    Arr.map(({ written }): Placed => ({
      at: SONG_START,
      order: ORDER.off,
      body: { type: "trackName", meta: true, text: written },
    })),
  );
  const conductor = pipe(
    [file],
    Arr.filter(() => index === FIRST_TRACK),
    Arr.flatMap(conductorPlaced),
  );
  const placed = [
    ...names,
    ...conductor,
    ...spokenPlaced("lyrics", lyrics),
    ...pipe(channels, Arr.flatMap(channelPlaced)),
  ];
  const [last, events] = pipe(
    placed,
    Arr.sortBy(byTime, byOrder),
    Arr.mapAccum(SONG_START, (before, { at, body }): readonly [number, MidiEvent] => [
      at,
      { deltaTime: at - before, ...body },
    ]),
  );
  return [...events, { deltaTime: endOf(file, index) - last, meta: true, type: "endOfTrack" }];
};

const bytesOf = (file: File): Uint8Array => {
  const tracks = pipe(
    file.tracks,
    Arr.map((track, index) => trackEvents(file, track, index)),
  );
  const header = { format: 1, numTracks: tracks.length, ticksPerBeat: file.ppq } as const;
  return Uint8Array.from(writeMidi({ header, tracks }));
};

/** @hime5 fumx.midi-to-fumx-test.row */
type Row = readonly (number | string)[];

const rowText = (row: Row): string => pipe(row, Arr.map(String), Arr.join(" "));

const rowsOf = (rows: readonly Row[]): readonly string[] =>
  pipe(rows, Arr.map(rowText), Arr.sortBy(Order.String));

const steppedOf = (value: number): number => Math.round(value * BEND_STEPS) / BEND_STEPS;

const placeOf =
  ({ ppq }: File) =>
  (at: number): number =>
    Math.round((at * WHOLE) / (ppq * QUARTERS));

/** @hime5 fumx.midi-to-fumx-test.sounding */
interface Sounding {
  readonly start: number;
  readonly end: number;
  readonly pitch: number;
  readonly velocity: number;
  readonly release: number;
}

const byEnd = Order.mapInput(Order.Number, ({ at, length }: Note) => at + length);

const byIsLate = Order.mapInput(Order.Boolean, ({ length }: Note) => length === NO_LENGTH);

const heardOn =
  (file: File, end: number, notes: readonly Note[]) =>
  (pitch: number): readonly Sounding[] => {
    const same = pipe(
      notes,
      Arr.filter((note) => note.pitch === pitch),
    );
    const offs = pipe(
      same,
      Arr.filter(({ isEnded }) => isEnded),
      Arr.sortBy(byEnd, byIsLate),
    );
    return pipe(
      same,
      Arr.sortBy(byTime),
      Arr.map(({ at, velocity }, index) => {
        const off = Arr.get(offs, index);
        const stop = Option.match(off, {
          onNone: () => end,
          onSome: (note) => note.at + note.length,
        });
        const release = pipe(
          off,
          Option.map((note) => note.release),
          Option.filter((value) => value > NO_COUNT),
          Option.getOrElse(() => NEUTRAL),
        );
        return { start: placeOf(file)(at), end: placeOf(file)(stop), pitch, velocity, release };
      }),
    );
  };

/** @hime5 fumx.midi-to-fumx-test.written */
interface Written {
  readonly key: string;
  readonly at: number;
  readonly value: number;
}

const MEANS: Readonly<
  Record<string, (change: Change, range: number) => Readonly<Record<string, number>>>
> = {
  cc: ({ number, value }) => ({ [`cc ${String(number)}`]: value }),
  "bend range": ({ value, fine }) => ({ "cc 101": 0, "cc 100": 0, "cc 6": value, "cc 38": fine }),
  tuning: ({ value }) => ({ "cc 101": 0, "cc 100": 1, "cc 6": value }),
  bend: ({ bend }, range) => ({ bend: (bend * range) / BEND_HALF }),
  program: ({ program }) => ({ program }),
  pressure: ({ value }) => ({ pressure: value }),
  "key pressure": ({ pitch, value }) => ({ [`pressure ${String(pitch)}`]: value }),
};

const rangeBefore = (changes: readonly Change[], index: number): number =>
  pipe(
    changes,
    Arr.take(index),
    Arr.findLast(({ kind }) => kind === "bend range"),
    Option.match({
      onNone: () => DEFAULT_BEND_RANGE,
      onSome: ({ value, fine }) => value + fine / CENTS_PER_SEMITONE,
    }),
  );

const writtenBy = (changes: readonly Change[]): readonly Written[] => {
  const sorted = pipe(changes, Arr.sortBy(byTime));
  return pipe(
    sorted,
    Arr.flatMap((change, index) => {
      const range = rangeBefore(sorted, index);
      const values = pipe(
        Option.toArray(Rec.get(MEANS, change.kind)),
        Arr.flatMap((means) => Rec.toEntries(means(change, range))),
      );
      return pipe(
        values,
        Arr.map(([key, value]) => ({ key, at: change.at, value })),
      );
    }),
  );
};

/** @hime5 fumx.midi-to-fumx-test.naming */
interface Naming {
  readonly base: string;
  readonly isTold: boolean;
}

/** @hime5 fumx.midi-to-fumx-test.part */
interface Part {
  readonly channel: number;
  readonly label: Option.Option<Label>;
  readonly notes: readonly Sounding[];
  readonly program: Option.Option<Written>;
  readonly controls: readonly Written[];
}

const partOf =
  (file: File, index: number) =>
  ({ channel, notes, changes }: Channel): Part => {
    const written = writtenBy(changes);
    const begins = pipe(
      notes,
      Arr.map(({ at }) => at),
    );
    const place = pipe(
      written,
      Arr.takeWhile(({ key }) => key !== "program"),
    ).length;
    const program = pipe(
      Arr.get(written, place),
      Option.filter(({ at }) =>
        pipe(
          begins,
          Arr.every((begin) => at <= begin),
        ),
      ),
    );
    const controls = pipe(
      written,
      Arr.filter((_each, turn) => turn !== place || Option.isNone(program)),
    );
    const heard = heardOn(file, endOf(file, index), notes);
    const label = Option.flatMap(Arr.get(file.tracks, index), (track) => track.label);
    return { channel, label, notes: pipe(PITCHES, Arr.flatMap(heard)), program, controls };
  };

const byChannel = Order.mapInput(Order.Number, ({ channel }: Channel) => channel);

const partsIn = (file: File): readonly Part[] =>
  pipe(
    file.tracks,
    Arr.flatMap(({ channels }, index) =>
      pipe(channels, Arr.sortBy(byChannel), Arr.map(partOf(file, index))),
    ),
    Arr.filter(
      ({ notes, program, controls }) =>
        notes.length > NO_COUNT || controls.length > NO_COUNT || Option.isSome(program),
    ),
  );

const isDrums = ({ channel }: Part): boolean => channel === DRUMS;

const readLabel = ({ label }: Part): string =>
  Option.match(label, { onNone: () => "", onSome: ({ read }) => read });

const namingOf = (parts: readonly Part[], part: Part): Naming => {
  const isShared =
    pipe(
      parts,
      Arr.countBy((other) => readLabel(other) === readLabel(part)),
    ) > LONE_TRACK;
  const usable = pipe(
    part.label,
    Option.filter(({ isUsable, slug }) => isUsable || (isShared && slug !== "")),
    Option.map(({ slug }) => slug),
    Option.toArray,
  );
  const isTold = usable.length > NO_COUNT;
  if (isShared) {
    return {
      base: Arr.join([...usable, `ch${String(part.channel + CHANNEL_OFFSET)}`], "-"),
      isTold,
    };
  }
  const program = Option.match(part.program, {
    onNone: () => FIRST_PROGRAM,
    onSome: ({ value }) => value,
  });
  const fallback = pipe(
    Rec.get(PROGRAMS, String(program)),
    Option.filter(() => !isDrums(part)),
    Option.getOrElse(() => "drums"),
  );
  return { base: Option.getOrElse(Arr.head(usable), () => fallback), isTold };
};

/** @hime5 fumx.midi-to-fumx-test.named */
interface Named {
  readonly name: string;
  readonly note: readonly string[];
}

const namesIn = (parts: readonly Part[]): readonly Named[] => {
  const namings = pipe(
    parts,
    Arr.map((part) => ({ part, ...namingOf(parts, part) })),
  );
  return pipe(
    namings,
    Arr.map(({ part, base, isTold }, index) => {
      const earlier = pipe(
        Arr.take(namings, index),
        Arr.countBy((other) => other.base === base),
      );
      const suffix = pipe(
        [`-${String(earlier + CHANNEL_OFFSET)}`],
        Arr.filter(() => earlier > NO_COUNT),
      );
      const note = pipe(
        [readLabel(part)],
        Arr.filter((label) => label !== "" && !isTold),
      );
      return { name: Arr.join([base, ...suffix], ""), note };
    }),
  );
};

const lastOfEach = (controls: readonly Written[]): readonly Written[] =>
  pipe(
    controls,
    Arr.groupBy(({ key, at }) => `${key} at ${String(at)}`),
    Rec.values,
    Arr.map((same) => Arr.lastNonEmpty(same)),
  );

const voiceOf = (part: Part, pitch: number): string =>
  pipe(
    Rec.get(VOICES, String(pitch)),
    Option.filter(() => isDrums(part)),
    Option.getOrElse(() => String(pitch)),
  );

const partRead = (file: File, part: Part, named: Named): Readonly<Record<string, unknown>> => {
  const toPlace = placeOf(file);
  const fromStart = pipe(
    Option.toArray(part.program),
    Arr.filter(() => isDrums(part)),
    Arr.map(({ key, value }) => ({ key, at: SONG_START, value })),
  );
  const program = Option.match(part.program, {
    onNone: () => FIRST_PROGRAM,
    onSome: ({ value }) => value,
  });
  const notes = pipe(
    part.notes,
    Arr.map(({ start, end, pitch, velocity, release }) => [
      start,
      end - start,
      voiceOf(part, pitch),
      velocity,
      release,
    ]),
  );
  const controls = pipe(
    lastOfEach([...fromStart, ...part.controls]),
    Arr.map(({ key, at, value }) => [key, toPlace(at), steppedOf(value)]),
  );
  return {
    ...named,
    role: pipe(
      ["drums"],
      Arr.filter(() => isDrums(part)),
    ),
    program: pipe(
      [program],
      Arr.filter(() => !isDrums(part)),
    ),
    notes: rowsOf(notes),
    controls: rowsOf(controls),
  };
};

const lastAtEach = <Item extends Timed>(items: readonly Item[]): readonly Item[] => {
  const sorted = pipe(items, Arr.sortBy(byTime));
  return pipe(
    sorted,
    Arr.filter(({ at }, index) =>
      Arr.every(Arr.drop(sorted, index + FOLLOWING_STEP), (next) => next.at > at),
    ),
  );
};

const isPlayable = ({ numerator }: Meter): boolean => numerator > NO_LENGTH;

const metersIn = (file: File): readonly Meter[] => {
  const common: Meter = { at: SONG_START, numerator: QUARTERS, denominator: QUARTERS };
  const meters = lastAtEach([common, ...pipe(file.meters, Arr.filter(isPlayable))]);
  const toPlace = placeOf(file);
  return pipe(
    meters,
    Arr.map((meter) => ({ ...meter, at: toPlace(meter.at) })),
  );
};

const temposIn = ({ tempos }: File): readonly Tempo[] =>
  pipe(
    tempos,
    Arr.filter(({ microseconds }) => microseconds > NO_LENGTH),
  );

const songEnd = (file: File, parts: readonly Part[]): number => {
  const toPlace = placeOf(file);
  const ends = pipe(
    file.tracks,
    Arr.map((_track, index) => toPlace(endOf(file, index))),
  );
  const points = pipe(
    [
      ...file.marks,
      ...temposIn(file),
      ...pipe(file.meters, Arr.filter(isPlayable)),
      ...pipe(
        parts,
        Arr.flatMap(({ controls }) => controls),
      ),
    ],
    Arr.map(({ at }) => toPlace(at) + ONE_TICK),
  );
  const heard = pipe(
    parts,
    Arr.flatMap((part) => part.notes),
    Arr.map(({ start, end }) => Math.max(end, start + ONE_TICK)),
  );
  return latestIn([...ends, ...points, ...heard, ONE_TICK]);
};

const divisorOf = (left: number, right: number): number => {
  if (right === NO_LENGTH) {
    return left;
  }
  return divisorOf(right, left % right);
};

const meterText = ({ denominator }: Meter, length: number): string => {
  const beats = (length * denominator) / WHOLE;
  if (Number.isInteger(beats)) {
    return `${String(beats)}/${String(denominator)}`;
  }
  const divisor = divisorOf(length, WHOLE);
  return `${String(length / divisor)}/${String(WHOLE / divisor)}`;
};

/** @hime5 fumx.midi-to-fumx-test.bar */
interface Bar {
  readonly start: number;
  readonly length: number;
  readonly meter: string;
  readonly isCut: boolean;
}

const barsIn = (file: File, end: number): readonly Bar[] => {
  const meters = metersIn(file);
  return pipe(
    meters,
    Arr.flatMap((meter, index) => {
      const next = Option.map(Arr.get(meters, index + FOLLOWING_STEP), ({ at }) => at);
      const limit = Option.getOrElse(next, () => end);
      const size = (meter.numerator * WHOLE) / meter.denominator;
      return Arr.makeBy(Math.ceil((limit - meter.at) / size), (turn) => {
        const start = meter.at + turn * size;
        const length = Option.match(next, {
          onNone: () => size,
          onSome: (stop) => Math.min(size, stop - start),
        });
        return { start, length, meter: meterText(meter, length), isCut: length < size };
      });
    }),
  );
};

const marksIn = (file: File, bars: readonly Bar[]): readonly Row[] => {
  const marks = pipe(file.marks, Arr.sortBy(byTime));
  return pipe(
    bars,
    Arr.map(({ start, length }) => {
      const inside = pipe(
        marks,
        Arr.map(({ at, words }) => ({ place: placeOf(file)(at), read: words.read })),
        Arr.filter(({ place }) => place >= start && place < start + length),
        Arr.map(({ read }) => read),
      );
      return { start, inside };
    }),
    Arr.filter(({ inside }) => inside.length > NO_COUNT),
    Arr.map(({ start, inside }) => [start, Arr.join(inside, " / ")]),
  );
};

const withoutRepeats = (tempos: readonly Tempo[]): readonly string[] =>
  pipe(
    tempos,
    Arr.dedupeAdjacentWith((left, right) => left.microseconds === right.microseconds),
    Arr.map(({ at, microseconds }) => `${String(at)} ${String(microseconds)}`),
  );

const tempoRows = (file: File): readonly string[] => {
  const toPlace = placeOf(file);
  const tempos = lastAtEach([{ at: SONG_START, microseconds: CALM }, ...temposIn(file)]);
  return withoutRepeats(
    pipe(
      tempos,
      Arr.map(({ at, microseconds }) => ({ at: toPlace(at), microseconds })),
    ),
  );
};

const lettersOf = (text: string): string =>
  pipe(Arr.fromIterable(text), Arr.sortBy(Order.String), Arr.join(""));

/** @hime5 fumx.midi-to-fumx-test.sung */
interface Sung {
  readonly place: number;
  readonly text: string;
}

const lyricsIn = (file: File): readonly Sung[] =>
  pipe(
    file.tracks,
    Arr.flatMap(({ lyrics }) => lyrics),
    Arr.map(({ at, words }) => ({ place: placeOf(file)(at), text: words.read })),
  );

const sungRows = (sung: readonly Sung[]): readonly string[] =>
  rowsOf(
    pipe(
      sung,
      Arr.groupBy(({ place }) => String(place)),
      Rec.toEntries,
      Arr.map(([place, same]) => {
        const texts = pipe(
          same,
          Arr.map(({ text }) => text),
          Arr.join(""),
        );
        return [place, lettersOf(texts)];
      }),
    ),
  );

const isSelector = ({ key }: Written): boolean => key === "cc 101" || key === "cc 100";

const replacedIn = ({ controls }: Part): number =>
  pipe(
    controls,
    Arr.filter((control) => !isSelector(control)),
    Arr.groupBy(({ key }) => key),
    Rec.values,
    Arr.map((same) =>
      pipe(
        Arr.zip(same, Arr.drop(same, FOLLOWING_STEP)),
        Arr.countBy(([left, right]) => left.at === right.at && left.value !== right.value),
      ),
    ),
    Num.sumAll,
  );

const isSungAt = (parts: readonly Part[], place: number): boolean =>
  pipe(
    parts,
    Arr.filter((part) => !isDrums(part)),
    Arr.flatMap((part) => part.notes),
    Arr.some(({ start }) => start === place),
  );

const lostIn = (file: File, parts: readonly Part[]): Readonly<Record<string, number>> => {
  const others = pipe(
    file.others,
    Arr.groupBy((type): string => type),
    Rec.map((same) => same.length),
  );
  const counts = {
    ...others,
    controller: Num.sumAll(pipe(parts, Arr.map(replacedIn))),
    lyrics: pipe(
      lyricsIn(file),
      Arr.countBy(({ place }) => !isSungAt(parts, place)),
    ),
    setTempo: file.tempos.length - temposIn(file).length,
    timeSignature: pipe(
      file.meters,
      Arr.countBy((meter) => !isPlayable(meter)),
    ),
  };
  return pipe(
    counts,
    Rec.filter((count) => count > NO_COUNT),
  );
};

const titleOf = ({ tracks }: File): string =>
  pipe(
    Arr.head(tracks),
    Option.filter(({ channels }) =>
      pipe(
        channels,
        Arr.every(({ notes, changes }) => notes.length + changes.length === NO_COUNT),
      ),
    ),
    Option.flatMap(({ label }) => label),
    Option.match({ onNone: () => TITLE, onSome: ({ read }) => read }),
  );

/** @hime5 fumx.midi-to-fumx-test.converted */
interface Converted {
  readonly title: string;
  readonly tracks: readonly Readonly<Record<string, unknown>>[];
  readonly bars: readonly string[];
  readonly tempos: readonly string[];
  readonly marks: readonly string[];
  readonly lyrics: readonly string[];
  readonly matches: boolean;
  readonly movedMarks: number;
  readonly isOnGrid: boolean;
  readonly unwritten: Readonly<Record<string, number>>;
}

const isOnGrid = (file: File): boolean =>
  pipe(
    file.tracks,
    Arr.flatMap((_track, index) => [endOf(file, index), ...timesOf(file, index)]),
    Arr.every((at) => (at * WHOLE) % (file.ppq * QUARTERS) === ON_GRID),
  );

const convertedFrom = (file: File): Converted => {
  const parts = partsIn(file);
  const bars = barsIn(file, songEnd(file, parts));
  const starts = pipe(
    bars,
    Arr.map(({ start }) => start),
  );
  return {
    title: titleOf(file),
    tracks: pipe(
      Arr.zip(parts, namesIn(parts)),
      Arr.map(([part, named]) => partRead(file, part, named)),
    ),
    bars: rowsOf(
      pipe(
        bars,
        Arr.map(({ start, length, meter }) => [start, length, meter]),
      ),
    ),
    tempos: tempoRows(file),
    marks: rowsOf(marksIn(file, bars)),
    lyrics: sungRows(
      pipe(
        lyricsIn(file),
        Arr.filter(({ place }) => isSungAt(parts, place)),
      ),
    ),
    matches: true,
    movedMarks: pipe(
      file.marks,
      Arr.countBy(({ at }) => !Arr.contains(starts, placeOf(file)(at))),
    ),
    isOnGrid: isOnGrid(file),
    unwritten: lostIn(file, parts),
  };
};

const controllerText = (controller: Controller): string => {
  if (controller.kind === "cc") {
    return `cc ${String(controller.number)}`;
  }
  if (controller.kind === "pressure") {
    return Arr.join(["pressure", ...pipe(Option.toArray(controller.midi), Arr.map(String))], " ");
  }
  return controller.kind;
};

const levelOf = (share: number): number => Math.round(share * FULL);

const releaseOf = (release: Option.Option<number>): number =>
  Option.match(release, { onNone: () => NEUTRAL, onSome: levelOf });

type Source = Song["instruments"][number]["source"];

type Given = Extract<Source, { readonly kind: "plugin" }>["arguments"];

const argumentsOf = (source: Source): Given => {
  if (source.kind === "plugin") {
    return source.arguments;
  }
  return [];
};

type SongTrack = Song["tracks"][number];

const programOf = (song: Song, { source }: SongTrack): readonly number[] =>
  pipe(
    song.instruments,
    Arr.filter((each) => source.kind === "instrument" && each.name === source.instrument),
    Arr.flatMap((each) => argumentsOf(each.source)),
    Arr.flatMap(({ value }) => {
      if (value.kind === "number") {
        return [value.value];
      }
      return [];
    }),
  );

const noteIn = (text: string, name: string): readonly string[] =>
  pipe(
    Str.split(text, "\n"),
    Arr.filter(Str.startsWith(`track ${name} `)),
    Arr.flatMap((line) => pipe(Str.split(line, " // "), Arr.drop(CODE_PARTS))),
  );

/** @hime5 fumx.midi-to-fumx-test.read */
interface Read {
  readonly text: string;
  readonly song: Song;
}

const trackOf = ({ text, song }: Read, track: SongTrack): Readonly<Record<string, unknown>> => {
  const { name } = track;
  const isOn = ({ track: on }: { readonly track: string }): boolean => on === name;
  const heard = [
    ...pipe(
      song.notes,
      Arr.filter(isOn),
      Arr.map((note) => ({ ...note, sound: String(note.midi) })),
    ),
    ...pipe(
      song.hits,
      Arr.filter(isOn),
      Arr.map((hit) => ({ ...hit, sound: hit.voice })),
    ),
  ];
  const notes = pipe(
    heard,
    Arr.map(({ start, length, sound, velocity, releaseVelocity }) => [
      start,
      length,
      sound,
      levelOf(velocity),
      releaseOf(releaseVelocity),
    ]),
  );
  const controls = pipe(
    song.controls,
    Arr.filter(isOn),
    Arr.map(({ controller, start, value }) => [
      controllerText(controller),
      start,
      steppedOf(value),
    ]),
  );
  return {
    name,
    note: noteIn(text, name),
    role: Option.toArray(track.role),
    program: programOf(song, track),
    notes: rowsOf(notes),
    controls: rowsOf(controls),
  };
};

const temposOf = (song: Song): readonly string[] =>
  withoutRepeats(
    pipe(
      song.bars,
      Arr.flatMap(({ start, tempo, tempoSteps }) => {
        const steady = pipe(
          [{ offset: SONG_START, bpm: tempo.bpm }],
          Arr.filter(() => tempoSteps.length === NO_COUNT),
        );
        return pipe(
          [...steady, ...tempoSteps],
          Arr.map(({ offset, bpm }) => ({
            at: start + offset,
            microseconds: Math.round(MINUTE / bpm),
          })),
        );
      }),
    ),
  );

const sungIn = (song: Song): readonly Sung[] =>
  pipe(
    song.notes,
    Arr.flatMap(({ track, start, lyric }) =>
      pipe(
        Option.toArray(lyric),
        Arr.filter((each) => each.kind === "syllable"),
        Arr.map(({ text }) => ({ track, place: start, text })),
      ),
    ),
    Arr.dedupeWith((left, right) => left.track === right.track && left.place === right.place),
  );

type Told = Pick<Converted, "title" | "tracks" | "bars" | "tempos" | "marks" | "lyrics">;

const songRead = ({ text, song }: Read): Told => ({
  title: song.title,
  tracks: pipe(
    song.tracks,
    Arr.map((track) => trackOf({ text, song }, track)),
  ),
  bars: rowsOf(
    pipe(
      song.bars,
      Arr.map(({ start, length, meter }) => [
        start,
        length,
        `${String(meter.numerator)}/${String(meter.denominator)}`,
      ]),
    ),
  ),
  tempos: temposOf(song),
  marks: rowsOf(
    pipe(
      song.bars,
      Arr.flatMap(({ start, mark }) =>
        pipe(
          Option.toArray(mark),
          Arr.map((words) => [start, words]),
        ),
      ),
    ),
  ),
  lyrics: sungRows(sungIn(song)),
});

const songFrom = Effect.fn(function* read(text: string) {
  const source = yield* readSong({ path: PATH, read: () => Effect.succeed(text) });
  if (source.status === "invalid") {
    return yield* Effect.die(source.issues);
  }
  return source.song;
});

const statesOf = (states: Readonly<Record<string, boolean>>): readonly string[] =>
  pipe(states, Rec.filter(Boolean), Rec.keys);

const channelsIn = ({ tracks }: File): readonly Channel[] =>
  pipe(
    tracks,
    Arr.flatMap(({ channels }) => channels),
  );

const overlaps = (file: File): boolean =>
  pipe(
    channelsIn(file),
    Arr.flatMap(({ notes }) => Arr.cartesian(notes, notes)),
    Arr.some(
      ([held, note]) =>
        note.pitch === held.pitch && note.at > held.at && note.at < held.at + held.length,
    ),
  );

const singersAt = (file: File, row: string): number => {
  const toPlace = placeOf(file);
  return pipe(
    file.tracks,
    Arr.countBy(({ lyrics }) =>
      pipe(
        lyrics,
        Arr.some(({ at }) => Str.startsWith(`${String(toPlace(at))} `)(row)),
      ),
    ),
  );
};

const someNote = (file: File, isMeant: (note: Note) => boolean): boolean =>
  pipe(
    channelsIn(file),
    Arr.flatMap(({ notes }) => notes),
    Arr.some(isMeant),
  );

/** @hime5 fumx.midi-to-fumx-test.observe */
type Observe = (checkpoint: string, value: unknown) => void;

const observeSong = Effect.fn(function* observeSong(file: File, observe: Observe) {
  const source = { bytes: bytesOf(file), title: TITLE, path: PATH };
  const { text, comparison, adjustments } = yield* convertMidiFile(source);
  const song = yield* songFrom(text);
  observe("song", {
    ...songRead({ text, song }),
    matches: comparison.matches,
    movedMarks: adjustments.movedMarks,
    isOnGrid: adjustments.offGrid === NO_COUNT,
    unwritten: adjustments.unwritten,
  });
});

oracleProperty({
  id: "fumx.midi-to-fumx.file",
  owns: ["src/convert-song/midi-to-fumx.ts#convertMidiFile"],
  law: {
    statement:
      "The song written from a MIDI file has the notes, controls, tempos, meters, marks, lyrics and names of the file at the same times, and the result counts whatever the song does not have",
    authority: "libs/fumx/src/convert-midi/convert.ts#Fumx",
    limits:
      "the letters of all lyrics at one time are compared together, whichever tracks sing them, and a bend is told to 1/8192 of a cent, the smallest step that a bend can take",
  },
  histories: {
    arbitrary: files,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: [
      "a note over another of its pitch",
      "a note without length",
      "a note that never ends",
      "a bend",
      "a hit",
      "a note that two tracks sing",
      "a bar that a meter cuts",
      "a tempo inside a bar",
      "a time off the grid",
      "a control that another replaces",
    ],
  },
  model: convertedFrom,
  reached: (file, _trace, converted) => {
    const parts = partsIn(file);
    const bars = barsIn(file, songEnd(file, parts));
    const starts = pipe(
      bars,
      Arr.map(({ start }) => start),
    );
    const toPlace = placeOf(file);
    return statesOf({
      "a note over another of its pitch": overlaps(file),
      "a note without length": someNote(file, ({ length }) => length === NO_LENGTH),
      "a note that never ends": someNote(file, ({ isEnded }) => !isEnded),
      "a bend": pipe(
        parts,
        Arr.flatMap(({ controls }) => controls),
        Arr.some(({ key }) => key === "bend"),
      ),
      "a hit": pipe(
        parts,
        Arr.some((part) => isDrums(part) && part.notes.length > NO_COUNT),
      ),
      "a note that two tracks sing": pipe(
        converted.lyrics,
        Arr.some((row) => singersAt(file, row) > LONE_TRACK),
      ),
      "a bar that a meter cuts": pipe(
        bars,
        Arr.some(({ isCut }) => isCut),
      ),
      "a tempo inside a bar": pipe(
        temposIn(file),
        Arr.map(({ at }) => toPlace(at)),
        Arr.some((place) => !Arr.contains(starts, place)),
      ),
      "a time off the grid": !converted.isOnGrid,
      "a control that another replaces": Rec.has(converted.unwritten, "controller"),
    });
  },
  driver: (file, observe) => Effect.runPromise(observeSong(file, observe)),
  check: (_file, observations, expected) =>
    differs("song", "the song has what the file has", observations, [
      { checkpoint: "song", value: expected },
    ]) ?? pass,
});

type Bent = Pick<Change, "value" | "fine" | "bend">;

/** @hime5 fumx.midi-to-fumx-test.bends */
const bends = array(record({ value: byte, fine: byte, bend: integer({ min: -8192, max: 8191 }) }), {
  minLength: FEWEST_TRACKS,
  maxLength: MOST.bends,
});

const isLong = ({ value, fine, bend }: Bent): boolean =>
  (bend * (value * CENTS_PER_SEMITONE + fine)) % STEPS_OF_TWELVE_DECIMALS !== ON_GRID;

const bentFile = (bent: readonly Bent[]): File => {
  const changes = pipe(
    bent,
    Arr.flatMap((amount, at) => {
      const still = {
        ...amount,
        at,
        number: LOWEST_NUMBER,
        program: FIRST_PROGRAM,
        pitch: FIRST_PROGRAM,
      };
      return [
        { ...still, kind: "bend range" },
        { ...still, kind: "bend" },
      ];
    }),
  );
  const channels = [{ channel: FIRST_CHANNEL, notes: [], changes }];
  return {
    ppq: PLAIN_PPQ,
    tracks: [{ label: Option.none(), channels, lyrics: [], tail: SONG_START }],
    meters: [],
    tempos: [],
    marks: [],
    others: [],
  };
};

oracleProperty({
  id: "fumx.midi-to-fumx.bend",
  owns: ["src/timeline/cells.ts#semitoneText", "src/read-song/units.ts#semitonesOf"],
  law: {
    statement:
      "Every bend of a file, in every bend range that a file can set, is read from the song as the same bend",
    authority: "libs/fumx/src/convert-midi/convert.ts#Fumx",
    limits: "bends of one channel, one at a time",
  },
  histories: {
    arbitrary: bends,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["a bend of more than twelve decimals"],
    fixed: [
      {
        name: "a bend halfway between two numbers of nine decimals",
        history: [{ value: 16, fine: 56, bend: 6956 }],
      },
      {
        name: "the smallest bend that a file can hold",
        history: [{ value: 0, fine: 1, bend: 1 }],
      },
    ],
  },
  model: (bent) => convertedFrom(bentFile(bent)),
  reached: (bent) =>
    statesOf({ "a bend of more than twelve decimals": pipe(bent, Arr.some(isLong)) }),
  driver: (bent, observe) => Effect.runPromise(observeSong(bentFile(bent), observe)),
  check: (_bent, observations, expected) =>
    differs("song", "the song has the bends of the file", observations, [
      { checkpoint: "song", value: expected },
    ]) ?? pass,
});

type Tally = Comparison["notes"];

/** @hime5 fumx.midi-to-fumx-test.tampering */
interface Tampering {
  readonly file: File;
  readonly change: string;
  readonly index: number;
}

const changedAt = <Item>(
  items: readonly Item[],
  index: number,
  change: (item: Item) => readonly Item[],
): readonly Item[] =>
  pipe(
    items,
    Arr.flatMap((item, place) => {
      if (place === index % items.length) {
        return change(item);
      }
      return [item];
    }),
  );

const TAMPERS: Readonly<Record<string, (song: Song, index: number) => Song>> = {
  "a note lost": (song, index) => ({ ...song, notes: changedAt(song.notes, index, () => []) }),
  "a note doubled": (song, index) => ({
    ...song,
    notes: changedAt(song.notes, index, (note) => [note, note]),
  }),
  "a note raised": (song, index) => ({
    ...song,
    notes: changedAt(song.notes, index, (note) => [{ ...note, midi: note.midi + SMALLEST_CHANGE }]),
  }),
  "a note longer": (song, index) => ({
    ...song,
    notes: changedAt(song.notes, index, (note) => [
      { ...note, length: note.length + SMALLEST_CHANGE },
    ]),
  }),
  "a note softer": (song, index) => ({
    ...song,
    notes: changedAt(song.notes, index, (note) => [
      { ...note, velocity: note.velocity - SMALLEST_CHANGE / FULL },
    ]),
  }),
  "a control lost": (song, index) => ({
    ...song,
    controls: changedAt(song.controls, index, () => []),
  }),
  "a control changed": (song, index) => ({
    ...song,
    controls: changedAt(song.controls, index, (control) => [
      { ...control, value: control.value + SMALLEST_CHANGE },
    ]),
  }),
};

/** @hime5 fumx.midi-to-fumx-test.difference */
interface Difference {
  readonly missing: number;
  readonly extra: number;
}

const DIFFERENCES: Readonly<Record<string, Difference>> = {
  "a note lost": { missing: 1, extra: 0 },
  "a note doubled": { missing: 0, extra: 1 },
  "a note raised": { missing: 1, extra: 1 },
  "a note longer": { missing: 1, extra: 1 },
  "a note softer": { missing: 1, extra: 1 },
  "a control lost": { missing: 1, extra: 0 },
  "a control changed": { missing: 1, extra: 1 },
};

const SAME: Difference = { missing: 0, extra: 0 };

/** @hime5 fumx.midi-to-fumx-test.unchanged */
const UNCHANGED = "nothing";

const tamperings: Arbitrary<Tampering> = record({
  file: files,
  change: constantFrom(UNCHANGED, ...Rec.keys(DIFFERENCES)),
  index: integer({ min: 0, max: 20 }),
});

/** @hime5 fumx.midi-to-fumx-test.differences */
interface Differences {
  readonly matches: boolean;
  readonly notes: Difference;
  readonly controls: Difference;
}

const differencesIn = ({ file, change }: Tampering): Differences => {
  const parts = partsIn(file);
  const isHeard = pipe(
    parts,
    Arr.some((part) => part.notes.length > NO_COUNT && !isDrums(part)),
  );
  const isControlled = pipe(
    parts,
    Arr.some(
      (part) => part.controls.length > NO_COUNT || (Option.isSome(part.program) && isDrums(part)),
    ),
  );
  const differenceIn = (list: string, isPresent: boolean): Difference =>
    pipe(
      Rec.get(DIFFERENCES, change),
      Option.filter(() => isPresent && Str.startsWith(list)(change)),
      Option.getOrElse(() => SAME),
    );
  const notes = differenceIn("a note", isHeard);
  const controls = differenceIn("a control", isControlled);
  return { matches: notes === SAME && controls === SAME, notes, controls };
};

const isDifferent = ({ missing, extra }: Difference): boolean => missing + extra > NO_COUNT;

const countsOf = ({ missing, extra }: Tally): Difference => ({
  missing: missing.length,
  extra: extra.length,
});

oracleProperty({
  id: "fumx.midi-to-fumx.difference",
  owns: ["src/timeline/compare.ts#compareWithSong"],
  law: {
    statement:
      "The comparison of a song with its source names each note and each control that one of them has and the other lacks, and matches only when there is none",
    authority: "libs/fumx/src/timeline/compare.ts#Comparison",
    limits: "one change to a melodic note or a control",
  },
  histories: {
    arbitrary: tamperings,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["an unchanged song", "a changed note", "a changed control"],
  },
  model: differencesIn,
  reached: (_tampering, _trace, expected) =>
    statesOf({
      "an unchanged song": expected.matches,
      "a changed note": isDifferent(expected.notes),
      "a changed control": isDifferent(expected.controls),
    }),
  driver: ({ file, change, index }, observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const { text, plan, bars } = yield* midiToFumx({ bytes: bytesOf(file), title: TITLE });
        const read = yield* songFrom(text);
        const song = pipe(
          Rec.get(TAMPERS, change),
          Option.match({ onNone: () => read, onSome: (tamper) => tamper(read, index) }),
        );
        const { matches, notes, controls } = compareWithSong({ plan, bars, song });
        observe("differences", { matches, notes: countsOf(notes), controls: countsOf(controls) });
      }),
    ),
  check: (_tampering, observations, expected) =>
    differs("differences", "every difference is named", observations, [
      { checkpoint: "differences", value: expected },
    ]) ?? pass,
});

/** @hime5 fumx.midi-to-fumx-test.cut */
interface Cut {
  readonly file: File;
  readonly whole: number;
  readonly within: number;
}

const cuts: Arbitrary<Cut> = record({
  file: files,
  whole: integer({ min: 0, max: 3 }),
  within: oneof(constantFrom(FILE_EDGE), integer({ min: -11, max: 10 })),
});

const chunkEnds = (bytes: Uint8Array): readonly number[] => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Arr.unfold(HEADER, (at) =>
    pipe(
      Option.some(at),
      Option.filter((end) => end < bytes.length),
      Option.map((end) => {
        const next = end + CHUNK_HEAD + view.getUint32(end + SIZE_AT);
        return [next, next] as const;
      }),
    ),
  );
};

const cutBytes = ({ file, whole, within }: Cut): Uint8Array => {
  const bytes = bytesOf(file);
  const edges = [HEADER, ...chunkEnds(bytes)];
  const edge = Option.getOrElse(Arr.get(edges, whole), () => bytes.length);
  return bytes.slice(FILE_START, edge + within);
};

/** @hime5 fumx.midi-to-fumx-test.last-byte */
const LAST_BYTE = -1;

oracleProperty({
  id: "fumx.midi-to-fumx.cut",
  owns: ["src/convert-midi/convert.ts#midiToFumx"],
  law: {
    statement:
      "A file that ends inside its header or inside a track is refused, and a file that ends after a track is read with the count of the tracks it announces and lacks",
    authority: "libs/fumx/src/convert-midi/convert.ts#UnreadableMidi",
    limits: "a track that lacks only the last byte of its end, which says nothing, counts as whole",
  },
  histories: {
    arbitrary: cuts,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["a whole file", "a file without its last tracks", "a file that is cut off"],
  },
  model: ({ file, whole, within }) => {
    const kept = Math.min(whole, file.tracks.length);
    const isAll = kept === file.tracks.length && within >= FILE_EDGE;
    const isRead = isAll || within === FILE_EDGE || (within === LAST_BYTE && kept > NO_COUNT);
    if (isRead) {
      return { outcome: "read", lacks: file.tracks.length - kept };
    }
    return { outcome: "UnreadableMidi", lacks: NO_COUNT };
  },
  reached: (_cut, _trace, { outcome, lacks }) =>
    statesOf({
      "a whole file": outcome === "read" && lacks === NO_COUNT,
      "a file without its last tracks": lacks > NO_COUNT,
      "a file that is cut off": outcome !== "read",
    }),
  driver: (cut, observe) =>
    Effect.runPromise(
      convertMidiFile({ bytes: cutBytes(cut), title: TITLE, path: PATH }).pipe(
        Effect.match({
          onFailure: ({ _tag: outcome }) => {
            observe("cut", { outcome, lacks: NO_COUNT });
          },
          onSuccess: ({ adjustments }) => {
            const lacks = Option.getOrElse(Rec.get(adjustments.unwritten, "track"), () => NO_COUNT);
            observe("cut", { outcome: "read", lacks });
          },
        }),
      ),
    ),
  check: (_cut, observations, expected) =>
    differs("cut", "what the file lacks is told", observations, [
      { checkpoint: "cut", value: expected },
    ]) ?? pass,
});

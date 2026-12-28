import { Array as Arr, Option, pipe } from "effect";

import type { Note } from "./events.ts";
import type { Bar, Song, SongSchema, Track } from "./song.ts";

type Written = typeof SongSchema.Encoded;

type NativeTrack = Pick<Written["tracks"][number], "name" | "role" | "into" | "mono" | "mixer">;

type NativeBar = Pick<
  Written["bars"][number],
  "index" | "start" | "length" | "meter" | "section" | "mark"
>;

type Values<Field extends keyof Note> = readonly Note[Field][];

/** @hime5 fumx.song.native-notes */
type NativeNotes = Readonly<{
  track: readonly (number | undefined)[];
  line: Values<"line">;
  sourceLine: Values<"sourceLine">;
  sourceColumn: Values<"sourceColumn">;
  bar: Values<"bar">;
  offset: Values<"offset">;
  start: Values<"start">;
  length: Values<"length">;
  midi: Values<"midi">;
  cents: Values<"cents">;
  spelling: Values<"spelling">;
  velocity: Values<"velocity">;
  gate: Values<"gate">;
}>;

/** @hime5 fumx.song.native-song */
type NativeSong = Pick<Written, "title"> &
  Readonly<{
    tracks: readonly NativeTrack[];
    bars: readonly NativeBar[];
    notes: NativeNotes;
  }>;

const trackOf = ({ name, role, into, mono, mixer }: Track): NativeTrack => ({
  name,
  role: Option.getOrNull(role),
  into: Option.getOrNull(into),
  mono,
  mixer: { volumeDecibels: mixer.volumeDecibels, pan: mixer.pan, muted: mixer.muted },
});

const barOf = ({ index, start, length, meter, section, mark }: Bar): NativeBar => ({
  index,
  start,
  length,
  meter: { numerator: meter.numerator, denominator: meter.denominator, groups: meter.groups },
  section: Option.getOrNull(section),
  mark: Option.getOrNull(mark),
});

const notesOf = (tracks: readonly Track[], notes: readonly Note[]): NativeNotes => {
  const places = new Map(
    pipe(
      tracks,
      Arr.map(({ name }, at) => [name, at] as const),
      Arr.reverse,
    ),
  );
  const every = <Field extends keyof Note>(field: Field): Values<Field> =>
    pipe(
      notes,
      Arr.map((note) => note[field]),
    );
  return {
    track: pipe(
      notes,
      Arr.map(({ track }) => places.get(track)),
    ),
    line: every("line"),
    sourceLine: every("sourceLine"),
    sourceColumn: every("sourceColumn"),
    bar: every("bar"),
    offset: every("offset"),
    start: every("start"),
    length: every("length"),
    midi: every("midi"),
    cents: every("cents"),
    spelling: every("spelling"),
    velocity: every("velocity"),
    gate: every("gate"),
  };
};

/** @internal */
export const nativeSongOf = ({ title, tracks, bars, notes }: Song): NativeSong => ({
  title,
  tracks: pipe(tracks, Arr.map(trackOf)),
  bars: pipe(bars, Arr.map(barOf)),
  notes: notesOf(tracks, notes),
});

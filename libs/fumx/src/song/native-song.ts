import { Array as Arr, Option, pipe } from "effect";

import type { Note } from "./events.ts";
import type { Bar, Song, SongSchema, Track } from "./song.ts";

type Written = typeof SongSchema.Encoded;

type NativeTrack = Pick<Written["tracks"][number], "name" | "role" | "into" | "mono" | "mixer">;

type NativeBar = Pick<
  Written["bars"][number],
  "index" | "start" | "length" | "meter" | "section" | "mark"
>;

type NativeNote = Pick<
  Written["notes"][number],
  | "track"
  | "line"
  | "sourceLine"
  | "sourceColumn"
  | "bar"
  | "offset"
  | "start"
  | "length"
  | "midi"
  | "cents"
  | "spelling"
  | "velocity"
  | "gate"
>;

/** @hime5 fumx.song.native-song */
type NativeSong = Pick<Written, "title"> &
  Readonly<{
    tracks: readonly NativeTrack[];
    bars: readonly NativeBar[];
    notes: readonly NativeNote[];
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

const noteOf = (note: Note): NativeNote => ({
  track: note.track,
  line: note.line,
  sourceLine: note.sourceLine,
  sourceColumn: note.sourceColumn,
  bar: note.bar,
  offset: note.offset,
  start: note.start,
  length: note.length,
  midi: note.midi,
  cents: note.cents,
  spelling: note.spelling,
  velocity: note.velocity,
  gate: note.gate,
});

/** @internal */
export const nativeSongOf = ({ title, tracks, bars, notes }: Song): NativeSong => ({
  title,
  tracks: pipe(tracks, Arr.map(trackOf)),
  bars: pipe(bars, Arr.map(barOf)),
  notes: pipe(notes, Arr.map(noteOf)),
});

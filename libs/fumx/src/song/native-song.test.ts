import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Effect, Option, Predicate, Record as Rec, Struct, pipe } from "effect";
import {
  array,
  boolean,
  constantFrom,
  double,
  integer,
  nat,
  option,
  record,
  string,
} from "fast-check";

import { nativeSongOf } from "./index.ts";
import type { Bar, Note, Song, Track } from "./index.ts";

/** @hime5 fumx.song.native-song-test.runs */
const RUNS = 200;

/** @hime5 fumx.song.native-song-test.one */
const ONE = 1;

/** @hime5 fumx.song.native-song-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [ONE];

/** @hime5 fumx.song.native-song-test.most */
const MOST = { maxLength: 4 };

/** @hime5 fumx.song.native-song-test.finite */
const finite = double({ noNaN: true, noDefaultInfinity: true });

/** @hime5 fumx.song.native-song-test.role */
const role = constantFrom("melody", "countermelody", "bass", "harmony", "drums", "texture");

/** @hime5 fumx.song.native-song-test.track */
const track = record({
  name: string(),
  role: option(role),
  into: option(string()),
  mono: boolean(),
  mixer: record({ volumeDecibels: finite, pan: finite, muted: boolean() }),
});

/** @hime5 fumx.song.native-song-test.groups */
const groups = array(nat(), MOST);

/** @hime5 fumx.song.native-song-test.bar */
const bar = record({
  index: nat(),
  start: nat(),
  length: nat(),
  meter: record({ numerator: nat(), denominator: nat(), groups }),
  section: option(string()),
  mark: option(string()),
});

/** @hime5 fumx.song.native-song-test.note */
const note = record({
  track: string(),
  line: nat(),
  sourceLine: nat(),
  sourceColumn: nat(),
  bar: nat(),
  offset: nat(),
  start: nat(),
  length: nat(),
  midi: integer(),
  cents: finite,
  spelling: string(),
  velocity: finite,
  gate: finite,
});

/** @hime5 fumx.song.native-song-test.unread-of-song */
const UNREAD_OF_SONG: Omit<Song, "title" | "tracks" | "bars" | "notes"> = {
  groove: Option.none(),
  samples: [],
  kits: [],
  instruments: [],
  buses: [],
  plugins: [],
  ducks: [],
  master: [],
  mix: Option.none(),
  tailSeconds: Option.some(ONE),
  hits: [],
  slices: [],
  edits: [],
  automations: [],
  controls: [],
};

/** @hime5 fumx.song.native-song-test.unread-of-track */
const UNREAD_OF_TRACK: Pick<Track, "source" | "fx" | "sends"> = {
  source: { kind: "audio" },
  fx: [],
  sends: [],
};

/** @hime5 fumx.song.native-song-test.unread-of-bar */
const UNREAD_OF_BAR: Pick<Bar, "tempo" | "tempoSteps"> = {
  tempo: { bpm: ONE, ramp: Option.none() },
  tempoSteps: [],
};

/** @hime5 fumx.song.native-song-test.unread-of-note */
const UNREAD_OF_NOTE = {
  nudgeMilliseconds: ONE,
  nudgeSeconds: ONE,
  releaseVelocity: Option.some(ONE),
  articulation: Option.none(),
  lyric: Option.none(),
  bend: [],
  params: [],
  args: [],
} satisfies Partial<Note>;

oracleProperty({
  id: "fumx.song.native-song",
  owns: ["src/song/native-song.ts#nativeSongOf"],
  law: {
    statement:
      "A rule written in Rust gets the title, the tracks, the bars and the notes of the song as they are written in JSON, without the fields that its types do not hold",
    authority: "libs/fumx/skills/write-lint-rules/SKILL.md",
    limits: "up to four tracks, bars and notes that need not fit together",
  },
  histories: {
    arbitrary: record({
      title: string(),
      tracks: array(track, MOST),
      bars: array(bar, MOST),
      notes: array(note, MOST),
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["a track without a role", "a track with a role", "a bar with a mark", "a note"],
  },
  model: (song) => song,
  reached: ({ tracks, bars, notes }) =>
    pipe(
      {
        "a track without a role": pipe(
          tracks,
          Arr.some((found) => Predicate.isNull(found.role)),
        ),
        "a track with a role": pipe(
          tracks,
          Arr.some((found) => Predicate.isNotNull(found.role)),
        ),
        "a bar with a mark": pipe(
          bars,
          Arr.some((found) => Predicate.isNotNull(found.mark)),
        ),
        "a note": Arr.isReadonlyArrayNonEmpty(notes),
      },
      Rec.filter(Boolean),
      Rec.keys,
    ),
  driver: ({ title, tracks, bars, notes }, observe) =>
    Effect.runPromise(
      Effect.sync(() => {
        const song: Song = {
          ...UNREAD_OF_SONG,
          title,
          tracks: pipe(
            tracks,
            Arr.map((found) =>
              Struct.assign(found, {
                role: Option.fromNullOr(found.role),
                into: Option.fromNullOr(found.into),
                ...UNREAD_OF_TRACK,
              }),
            ),
          ),
          bars: pipe(
            bars,
            Arr.map((found) =>
              Struct.assign(found, {
                section: Option.fromNullOr(found.section),
                mark: Option.fromNullOr(found.mark),
                ...UNREAD_OF_BAR,
              }),
            ),
          ),
          notes: pipe(notes, Arr.map(Struct.assign(UNREAD_OF_NOTE))),
        };
        observe("song", nativeSongOf(song));
      }),
    ),
  check: (_history, observations, expected) =>
    differs("song", "the written song without the unread fields", observations, [
      { checkpoint: "song", value: expected },
    ]) ?? pass,
});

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

/** @hime5 fumx.song.native-song-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx.song.native-song-test.plain-amount */
const PLAIN_AMOUNT = 1;

/** @hime5 fumx.song.native-song-test.lone-kind */
const LONE_KIND = 1;

/** @hime5 fumx.song.native-song-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx.song.native-song-test.most */
const MOST = { maxLength: 4 };

/** @hime5 fumx.song.native-song-test.finite */
const finite = double({ noNaN: true, noDefaultInfinity: true });

/** @hime5 fumx.song.native-song-test.role */
const role = constantFrom("melody", "countermelody", "bass", "harmony", "drums", "texture");

/** @hime5 fumx.song.native-song-test.name */
const name = constantFrom("lead", "bass", "pad", "ベース");

/** @hime5 fumx.song.native-song-test.track */
const track = record({
  name,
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

/** @hime5 fumx.song.native-song-test.note-fields */
const NOTE = {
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
};

/** @hime5 fumx.song.native-song-test.note */
const note = record(NOTE);

/** @hime5 fumx.song.native-song-test.notes-of-track */
const notesOfTrack = array(note, MOST);

/** @hime5 fumx.song.native-song-test.played */
const played = record({ track, notes: notesOfTrack });

/** @hime5 fumx.song.native-song-test.parts */
const partsOfSong = array(played, MOST);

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
  tailSeconds: Option.some(PLAIN_AMOUNT),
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
  tempo: { bpm: PLAIN_AMOUNT, ramp: Option.none() },
  tempoSteps: [],
};

/** @hime5 fumx.song.native-song-test.unread-of-note */
const UNREAD_OF_NOTE = {
  nudgeMilliseconds: PLAIN_AMOUNT,
  nudgeSeconds: PLAIN_AMOUNT,
  releaseVelocity: Option.some(PLAIN_AMOUNT),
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
      "A rule written in Rust gets the title, the tracks and the bars of the song as they are written in JSON, and one list for each field of the notes, all in the order of the notes, where a track is the place of the first track of its name; the fields that its types do not hold are left out",
    authority: "libs/fumx/skills/write-lint-rules/SKILL.md",
    limits:
      "up to four tracks with up to four notes each, and up to four bars, that need not fit together",
  },
  histories: {
    arbitrary: record({ title: string(), parts: partsOfSong, bars: array(bar, MOST) }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: [
      "a track without a role",
      "a track with a role",
      "a bar with a mark",
      "notes on two tracks",
      "two tracks of one name",
    ],
  },
  model: ({ title, parts, bars }) => {
    const names = pipe(
      parts,
      Arr.map((part) => part.track.name),
    );
    const notes = pipe(
      parts,
      Arr.flatMap((part) => {
        const place = names.indexOf(part.track.name);
        return pipe(part.notes, Arr.map(Struct.assign({ track: place })));
      }),
    );
    return {
      title,
      tracks: pipe(
        parts,
        Arr.map((part) => part.track),
      ),
      bars,
      notes: {
        track: pipe(
          notes,
          Arr.map((found) => found.track),
        ),
        ...pipe(
          NOTE,
          Rec.map((_arbitrary, field) =>
            pipe(
              notes,
              Arr.map((found) => found[field]),
            ),
          ),
        ),
      },
    };
  },
  reached: ({ parts, bars }) => {
    const names = pipe(
      parts,
      Arr.map((part) => part.track.name),
    );
    return pipe(
      {
        "a track without a role": pipe(
          parts,
          Arr.some((part) => Predicate.isNull(part.track.role)),
        ),
        "a track with a role": pipe(
          parts,
          Arr.some((part) => Predicate.isNotNull(part.track.role)),
        ),
        "a bar with a mark": pipe(
          bars,
          Arr.some((found) => Predicate.isNotNull(found.mark)),
        ),
        "notes on two tracks":
          pipe(
            parts,
            Arr.filter((part) => Arr.isReadonlyArrayNonEmpty(part.notes)),
            Arr.length,
          ) > LONE_KIND,
        "two tracks of one name": new Set(names).size < names.length,
      },
      Rec.filter(Boolean),
      Rec.keys,
    );
  },
  driver: ({ title, parts, bars }, observe) =>
    Effect.runPromise(
      Effect.sync(() => {
        const song: Song = {
          ...UNREAD_OF_SONG,
          title,
          tracks: pipe(
            parts,
            Arr.map((part) =>
              Struct.assign(part.track, {
                role: Option.fromNullOr(part.track.role),
                into: Option.fromNullOr(part.track.into),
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
          notes: pipe(
            parts,
            Arr.flatMap((part) =>
              pipe(
                part.notes,
                Arr.map(Struct.assign({ track: part.track.name, ...UNREAD_OF_NOTE })),
              ),
            ),
          ),
        };
        observe("song", nativeSongOf(song));
      }),
    ),
  check: (_history, observations, expected) =>
    differs("song", "the parts of the song that a native rule reads", observations, [
      { checkpoint: "song", value: expected },
    ]) ?? pass,
});

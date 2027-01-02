import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Effect, Option, Record as Rec, String as Str, pipe } from "effect";
import { array, constantFrom, integer, record } from "fast-check";

import { readSong } from "./index.ts";
import type { SongSource } from "./song-source.ts";

/** @hime5 fumx.read-song.many-songs-test.runs */
const RUNS = 100;

/** @hime5 fumx.read-song.many-songs-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx.read-song.many-songs-test.song-step */
const SONG_STEP = 1;

/** @hime5 fumx.read-song.many-songs-test.lone-song */
const LONE_SONG = 1;

/** @hime5 fumx.read-song.many-songs-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx.read-song.many-songs-test.most-songs */
const MOST = 6;

/** @hime5 fumx.read-song.many-songs-test.deep */
const DEEP = 5000;

/** @hime5 fumx.read-song.many-songs-test.header */
const HEADER = `song "one of many"
instrument keys sample "keys.flac" root C4
track lead instrument keys role melody
`;

/** @hime5 fumx.read-song.many-songs-test.written */
interface Written {
  readonly text: string;
  readonly says: string;
}

/** @hime5 fumx.read-song.many-songs-test.kinds */
const KINDS = {
  plain: (octave): Written => ({
    text: `${HEADER}bar meter 4/4 tempo 120bpm {\n  lead: C${octave} 1/1\n}\n`,
    says: `C${octave}`,
  }),
  importing: (octave): Written => ({
    text: `import { low } from "./notes-${octave}.fumx"\n${HEADER}bar meter 4/4 tempo 120bpm {\n  lead: (low) 1/1\n}\n`,
    says: `D${octave}`,
  }),
  "without a name": (octave): Written => ({
    text: `${HEADER}bar meter 4/4 tempo 120bpm {\n  lead: (low-${octave}) 1/1\n}\n`,
    says: `5:10 Could not resolve reference to Binding named 'low-${octave}'. No Bindings here.`,
  }),
  unfinished: (octave): Written => ({
    text: `${HEADER}bar meter 4/4 tempo 120bpm {\n  lead: C${octave}`,
    says: "5:11 Unexpected end of file.",
  }),
  "too deep": (octave): Written => ({
    text: `let deep = ${Str.repeat(DEEP)("(")}${octave}${Str.repeat(DEEP)(")")}\n`,
    says: "1:1 入れ子が深すぎて読めません",
  }),
} satisfies Readonly<Record<string, (octave: string) => Written>>;

/** @hime5 fumx.read-song.many-songs-test.song */
interface Asked {
  readonly kind: keyof typeof KINDS;
  readonly octave: number;
}

const writtenAs = ({ kind, octave }: Asked): Written => KINDS[kind](String(octave));

const textAt =
  (main: string) =>
  (path: string): string => {
    if (Str.endsWith("main.fumx")(path)) {
      return main;
    }
    const octave = pipe(path, Str.match(/\d(?=\.fumx$)/u), Option.flatMap(Arr.head));
    return `let low = D${Option.getOrElse(octave, () => "")}\n`;
  };

const answerOf = (source: SongSource): string => {
  if (source.status === "valid") {
    return pipe(
      source.song.notes,
      Arr.map(({ spelling }) => spelling),
      Arr.join(" "),
    );
  }
  return pipe(
    source.issues,
    Arr.map(({ line, column, message }) => `${String(line)}:${String(column)} ${message}`),
    Arr.join("\n"),
  );
};

/** @hime5 fumx.read-song.many-songs-test.asked */
const asked = record({
  kind: constantFrom(...Rec.keys(KINDS)),
  octave: integer({ min: 1, max: 7 }),
});

/** @hime5 fumx.read-song.many-songs-test.songs */
const askedSongs = array(asked, { minLength: 1, maxLength: MOST });

oracleProperty({
  id: "fumx.read-song.many-songs",
  owns: ["src/read-song/parse-song/shared-parser.ts#parsedWith"],
  law: {
    statement:
      "A song reads as the same value or the same messages whatever was read before it, whatever is read at the same time, and whether or not those songs could be read",
    authority: "libs/fumx/skills/read-songs/SKILL.md",
    limits: "up to six short songs, one of which may import another file",
  },
  histories: {
    arbitrary: record({ songs: askedSongs, atOnce: constantFrom(LONE_SONG, MOST) }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["a song after one that is too deep", "songs read at once"],
  },
  model: ({ songs }) =>
    pipe(
      songs,
      Arr.map((song) => writtenAs(song).says),
    ),
  reached: ({ songs, atOnce }) => {
    const followed = Arr.zip(songs, Arr.drop(songs, SONG_STEP));
    return pipe(
      {
        "a song after one that is too deep": pipe(
          followed,
          Arr.some(([before, after]) => before.kind === "too deep" && after.kind !== "too deep"),
        ),
        "songs read at once": atOnce > LONE_SONG && songs.length > LONE_SONG,
      },
      Rec.filter(Boolean),
      Rec.keys,
    );
  },
  driver: ({ songs, atOnce }, observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const sources = yield* Effect.forEach(
          songs,
          (song, index) => {
            const text = textAt(writtenAs(song).text);
            return readSong({
              path: `/${String(index)}/main.fumx`,
              read: (path) => pipe(Effect.yieldNow, Effect.as(text(path))),
            });
          },
          { concurrency: atOnce },
        );
        observe("songs", pipe(sources, Arr.map(answerOf)));
      }),
    ),
  check: (_history, observations, expected) =>
    differs("songs", "each song reads as it does alone", observations, [
      { checkpoint: "songs", value: expected },
    ]) ?? pass,
});

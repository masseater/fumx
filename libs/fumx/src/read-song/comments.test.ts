import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Effect, Record as Rec, String as Str, pipe } from "effect";
import { array, constantFrom, record, tuple } from "fast-check";

import { readSong } from "./read-song.ts";

/** @hime5 fumx.read-song.comments-test.path */
const PATH = "/song.fumx";

/** @hime5 fumx.read-song.comments-test.runs */
const RUNS = 100;

/** @hime5 fumx.read-song.comments-test.none */
const NONE = 0;

/** @hime5 fumx.read-song.comments-test.one */
const ONE = 1;

/** @hime5 fumx.read-song.comments-test.most-above */
const MOST_ABOVE = 3;

/** @hime5 fumx.read-song.comments-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [ONE];

/** @hime5 fumx.read-song.comments-test.song */
const SONG = [
  'song "a // b /* c */"',
  'instrument keys sample "https://keys.flac" root C4',
  "track keys instrument keys",
  "bar meter 4/4 tempo 120bpm {",
  '  keys: C4 1/1 lyric "/* la"',
  "}",
] as const;

/** @hime5 fumx.read-song.comments-test.whole-line */
const WHOLE_LINE = ["// a note", "//", '// "quoted"', "// /* open", "/* one */ // two"] as const;

/** @hime5 fumx.read-song.comments-test.blocks */
const BLOCKS = ["/* one */", "/**/", "/* two\n   lines */", "/* // nested */", '/* " */'] as const;

const EVERY = [...BLOCKS, ...WHOLE_LINE] as const;

/** @hime5 fumx.read-song.comments-test.piece */
interface Piece {
  readonly text: string;
  readonly isComment: boolean;
}

/** @hime5 fumx.read-song.comments-test.placed */
interface Placed {
  readonly line: number;
  readonly column: number;
  readonly text: string;
}

/** @hime5 fumx.read-song.comments-test.dressed */
interface Dressed {
  readonly above: readonly string[];
  readonly before: readonly string[];
  readonly after: readonly string[];
}

const code = (text: string): Piece => ({ text, isComment: false });

const partsOf = (text: string): readonly Piece[] =>
  pipe(
    Str.split(text, /(?<=\*\/) (?=\/\/)/u),
    Arr.map((part) => ({ text: part, isComment: true })),
    Arr.intersperse(code(" ")),
  );

const spaced =
  (space: string) =>
  (texts: readonly string[]): readonly Piece[] =>
    pipe(
      texts,
      Arr.flatMap((text) => [...partsOf(text), code(space)]),
    );

const piecesOf = (dressed: readonly Dressed[]): readonly Piece[] =>
  pipe(
    Arr.zip(dressed, [...SONG, ""]),
    Arr.flatMap(([{ above, before, after }, line]) => [
      ...spaced("\n")(above),
      ...spaced(" ")(before),
      code(line),
      ...pipe(
        after,
        Arr.flatMap((text) => [code(" "), ...partsOf(text)]),
      ),
      code("\n"),
    ]),
  );

const textOf = (pieces: readonly Piece[]): string =>
  pipe(
    pieces,
    Arr.map(({ text }) => text),
    Arr.join(""),
  );

const placedOf = (pieces: readonly Piece[]): readonly Placed[] =>
  pipe(
    pieces,
    Arr.map((piece, index) => {
      const lines = pipe(Arr.take(pieces, index), textOf, Str.split("\n"));
      const [last = ""] = Arr.takeRight(lines, ONE);
      return { ...piece, line: lines.length, column: last.length + ONE };
    }),
    Arr.filter(({ isComment }) => isComment),
    Arr.map(({ line, column, text }) => ({ line, column, text })),
  );

/** @hime5 fumx.read-song.comments-test.block */
const block = constantFrom(...BLOCKS);

/** @hime5 fumx.read-song.comments-test.whole-line-arbitrary */
const wholeLine = constantFrom(...EVERY);

/** @hime5 fumx.read-song.comments-test.blocks-arbitrary */
const blocks = array(block, { maxLength: ONE });

/** @hime5 fumx.read-song.comments-test.dressing */
const dressing = record({
  above: array(wholeLine, { maxLength: MOST_ABOVE }),
  before: blocks,
  after: array(wholeLine, { maxLength: ONE }),
});

/** @hime5 fumx.read-song.comments-test.dressings */
const dressings = tuple(
  ...pipe(
    [...SONG, ""],
    Arr.map(() => dressing),
  ),
);

oracleProperty({
  id: "fumx.read-song.comments",
  owns: ["src/read-song/comments.ts#commentsOf"],
  law: {
    statement:
      "The outline of a song lists every line and block comment in the order it is written, at its place and with its whole text, and nothing that stands inside a string",
    authority: "libs/fumx/src/read-song/fumx.langium",
    limits: "a comment never cuts a token in two",
  },
  histories: {
    arbitrary: dressings,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: [
      "a comment after code",
      "a comment before code",
      "a comment over two lines",
      "a comment inside a comment",
    ],
  },
  model: (dressed): readonly Placed[] => placedOf(piecesOf(dressed)),
  reached: (dressed, _trace, expected: readonly Placed[]) => {
    const holds = (part: "before" | "after"): boolean =>
      pipe(
        dressed,
        Arr.some((one) => one[part].length > NONE),
      );
    const says = (word: string): boolean =>
      pipe(
        expected,
        Arr.some(({ text }) => Str.includes(word)(text)),
      );
    return pipe(
      {
        "a comment after code": holds("after"),
        "a comment before code": holds("before"),
        "a comment over two lines": says("\n"),
        "a comment inside a comment": says("// nested"),
      },
      Rec.filter(Boolean),
      Rec.keys,
    );
  },
  driver: (dressed, observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const text = textOf(piecesOf(dressed));
        const { status, outline } = yield* readSong({
          path: PATH,
          read: () => Effect.succeed(text),
        });
        const comments = pipe(
          outline.comments,
          Arr.map(({ line, column, text: comment }) => ({ line, column, text: comment })),
        );
        observe("status", status);
        observe("comments", comments);
      }),
    ),
  check: (_dressed, observations, expected) =>
    differs("comments", "every comment is listed once, where it is written", observations, [
      { checkpoint: "status", value: "valid" },
      { checkpoint: "comments", value: expected },
    ]) ?? pass,
});

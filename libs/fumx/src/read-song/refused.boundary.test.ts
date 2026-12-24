import { expect, it } from "@effect/vitest";
import { Array as Arr, Effect, Record as Rec, String as Str, pipe } from "effect";

import { readSong } from "./read-song.ts";
import type { SongFiles } from "./read-song.ts";

/** @hime5 fumx.test.refused.entry */
const ENTRY = "/songs/main.fumx";

/** @hime5 fumx.test.refused.head */
const HEAD = `song "t"
kit studio { kick "kick.flac" snare "snare.flac" }
instrument keys sample "keys.flac" root C4
sample break "break.flac" slices 16
sample whole "whole.flac"
track drums kit studio
track keys instrument keys
track loop audio
`;

const filesOf = (files: Readonly<Record<string, string>>): SongFiles<string> => ({
  path: ENTRY,
  read: (path) => Effect.fromOption(Rec.get(files, path)).pipe(Effect.mapError(() => path)),
});

const issuesOf = (files: Readonly<Record<string, string>>): Effect.Effect<readonly string[]> =>
  Effect.map(readSong(filesOf(files)), (source) => {
    if (source.status === "valid") {
      return [];
    }
    return pipe(
      source.issues,
      Arr.map(
        (issue) =>
          `${Str.replace("/songs/", "")(issue.path)}:${String(issue.line)}:${String(issue.column)} ${issue.message}`,
      ),
    );
  });

const bar = (line: string): string => `bar meter 4/4 tempo 120bpm {
  ${line}
}
`;

/** @hime5 fumx.test.refused.song-case */
type SongCase = readonly [string, string, readonly string[]];

/** @hime5 fumx.test.refused.deep */
const DEEP = 5000;

/** @hime5 fumx.test.refused.refused-songs */
const REFUSED: readonly SongCase[] = [
  [
    "a tempo of 0",
    "bar meter 4/4 tempo 0bpm { }",
    ["main.fumx:9:21 0bpm は使えません。0 より大きい値を書きます"],
  ],
  [
    "a meter of 0 beats",
    "bar meter 0/4 tempo 120bpm { }",
    ["main.fumx:9:11 0/4 は使えません。0 より大きい値を書きます"],
  ],
  [
    "a control that lasts 0",
    bar("keys.cc 1: 64 0/1, 1 1/1"),
    ["main.fumx:10:17 0/1 は使えません。0 より大きい値を書きます"],
  ],
  [
    "a frequency of 0",
    "bus low fx [lowpass 0Hz]",
    ["main.fumx:9:21 0Hz は使えません。0 より大きい値を書きます"],
  ],
  [
    "a pan beyond the side",
    "bus wide pan 500%",
    ["main.fumx:9:14 500% は使えません。-100% から 100% で書きます"],
  ],
  [
    "a sample cut into 0 slices",
    'sample cut "cut.flac" slices 0',
    ["main.fumx:9:30 0 は使えません。1 以上の整数を書きます"],
  ],
  [
    "a slice past the last one",
    bar("loop: break.slice(16) 1/1"),
    ["main.fumx:10:21 16 は使えません。break のスライスは 0 から 15 です"],
  ],
  [
    "a slice of a sample that is not cut",
    bar("loop: whole.slice(0) 1/1"),
    ["main.fumx:10:9 whole に slices がありません"],
  ],
  [
    "bend points out of order",
    bar("keys: C4 1/1 bend 20ms:1st 10ms:0st"),
    ["main.fumx:10:21 bend の点は時刻の早い順に書きます"],
  ],
  [
    "a ducked track without a depth",
    "duck keys, loop by drums hold 1ms release 2ms depth keys 40%",
    ["main.fumx:9:6 loop の depth がありません"],
  ],
  [
    "two values under one name",
    "let size = 1\nlet size = 2",
    ["main.fumx:10:5 size という名前はすでに使われています"],
  ],
  [
    "two functions under one name",
    "fn up(): number { return 1 }\nfn up(): number { return 2 }",
    ["main.fumx:10:4 up という名前はすでに使われています"],
  ],
  [
    "a value named as a parameter",
    "fn up(size: number): number {\n  let size = 2\n  return size\n}",
    ["main.fumx:10:7 size という名前はすでに使われています"],
  ],
  [
    "a voice declared twice",
    'kit more { kick "a.flac" kick "b.flac" }',
    ["main.fumx:9:26 kick という名前はすでに使われています"],
  ],
  [
    "an attribute given twice",
    bar("keys: C4 1/1 vel 0.5 vel 0.7"),
    ["main.fumx:10:24 同じ指定は 1 つの音に 1 つだけ書きます"],
  ],
  [
    "two articulations on a note",
    bar("keys: C4 1/1 staccato accent"),
    ["main.fumx:10:25 staccato、legato、accent は 1 つの音にどれか 1 つだけ書きます"],
  ],
  [
    "two lines of one controller",
    bar("keys.cc 1: 64 1/1\n  keys.cc 1: 1 1/1"),
    ["main.fumx:11:8 keys.cc 1 の行は 1 小節に 1 つだけ書きます"],
  ],
  [
    "two grooves",
    "groove swing 1/8 20%\ngroove swing 1/16 20%",
    ["main.fumx:10:1 groove は 1 曲に 1 つだけ書きます"],
  ],
  [
    "buses that send to each other",
    "bus one send two 10%\nbus two send one 10%",
    [
      "main.fumx:9:9 send をたどると one に戻るので、音が鳴り止みません",
      "main.fumx:10:9 send をたどると two に戻るので、音が鳴り止みません",
    ],
  ],
  [
    "a return outside a function",
    `${bar("keys: C4 1/1")}return 1\n${bar("keys: D4 1/1")}`,
    ["main.fumx:12:1 return は fn の中に書きます"],
  ],
  [
    "values that need each other",
    "let one = two\nlet two = one",
    ["main.fumx:10:1 two の値を決めるのに two の値が要ります"],
  ],
  [
    "a loop that is too long",
    "repeat 1000000000 { }",
    [
      "main.fumx:9:1 評価が手数の上限（1000000）を超えました。止まらない繰り返しか再帰がないか確かめてください",
    ],
  ],
  [
    "a list that is too long",
    "let many = range(1000000000)",
    ["main.fumx:9:12 リストや文字列が長すぎます。長さの上限は 100000 です"],
  ],
  [
    "a list that doubles too often",
    "let many = [1]\nrepeat 64 { many = many + many }",
    ["main.fumx:10:20 リストや文字列が長すぎます。長さの上限は 100000 です"],
  ],
  [
    "the wrong number of arguments",
    "let size = len([1], [2])",
    ["main.fumx:9:12 len にはリストか文字列を 1 つ渡します"],
  ],
  [
    "the length of a number",
    "let size = len(5)",
    ["main.fumx:9:12 len にはリストか文字列を 1 つ渡します"],
  ],
  [
    "a tie on a note of no length",
    bar("keys: C4 0/1 tie, C4 1/1"),
    ["main.fumx:10:16 tie の続きの音が次の小節の頭にありません"],
  ],
  [
    "a name nobody declared, once",
    bar("keys: C4 (long / 2), C4 1/2"),
    ["main.fumx:10:13 Could not resolve reference to Binding named 'long'."],
  ],
  [
    "nesting that is too deep",
    `let deep = ${Str.repeat(DEEP)("(")}1${Str.repeat(DEEP)(")")}`,
    ["main.fumx:1:1 入れ子が深すぎて読めません"],
  ],
];

for (const [name, body, expected] of REFUSED) {
  it.effect(`refuses ${name}`, () =>
    Effect.map(issuesOf({ [ENTRY]: `${HEAD}${body}\n` }), (issues) => {
      expect(issues).toStrictEqual(expected);
    }),
  );
}

/** @hime5 fumx.test.refused.accepted-songs */
const ACCEPTED: readonly (readonly [string, string])[] = [
  [
    "two loops over the same name",
    "for step in [1] { let one = step }\nfor step in [2] { let two = step }",
  ],
  [
    "two passes over the same name in one line",
    bar("keys: each step in [1, 2] { C4 1/4 }, each step in [1, 2] { D4 1/4 }"),
  ],
  ["one name in both branches", "let up = true\nif up { let step = 1 } else { let step = 2 }"],
  ["a note of no length", bar("keys: C4 0/1, D4 1/1")],
  [
    "a note held for thousands of bars",
    `${bar("keys: C4 1/1 tie")}${Str.repeat(DEEP)("bar { keys: C4 1/1 tie }\n")}bar { keys: C4 1/1 }`,
  ],
];

for (const [name, body] of ACCEPTED) {
  it.effect(`reads ${name}`, () =>
    Effect.map(issuesOf({ [ENTRY]: `${HEAD}${body}\n` }), (issues) => {
      expect(issues).toStrictEqual([]);
    }),
  );
}

it.effect("reports a problem of an imported function once, in the file that has it", () =>
  Effect.gen(function* imported() {
    const issues = yield* issuesOf({
      [ENTRY]: `import { loud } from "./theory.fumx"\n${HEAD}repeat 5 { ${bar("keys: C4 1/1 vel (loud(2))")} }\n`,
      "/songs/theory.fumx": "fn loud(size: number): number {\n  return [size][3]\n}\n",
    });

    expect(issues).toStrictEqual(["theory.fumx:2:10 リストの範囲の外を引きました"]);
  }),
);

it.effect("reports only the imported file while that file is unfinished", () =>
  Effect.gen(function* unfinished() {
    const issues = yield* issuesOf({
      [ENTRY]: `import { low } from "./notes.fumx"\n${HEAD}${bar("keys: (low) 1/1")}`,
      "/songs/notes.fumx": "let low =\n",
    });

    expect(issues).toStrictEqual(["notes.fumx:1:10 Unexpected end of file."]);
  }),
);

it.effect("places the notes of an imported function at its call", () =>
  Effect.gen(function* called() {
    const source = yield* readSong(
      filesOf({
        [ENTRY]: `import { verse } from "./parts.fumx"\nsong "t"\n\n\n\n\n\n\nverse(C4)\n`,
        "/songs/parts.fumx": `${HEAD}fn verse(root: pitch) {\n  ${bar("keys: (root) 1/1")}}\n`,
      }),
    );
    const lines = pipe(
      Arr.of(source),
      Arr.flatMap((read) => {
        if (read.status === "invalid") {
          return pipe(
            read.issues,
            Arr.map((issue) => issue.message),
          );
        }
        return pipe(
          read.song.notes,
          Arr.map((note) => String(note.sourceLine)),
        );
      }),
    );

    expect(lines).toStrictEqual(["9"]);
  }),
);

it.effect("asks for an absolute path", () =>
  Effect.gen(function* relative() {
    const source = yield* readSong({ path: "main.fumx", read: () => Effect.succeed(HEAD) });

    expect(source).toMatchObject({
      status: "invalid",
      issues: [{ path: "main.fumx", message: "/ から始まる絶対パスを渡します" }],
    });
  }),
);

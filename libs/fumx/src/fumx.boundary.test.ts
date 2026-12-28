import { layer as fixtureLayer } from "@effect/platform-node/NodeServices";
import { layer } from "@effect/vitest";
import { assertTrue, deepStrictEqual } from "@effect/vitest/utils";
import type { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { testRepository } from "@r_masseater/vpa-lintframe/testing";
import { checkTool } from "@r_masseater/vpa/run";
import { Array as Arr, Effect, String as Str, pipe } from "effect";

import { definePlugin, defineRule, fumx, nativePlugin } from "./fumx.ts";
import type { FumxSettings } from "./types.ts";

type Findings = Effect.Success<ReturnType<typeof lintFiles>>;

/** @hime5 fumx.test.boundary.song */
const SONG = `song "low end"

instrument bass sample "bass.flac" root C2

track low instrument bass role bass

bar meter 4/4 tempo 110bpm {
  low: C2 1/2, D3 1/2
}
`;

/** @hime5 fumx.test.boundary.not-utf8 */
const NOT_UTF8 = Buffer.from("fffe00", "hex");

/** @hime5 fumx.test.boundary.native-plugin */
const NATIVE = new URL("../test-plugin/Cargo.toml", import.meta.url).href;

/** @hime5 fumx.test.boundary.native-timeout */
const NATIVE_TIMEOUT = 600_000;

/** @hime5 fumx.test.boundary.plugin */
const local = definePlugin({
  rules: {
    "every-song": defineRule({
      meta: { description: "Reports the title of every song" },
      check: (context) => {
        context.report({ line: 1, message: context.song.title });
      },
    }),
  },
});

const sortedPairs = (findings: Findings): readonly string[] =>
  pipe(
    findings,
    Arr.map(({ rule, file }) => `${rule} ${file}`),
    Arr.sortBy(Str.Order),
  );

/** @hime5 fumx.test.boundary.refuses-no-rules */
const refusesNoRules = Effect.gen(function* refusesNoRules() {
  const { root } = yield* testRepository(fumx(), {
    "vite.config.ts": "export default { fumx: {} };\n",
    "songs/a.fumx": SONG,
  });
  const failure = yield* Effect.flip(checkTool(fumx(), root));
  assertTrue(Str.includes("有効なルールが 0 個")(failure.message));
});

/** @hime5 fumx.test.boundary.runs-typescript-and-rust */
const runsTypeScriptAndRust = Effect.gen(function* runsTypeScriptAndRust() {
  const { lint } = yield* testRepository(fumx(), {
    "songs/a.fumx": SONG,
    "b.fumx": SONG,
    "notes.txt": SONG,
  });
  const findings = yield* lint({
    plugins: { local, rs: nativePlugin(NATIVE) },
    rules: { "local/every-song": "error", "rs/bass-ceiling": "error" },
    ignores: ["b.fumx"],
  });
  deepStrictEqual(sortedPairs(findings), [
    "local/every-song songs/a.fumx",
    "rs/bass-ceiling songs/a.fumx",
  ]);
});

/** @hime5 fumx.test.boundary.song-with-import */
const IMPORTING = `import { low } from "./notes.fumx"
${pipe(SONG, Str.replace("D3 1/2", "(low) 1/2"))}`;

/** @hime5 fumx.test.boundary.broken-import */
const BROKEN = ["fumx/parse a.fumx", "fumx/parse notes.fumx"];

/** @hime5 fumx.test.boundary.notes-over-time */
const NOTES: readonly (readonly [string, readonly string[]])[] = [
  ["let low = C2\n", []],
  ["let low = D3\n", ["rs/bass-ceiling a.fumx"]],
  ["let low =\n", BROKEN],
  ["let low =\n", BROKEN],
];

/** @hime5 fumx.test.boundary.rechecks-a-song */
const rechecksSong = Effect.gen(function* rechecksSong() {
  const { write, lint } = yield* testRepository(fumx(), {
    "a.fumx": IMPORTING,
    "notes.fumx": "let low = C2\n",
  });
  const settings: FumxSettings = {
    plugins: { rs: nativePlugin(NATIVE) },
    rules: { "rs/bass-ceiling": "error" },
  };
  yield* Effect.forEach(
    NOTES,
    ([text, expected]) =>
      Effect.gen(function* rechecked() {
        yield* write({ "notes.fumx": text });
        const findings = yield* lint(settings);
        deepStrictEqual(sortedPairs(findings), expected);
      }),
    { concurrency: 1 },
  );
});

/** @hime5 fumx.test.boundary.reports-not-utf8 */
const reportsNotUtf8 = Effect.gen(function* reportsNotUtf8() {
  const { lint } = yield* testRepository(fumx(), { "bytes.fumx": NOT_UTF8, "a.fumx": SONG });
  const findings = yield* lint({
    plugins: { local },
    rules: { "local/every-song": "error" },
  });
  deepStrictEqual(sortedPairs(findings), ["fumx/parse bytes.fumx", "local/every-song a.fumx"]);
});

layer(fixtureLayer)("fumx", (it) => {
  it.effect("refuses to run without a rule", () => refusesNoRules);

  it.effect(
    "runs a rule written in Rust next to one written in TypeScript",
    () => runsTypeScriptAndRust,
    {
      timeout: NATIVE_TIMEOUT,
    },
  );

  it.effect("checks a song again when only a song it imports changed", () => rechecksSong, {
    timeout: NATIVE_TIMEOUT,
  });

  it.effect("reports a file that is not UTF-8 and lints the rest", () => reportsNotUtf8);
});

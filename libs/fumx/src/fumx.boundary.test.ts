import { layer as fixtureLayer } from "@effect/platform-node/NodeServices";
import { layer } from "@effect/vitest";
import { assertTrue, deepStrictEqual } from "@effect/vitest/utils";
import type { mergeOutcomes, installAll, defineTool } from "@r_masseater/vpa";
import { checkTool } from "@r_masseater/vpa/run";
import { Array as Arr, Effect, FileSystem, Path, Record as Rec, String as Str, pipe } from "effect";
import type { Scope } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

import { definePlugin, defineRule, fumx, nativePlugin } from "./fumx.ts";
import { linter } from "./linter.ts";
import type { FumxSettings } from "./types.ts";

type Outcome = ReturnType<typeof mergeOutcomes>;

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

/** @hime5 fumx.test.boundary.fixture-services */
type FixtureServices = ToolServices | Scope.Scope;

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

/** @hime5 fumx.test.boundary.native */
interface Native {
  readonly language: string;
  readonly url: string;
}

/** @hime5 fumx.test.boundary.natives */
const NATIVES: readonly Native[] = [
  { language: "Rust", url: new URL("../test-plugin/Cargo.toml", import.meta.url).href },
  { language: "Blood", url: new URL("../test-plugin-blood/package.blood", import.meta.url).href },
];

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

const repository = (
  files: Readonly<Record<string, string | Uint8Array>>,
): Effect.Effect<string, never, FixtureServices> =>
  Effect.gen(function* directory() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "fumx-" }).pipe(Effect.orDie);
    yield* Effect.forEach(
      Rec.toEntries(files),
      ([file, content]) => {
        const target = path.join(root, file);
        const made = fs.makeDirectory(path.dirname(target), { recursive: true });
        if (typeof content === "string") {
          return made.pipe(Effect.andThen(fs.writeFileString(target, content)));
        }
        return made.pipe(Effect.andThen(fs.writeFile(target, content)));
      },
      { concurrency: 1 },
    ).pipe(Effect.orDie);
    yield* spawner
      .exitCode(ChildProcess.make("git", ["init", "-q"], { cwd: root }))
      .pipe(Effect.orDie);
    return root;
  });

const checked = (
  root: string,
  settings: FumxSettings,
): Effect.Effect<Outcome, ToolError, ToolServices> =>
  linter.check({ key: "fumx", root, configFiles: [], settings, arguments: [] });

const sortedPairs = (outcome: Outcome): readonly string[] =>
  pipe(
    outcome.findings,
    Arr.map(({ rule, file }) => `${rule} ${file}`),
    Arr.sortBy(Str.Order),
  );

/** @hime5 fumx.test.boundary.refuses-no-rules */
const refusesNoRules = Effect.gen(function* refusesNoRules() {
  const root = yield* repository({
    "vite.config.ts": "export default { fumx: {} };\n",
    "songs/a.fumx": SONG,
  });
  const failure = yield* Effect.flip(checkTool(fumx(), root));
  assertTrue(Str.includes("有効なルールが 0 個")(failure.message));
});

const runsBesideTypeScript = ({ url }: Native): Effect.Effect<void, ToolError, FixtureServices> =>
  Effect.gen(function* runsBeside() {
    const root = yield* repository({ "songs/a.fumx": SONG, "b.fumx": SONG, "notes.txt": SONG });
    const outcome = yield* checked(root, {
      plugins: { local, native: nativePlugin(url) },
      rules: { "local/every-song": "error", "native/bass-ceiling": "error" },
      ignores: ["b.fumx"],
    });
    deepStrictEqual(sortedPairs(outcome), [
      "local/every-song songs/a.fumx",
      "native/bass-ceiling songs/a.fumx",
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
  ["let low = D3\n", ["native/bass-ceiling a.fumx"]],
  ["let low =\n", BROKEN],
  ["let low =\n", BROKEN],
];

const rechecksSong = ({ url }: Native): Effect.Effect<void, ToolError, FixtureServices> =>
  Effect.gen(function* rechecks() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* repository({ "a.fumx": IMPORTING, "notes.fumx": "let low = C2\n" });
    const settings: FumxSettings = {
      plugins: { native: nativePlugin(url) },
      rules: { "native/bass-ceiling": "error" },
    };
    yield* Effect.forEach(
      NOTES,
      ([text, expected]) =>
        Effect.gen(function* rechecked() {
          yield* fs.writeFileString(path.join(root, "notes.fumx"), text).pipe(Effect.orDie);
          const outcome = yield* checked(root, settings);
          deepStrictEqual(sortedPairs(outcome), expected);
        }),
      { concurrency: 1 },
    );
  });

/** @hime5 fumx.test.boundary.reports-not-utf8 */
const reportsNotUtf8 = Effect.gen(function* reportsNotUtf8() {
  const root = yield* repository({ "bytes.fumx": NOT_UTF8, "a.fumx": SONG });
  const outcome = yield* checked(root, {
    plugins: { local },
    rules: { "local/every-song": "error" },
  });
  deepStrictEqual(sortedPairs(outcome), ["fumx/parse bytes.fumx", "local/every-song a.fumx"]);
});

layer(fixtureLayer, { excludeTestServices: true })("fumx", (it) => {
  it.effect("refuses to run without a rule", () => refusesNoRules);

  it.effect.each(NATIVES)(
    "runs a rule written in $language next to one written in TypeScript",
    runsBesideTypeScript,
    { timeout: NATIVE_TIMEOUT },
  );

  it.effect.each(NATIVES)(
    "checks a song with a $language rule again when only a song it imports changed",
    rechecksSong,
    { timeout: NATIVE_TIMEOUT },
  );

  it.effect("reports a file that is not UTF-8 and lints the rest", () => reportsNotUtf8);
});

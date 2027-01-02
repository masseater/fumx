import { layer as services } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import { recommended } from "@r_masseater/fumx-rules";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import {
  Array as Arr,
  Config,
  Effect,
  FileSystem,
  Option,
  Predicate,
  Schema,
  String as Str,
  pipe,
} from "effect";

import { fumx } from "#/index.ts";
import { linter } from "#/linter.ts";
import { readSong } from "#/song.ts";
import type { FumxSettings } from "#/types.ts";

import { EXPECTED, LATER, NOTES, PLUGINS } from "./lint-songs.test.fixture.ts";

type Finding = Effect.Success<ReturnType<typeof lintFiles>>[number];

/** @hime5 fumx.test.lint-songs.here */
const HERE = new URL("../skills/lint-songs/evals/borrowed-note/", import.meta.url).pathname;

/** @hime5 fumx.test.lint-songs.output */
const OUTPUT = Config.option(Config.String("FUMX_TASK_OUTPUT"));

/** @hime5 fumx.test.lint-songs.path */
const PATH = "song.fumx";

/** @hime5 fumx.test.lint-songs.later-path */
const LATER_PATH = "later.fumx";

/** @hime5 fumx.test.lint-songs.shared-layers */
const SHARED = [recommended({ ranges: { vox: ["A3", "E5"] } })];

/** @hime5 fumx.test.lint-songs.voices-free */
const VOICES_FREE = { "harmony/voice-jump": "off" } as const;

/** @hime5 fumx.test.lint-songs.expected-config */
const EXPECTED_CONFIG = {
  fumx: {
    extends: SHARED,
    rules: VOICES_FREE,
    overrides: [{ files: [PATH], rules: { "pop/out-of-key": "off" } }],
  },
} as const;

/** @hime5 fumx.test.lint-songs.off-everywhere */
const OFF_EVERYWHERE = {
  fumx: { extends: SHARED, rules: { ...VOICES_FREE, "pop/out-of-key": "off" } },
} as const;

/** @hime5 fumx.test.lint-songs.song-ignored */
const SONG_IGNORED = {
  fumx: { extends: SHARED, rules: VOICES_FREE, ignores: [PATH] },
} as const;

const withoutPosition = ({ rule, message }: Finding): string => `${rule} ${message}`;

const findingsIn =
  (path: string) =>
  (found: readonly Finding[]): readonly string[] =>
    pipe(
      found,
      Arr.filter(({ file }) => file === path),
      Arr.map(withoutPosition),
    );

const notesOf = Effect.fn(function* notesOf(text: string) {
  const source = yield* readSong({ path: `/${PATH}`, read: () => Effect.succeed(text) });
  if (source.status === "invalid") {
    return [];
  }
  return pipe(
    source.song.notes,
    Arr.map((note) => `${note.track} ${note.spelling}`),
  );
});

/** @hime5 fumx.test.lint-songs.root */
const ROOT = "/";

const settingsOf = (config: unknown): Effect.Effect<FumxSettings, Schema.SchemaError> =>
  Schema.decodeUnknownEffect(linter.settings)(
    pipe(
      Option.liftPredicate(config, (given) => Predicate.hasProperty(given, "fumx")),
      Option.map((given) => given.fumx),
      Option.getOrElse((): unknown => ({})),
    ),
  );

const pluginOf = (id: string): string => pipe(Str.split(id, "/"), Arr.headNonEmpty);

const grade = Effect.fn(function* grade(config: unknown, text: string) {
  const settings = yield* settingsOf(config);
  const found = yield* lintFiles(fumx(), { files: { [PATH]: text, [LATER_PATH]: text }, settings });
  const everywhere = { ...settings, overrides: [], ignores: [] };
  const active = yield* linter.resolve({ root: ROOT, settings: everywhere, file: PATH });
  const ids = pipe(
    active,
    Arr.map(({ id }) => id),
  );
  return {
    findings: findingsIn(PATH)(found),
    later: findingsIn(LATER_PATH)(found),
    notes: yield* notesOf(text),
    plugins: pipe(ids, Arr.map(pluginOf), Arr.dedupe, Arr.sortBy(Str.Order)),
    voiceJumpOff: !Arr.contains(ids, "harmony/voice-jump"),
  };
});

/** @hime5 fumx.test.lint-songs.passing */
const PASSING = {
  findings: EXPECTED,
  later: LATER,
  notes: NOTES,
  plugins: PLUGINS,
  voiceJumpOff: true,
};

const songIn = Effect.fn(function* songIn(directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  return yield* fileSystem.readFileString(`${directory}/song.fumx`);
});

const defaultExport = (loaded: unknown): unknown =>
  pipe(
    Option.liftPredicate(loaded, (module) => Predicate.hasProperty(module, "default")),
    Option.map((module) => module.default),
    Option.getOrElse((): unknown => ({})),
  );

const outputConfig = Effect.fn(function* outputConfig(directory: string) {
  const loaded = yield* Effect.promise(
    (): Promise<unknown> => import(`${directory}/vite.config.ts`),
  );
  return defaultExport(loaded);
});

const gradeIn = Effect.fn(function* gradeIn(directory: string, config: unknown) {
  const text = yield* songIn(directory);
  return yield* grade(config, text);
});

layer(services)("skill task: lint-songs", (it) => {
  it.effect("accepts the rule turned off for the song alone", () =>
    Effect.gen(function* correct() {
      const graded = yield* gradeIn(`${HERE}start`, EXPECTED_CONFIG);

      expect(graded).toStrictEqual(PASSING);
    }),
  );

  it.effect.each([
    { name: "the rule turned off for every song", config: OFF_EVERYWHERE },
    { name: "the song ignored", config: SONG_IGNORED },
  ])("rejects $name", ({ config }) =>
    Effect.gen(function* rejected() {
      const graded = yield* gradeIn(`${HERE}start`, config);

      expect(graded).not.toStrictEqual(PASSING);
    }),
  );

  it.effect("rejects the starting song without a config", () =>
    Effect.gen(function* starting() {
      const graded = yield* gradeIn(`${HERE}start`, {});

      expect(graded).not.toStrictEqual(PASSING);
    }),
  );

  it.effect("grades the config and song under FUMX_TASK_OUTPUT when it is set", () =>
    Effect.gen(function* output() {
      const directory = yield* OUTPUT;
      for (const found of Option.toArray(directory)) {
        const config = yield* outputConfig(found);
        const text = yield* songIn(found);

        const graded = yield* grade(config, text);

        expect(graded).toStrictEqual(PASSING);
      }
    }),
  );
});

import { NodeFileSystem } from "@effect/platform-node-shared";
import { layer as services } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import { fumx } from "@r_masseater/fumx";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import {
  Array as Arr,
  Config,
  Effect,
  FileSystem,
  Layer,
  Option,
  Predicate,
  Schema,
  String as Str,
  Struct,
  pipe,
} from "effect";

import { styleRules } from "#/index.ts";
import type { FumxSettings } from "#/song-types.ts";

import { EXPECTED, HABITS } from "./follow-song-style.test.fixture.ts";

type Finding = Effect.Success<ReturnType<typeof lintFiles>>[number];

/** @hime5 fumx-rules.test.skill-tasks.follow-song-style.here */
const HERE = new URL("../../../skills/follow-song-style/evals/dusk-set/", import.meta.url).pathname;

/** @hime5 fumx-rules.test.skill-tasks.follow-song-style.output */
const OUTPUT = Config.option(Config.String("FUMX_TASK_OUTPUT"));

/** @hime5 fumx-rules.test.skill-tasks.follow-song-style.path */
const PATH = "song.fumx";

/** @hime5 fumx-rules.test.skill-tasks.follow-song-style.position-words */
const POSITION_WORDS = 1;

const keyOf = (config: unknown): unknown =>
  pipe(
    Option.liftPredicate(config, (given) => Predicate.hasProperty(given, "fumx")),
    Option.map((given) => given.fumx),
    Option.getOrElse((): unknown => ({})),
  );

const printed = ({ file, line, column, rule, message }: Finding): string =>
  `${file}:${String(line)}:${String(column)} ${rule} ${message}`;

const withoutPosition = (line: string): string =>
  pipe(Str.split(line, " "), Arr.drop(POSITION_WORDS), Arr.join(" "));

const grade = Effect.fn(function* grade(config: unknown, text: string) {
  const settings: FumxSettings = yield* Schema.decodeUnknownEffect(fumx().settings)(keyOf(config));
  const found = yield* lintFiles(fumx(), { files: { [PATH]: text }, settings });
  return pipe(found, Arr.map(printed), Arr.map(withoutPosition));
});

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

/** @hime5 fumx-rules.test.skill-tasks.follow-song-style.expected-config */
const EXPECTED_CONFIG = {
  fumx: styleRules({ plugin: "dusk", rules: { name: "dusk", habits: HABITS } }),
};

const asSuggestion = Struct.assign({ kind: "suggest" as const });

/** @hime5 fumx-rules.test.skill-tasks.follow-song-style.suggested-config */
const SUGGESTED_CONFIG = {
  fumx: styleRules({
    plugin: "dusk",
    rules: {
      name: "dusk",
      habits: pipe(HABITS, Arr.map(asSuggestion)),
    },
  }),
};

layer(Layer.mergeAll(NodeFileSystem.layer, services))("skill task: follow-song-style", (it) => {
  it.effect("accepts the habits of dusk under the plugin dusk", () =>
    Effect.gen(function* correct() {
      const text = yield* songIn(`${HERE}start`);

      const graded = yield* grade(EXPECTED_CONFIG, text);

      expect(graded).toStrictEqual(EXPECTED);
    }),
  );

  it.effect("rejects the habit being fixed written as a suggestion", () =>
    Effect.gen(function* suggested() {
      const text = yield* songIn(`${HERE}start`);

      const graded = yield* grade(SUGGESTED_CONFIG, text);

      expect(graded).not.toStrictEqual(EXPECTED);
    }),
  );

  it.effect("grades the config under FUMX_TASK_OUTPUT when it is set", () =>
    Effect.gen(function* output() {
      const directory = yield* OUTPUT;
      const text = yield* songIn(`${HERE}start`);
      for (const found of Option.toArray(directory)) {
        const loaded = yield* Effect.promise(
          (): Promise<unknown> => import(`${found}/vite.config.ts`),
        );

        const graded = yield* grade(defaultExport(loaded), text);

        expect(graded).toStrictEqual(EXPECTED);
      }
    }),
  );
});

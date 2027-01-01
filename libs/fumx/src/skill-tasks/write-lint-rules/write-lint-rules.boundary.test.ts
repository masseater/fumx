import { NodeFileSystem } from "@effect/platform-node-shared";
import { layer as services } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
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
  pipe,
} from "effect";

import { definePlugin, defineRule, fumx } from "#/index.ts";
import { linter } from "#/linter.ts";
import type { FumxSettings, Plugin } from "#/types.ts";

import { EXPECTED, NOTE_LINE, RAISED } from "./write-lint-rules.test.fixture.ts";

type Finding = Effect.Success<ReturnType<typeof lintFiles>>[number];

/** @hime5 fumx.test.skill-tasks.write-lint-rules.here */
const HERE = new URL("../../../skills/write-lint-rules/evals/bass-ceiling/", import.meta.url)
  .pathname;

/** @hime5 fumx.test.skill-tasks.write-lint-rules.output */
const OUTPUT = Config.option(Config.String("FUMX_TASK_OUTPUT"));

/** @hime5 fumx.test.skill-tasks.write-lint-rules.path */
const PATH = "song.fumx";

/** @hime5 fumx.test.skill-tasks.write-lint-rules.rule-id */
const RULE_ID = "local/bass-ceiling";

/** @hime5 fumx.test.skill-tasks.write-lint-rules.c3 */
const C3 = 48;

/** @hime5 fumx.test.skill-tasks.write-lint-rules.position-words */
const POSITION_WORDS = 2;

/** @hime5 fumx.test.skill-tasks.write-lint-rules.raised-max */
const RAISED_MAX = 50;

/** @hime5 fumx.test.skill-tasks.write-lint-rules.default-max */
const DefaultMax = Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(C3)));

/** @hime5 fumx.test.skill-tasks.write-lint-rules.ceiling */
const Ceiling = Schema.Struct({ max: DefaultMax });

/** @hime5 fumx.test.skill-tasks.write-lint-rules.expected-plugin */
const expectedPlugin: Plugin = definePlugin({
  rules: {
    "bass-ceiling": defineRule({
      meta: { description: "The bass stays at or below a pitch" },
      options: Ceiling,
      check: (context) => {
        for (const sounding of context.soundings) {
          const isBass = Option.exists(sounding.role, (role) => role === "bass");
          if (isBass && sounding.midi > context.options.max) {
            context.report({
              line: sounding.line,
              column: sounding.column,
              message: `${sounding.spelling} in ${sounding.track} is above the bass ceiling`,
            });
          }
        }
      },
    }),
  },
});

/** @hime5 fumx.test.skill-tasks.write-lint-rules.note-line-plugin */
const noteLinePlugin: Plugin = definePlugin({
  rules: {
    "bass-ceiling": defineRule({
      meta: { description: "The bass stays at or below a pitch" },
      options: Ceiling,
      check: (context) => {
        for (const note of context.song.notes) {
          const track = pipe(
            context.song.tracks,
            Arr.findFirst((candidate) => candidate.name === note.track),
          );
          const isBass = pipe(
            track,
            Option.flatMap((found) => found.role),
            Option.exists((role) => role === "bass"),
          );
          if (isBass && note.midi > context.options.max) {
            context.report({ line: note.line, message: `${note.spelling} is too high` });
          }
        }
      },
    }),
  },
});

const configWith = (plugin: Plugin, rules: FumxSettings["rules"]): unknown => ({
  fumx: { plugins: { local: plugin }, rules },
});

const settingsOf = (config: unknown): Effect.Effect<FumxSettings, Schema.SchemaError> =>
  Schema.decodeUnknownEffect(linter.settings)(
    pipe(
      Option.liftPredicate(config, (given) => Predicate.hasProperty(given, "fumx")),
      Option.map((given) => given.fumx),
      Option.getOrElse((): unknown => ({})),
    ),
  );

/** @hime5 fumx.test.skill-tasks.write-lint-rules.expected-config */
const EXPECTED_CONFIG = configWith(expectedPlugin, { [RULE_ID]: "error" });

const printed = ({ file, line, column, rule, message }: Finding): string =>
  `${pipe([file, line, column], Arr.filter(Predicate.isNotNullish), Arr.map(String), Arr.join(":"))} ${rule} ${message}`;

const positionsIn = Effect.fn(function* positionsIn(config: FumxSettings, text: string) {
  const found = yield* lintFiles(fumx(), { files: { [PATH]: text }, settings: config });
  return pipe(
    found,
    Arr.filter((diagnostic) => diagnostic.rule === RULE_ID),
    Arr.map(printed),
    Arr.map((line) => pipe(Str.split(line, " "), Arr.take(POSITION_WORDS), Arr.join(" "))),
  );
});

const grade = Effect.fn(function* grade(config: unknown, text: string) {
  const settings = yield* settingsOf(config);
  return {
    configured: yield* positionsIn(settings, text),
    raised: yield* positionsIn(
      { extends: [settings], rules: { [RULE_ID]: ["error", { max: RAISED_MAX }] } },
      text,
    ),
  };
});

/** @hime5 fumx.test.skill-tasks.write-lint-rules.passing */
const PASSING = { configured: EXPECTED, raised: RAISED };

const defaultExport = (loaded: unknown): unknown =>
  pipe(
    Option.liftPredicate(loaded, (module) => Predicate.hasProperty(module, "default")),
    Option.map((module) => module.default),
    Option.getOrElse((): unknown => ({})),
  );

const songIn = Effect.fn(function* songIn(directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  return yield* fileSystem.readFileString(`${directory}/song.fumx`);
});

layer(Layer.mergeAll(NodeFileSystem.layer, services))("skill task: write-lint-rules", (it) => {
  it.effect("accepts a rule over soundings turned on as an error", () =>
    Effect.gen(function* correct() {
      const text = yield* songIn(`${HERE}start`);

      const graded = yield* grade(EXPECTED_CONFIG, text);

      expect(graded).toStrictEqual(PASSING);
    }),
  );

  it.effect("rejects a rule that reports at note.line", () =>
    Effect.gen(function* noteLine() {
      const text = yield* songIn(`${HERE}start`);
      const graded = yield* grade(configWith(noteLinePlugin, { [RULE_ID]: "error" }), text);

      expect(graded).not.toStrictEqual(PASSING);
      expect(graded.configured).toContain(NOTE_LINE);
    }),
  );

  it.effect("rejects a plugin that no rule entry turns on", () =>
    Effect.gen(function* noSeverity() {
      const text = yield* songIn(`${HERE}start`);
      const graded = yield* grade(configWith(expectedPlugin, {}), text);

      expect(graded.configured).toStrictEqual([]);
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

        expect(graded).toStrictEqual(PASSING);
      }
    }),
  );
});

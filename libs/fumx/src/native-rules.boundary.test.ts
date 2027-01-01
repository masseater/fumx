import { layer as fixtureLayer } from "@effect/platform-node/NodeServices";
import { layer } from "@effect/vitest";
import { assertUndefined, deepStrictEqual } from "@effect/vitest/utils";
import type { installAll, defineTool } from "@r_masseater/vpa";
import { Arbitrary, Array as Arr, Effect, Equal, Option, Schema, Struct, pipe } from "effect";

import { readSong } from "#/read-song/index.ts";
import type { Song } from "#/song/index.ts";

import { definePlugin, defineRule, nativePlugin } from "./fumx.ts";
import { findingsOf } from "./lint.ts";
import { linter } from "./linter.ts";

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

type Found = Effect.Success<ReturnType<typeof findingsOf>>;

/** @hime5 fumx.test.native-rules.timeout */
const TIMEOUT = 600_000;

/** @hime5 fumx.test.native-rules.runs */
const RUNS = 300;

/** @hime5 fumx.test.native-rules.path */
const PATH = "/a.fumx";

/** @hime5 fumx.test.native-rules.ceiling */
const CEILING = 48;

/** @hime5 fumx.test.native-rules.notes */
const NOTES = 4;

/** @hime5 fumx.test.native-rules.tracks */
const TRACKS = { fewest: 1, most: 5 };

/** @hime5 fumx.test.native-rules.max */
const Max = Schema.Int.check(Schema.isBetween({ minimum: 20, maximum: 75 }));

/** @hime5 fumx.test.native-rules.role */
const Role = Schema.Literals(["", "role bass", "role melody", "role drums"]);

/** @hime5 fumx.test.native-rules.mute */
const Mute = Schema.Literals(["", "mute"]);

/** @hime5 fumx.test.native-rules.pitch */
const Pitch = Schema.Literals(["C1", "F#2", "Bb2", "C3", "C#3", "D4", "G5"]);

/** @hime5 fumx.test.native-rules.track */
const TrackSchema = Schema.Struct({
  role: Role,
  mute: Mute,
  pitches: Schema.Array(Pitch).check(Schema.isBetweenLength(NOTES, NOTES)),
});

/** @hime5 fumx.test.native-rules.tracks-schema */
const TracksSchema = Schema.Array(TrackSchema).check(
  Schema.isBetweenLength(TRACKS.fewest, TRACKS.most),
);

/** @hime5 fumx.test.native-rules.case */
const CaseSchema = Schema.Struct({ max: Schema.OptionFromNullOr(Max), tracks: TracksSchema });

type Case = typeof CaseSchema.Type;

const textOf = ({ tracks }: Case): string =>
  pipe(
    [
      `song "random"`,
      `instrument low sample "low.flac" root C2`,
      ...pipe(
        tracks,
        Arr.map(({ role, mute }, at) => `track t${String(at)} instrument low ${role} ${mute}`),
      ),
      "bar meter 4/4 tempo 110bpm {",
      ...pipe(
        tracks,
        Arr.map(({ pitches }, at) => {
          const events = pipe(
            pitches,
            Arr.map((pitch) => `${pitch} 1/4`),
            Arr.join(", "),
          );
          return `  t${String(at)}: ${events}`;
        }),
      ),
      "}",
    ],
    Arr.join("\n"),
  );

/** @hime5 fumx.test.native-rules.default-max */
const DefaultMax = Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(CEILING)));

/** @hime5 fumx.test.native-rules.options */
const Options = Schema.Struct({ max: DefaultMax });

const loudBass = ({ tracks }: Song): readonly string[] =>
  pipe(
    tracks,
    Arr.filter(({ role, mixer }) => Option.contains(role, "bass") && !mixer.muted),
    Arr.map(({ name }) => name),
  );

/** @hime5 fumx.test.native-rules.plugins */
const PLUGINS = {
  typescript: definePlugin({
    rules: {
      "bass-ceiling": defineRule({
        meta: { description: "The bass stays at or below a pitch" },
        options: Options,
        check: ({ song, options, report }) => {
          const bass = loudBass(song);
          for (const note of song.notes) {
            if (Arr.contains(bass, note.track) && note.midi > options.max) {
              report({
                line: note.sourceLine,
                column: note.sourceColumn,
                message: `${note.spelling} in ${note.track} is above the bass ceiling`,
              });
            }
          }
        },
      }),
    },
  }),
  rust: nativePlugin(new URL("../test-plugin/Cargo.toml", import.meta.url).href),
};

const answersIn =
  (found: Found) =>
  (plugin: string): readonly unknown[] =>
    pipe(
      found,
      Arr.filter(({ rule }) => rule === `${plugin}/bass-ceiling`),
      Arr.map(Struct.pick(["file", "line", "column", "message"])),
    );

type Settings = Parameters<typeof linter.resolve>[0]["settings"];

type Entry = NonNullable<Settings["rules"]>[string];

const entryOf = ({ max }: Case): Entry =>
  Option.match(max, {
    onNone: (): Entry => "error",
    onSome: (most): Entry => ["error", { max: most }],
  });

const agrees = (asked: Case): Effect.Effect<boolean, ToolError, ToolServices> =>
  Effect.gen(function* agree() {
    const text = textOf(asked);
    const entry = entryOf(asked);
    const rules = yield* linter.resolve({
      root: "/",
      file: "a.fumx",
      settings: {
        plugins: PLUGINS,
        rules: { "typescript/bass-ceiling": entry, "rust/bass-ceiling": entry },
      },
    });
    const source = yield* readSong({ path: PATH, read: () => Effect.succeed(text) });
    deepStrictEqual(source.status, "valid");
    const found = yield* findingsOf({
      root: "/",
      file: PATH,
      path: PATH,
      text,
      source,
      rules,
    });
    const answers = answersIn(found);
    return Equal.equals(answers("rust"), answers("typescript"));
  });

/** @hime5 fumx.test.native-rules.same-answers */
const sameAnswers = Effect.gen(function* sameAnswers() {
  const result = yield* Arbitrary.checkEffect(Arbitrary.schema(CaseSchema), agrees, {
    runs: RUNS,
  });
  assertUndefined(Arbitrary.formatCheckFailure(result));
});

layer(fixtureLayer)("a rule written in Rust", (it) => {
  it.effect("gives the answers of the same rule in TypeScript", () => sameAnswers, {
    timeout: TIMEOUT,
  });
});

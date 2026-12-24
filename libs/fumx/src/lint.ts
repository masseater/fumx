import { toolFailed } from "@r_masseater/vpa";
import type { mergeOutcomes, installAll, defineTool } from "@r_masseater/vpa";
import type { defineLinter } from "@r_masseater/vpa-lintframe";
import { checkNative, encodeInput, isNativeRule } from "@r_masseater/vpa-lintframe/addon";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Path,
  Schema,
  String as Str,
  pipe,
} from "effect";

import { soundingsOf } from "#/analyze-song/index.ts";
import { issueText, readSong } from "#/read-song/index.ts";
import type { SongSource, SourceIssue } from "#/read-song/index.ts";
import { SongSchema } from "#/song/index.ts";
import type { Song } from "#/song/index.ts";

import type { OwnSchema } from "./own-schema.ts";
import { suppressionsOf } from "./suppressions.ts";
import type { Diagnostic, Report, Rule } from "./types.ts";

type Finding = ReturnType<typeof mergeOutcomes>["findings"][number];

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

type ActiveRule<Given> = Omit<
  Effect.Success<ReturnType<ReturnType<typeof defineLinter>["resolve"]>>[number],
  "rule"
> &
  Readonly<{ rule: Given }>;

type NativeRule = Parameters<ReturnType<typeof checkNative>>[0]["rule"];

type Lint = Parameters<typeof defineLinter<Rule, typeof OwnSchema.fields>>[0]["lint"];

/** @hime5 fumx.lint.parse-rule */
const PARSE_RULE = "fumx/parse";

/** @hime5 fumx.lint.not-utf8-message */
const NOT_UTF8 = "The file is not valid UTF-8, so fumx cannot read it";

/** @hime5 fumx.lint.none */
const NONE = 0;

/** @hime5 fumx.lint.first */
const FIRST = 1;

/** @hime5 fumx.lint.line-break */
const LINE_BREAK = "\n";

/** @hime5 fumx.lint.active */
type Active = ActiveRule<Rule | NativeRule>;

/**
 * @hime5 fumx.lint.song-input
 * @stability experimental
 */
export interface SongInput {
  readonly root: string;
  readonly file: string;
  readonly path: string;
  readonly text: string;
  readonly source: SongSource;
  readonly rules: readonly ActiveRule<Rule | NativeRule>[];
}

const NativeSongSchema = Schema.encodeEffect(SongSchema);

const ownRule = (active: Active): active is ActiveRule<Rule> => !isNativeRule(active.rule);

const nativeRule = (active: Active): active is ActiveRule<NativeRule> => isNativeRule(active.rule);

type Outline = SongSource["outline"];

const importPlaceOf =
  (text: string, outline: Outline) =>
  (path: string): Pick<Diagnostic, "line" | "column"> => {
    const start = pipe(
      outline.imports,
      Arr.findFirst((found) => found.path === path),
      Option.match({ onNone: () => NONE, onSome: ({ span }) => span.start }),
    );
    const before = Str.split(Str.slice(NONE, start)(text), LINE_BREAK);
    return { line: before.length, column: Str.length(Arr.lastNonEmpty(before)) + FIRST };
  };

const parseDiagnosticOf = ({ file, path, text }: SongInput, outline: Outline) => {
  const placeOf = importPlaceOf(text, outline);
  return (issue: SourceIssue): Diagnostic => {
    const found = { path: file, rule: PARSE_RULE };
    if (issue.path === path) {
      return { ...found, line: issue.line, column: issue.column, message: issue.message };
    }
    return { ...found, ...placeOf(issue.path), message: issueText(issue) };
  };
};

const columnOf = (column: number | undefined): { readonly column?: number } =>
  Option.match(Option.fromUndefinedOr(column), {
    onNone: () => ({}),
    onSome: (found) => ({ column: found }),
  });

const detailOf = (detail: string | undefined): { readonly detail?: string } =>
  Option.match(Option.fromUndefinedOr(detail), {
    onNone: () => ({}),
    onSome: (found) => ({ detail: found }),
  });

const diagnosticOf =
  (path: string, id: string) =>
  (report: Report): Diagnostic => ({
    path,
    line: report.line,
    rule: id,
    message: report.message,
    ...columnOf(report.column),
    ...detailOf(report.detail),
  });

const runOwn = (input: SongInput, song: Song) => {
  const soundings = soundingsOf(song);
  return (active: ActiveRule<Rule>): Effect.Effect<readonly Diagnostic[], ToolError> =>
    Effect.try({
      try: () => {
        const reports: Report[] = [];
        active.rule.check({
          filename: input.path,
          song,
          soundings,
          options: active.options,
          report: (report) => {
            reports.push(report);
          },
        });
        return pipe(reports, Arr.map(diagnosticOf(input.file, active.id)));
      },
      catch: toolFailed(active.id),
    });
};

const findingOfNative = (found: Finding): Diagnostic => ({
  path: found.file,
  line: found.line ?? FIRST,
  rule: found.rule,
  message: found.message,
  ...columnOf(found.column),
});

const runNative = (
  input: SongInput,
  song: Song,
  natives: readonly ActiveRule<NativeRule>[],
): Effect.Effect<readonly Diagnostic[], ToolError> =>
  Arr.match(natives, {
    onEmpty: () => Effect.succeed<readonly Diagnostic[]>([]),
    onNonEmpty: (all) =>
      Effect.gen(function* native() {
        const read = yield* NativeSongSchema(song).pipe(Effect.mapError(toolFailed("fumx")));
        const encoded = yield* encodeInput({
          root: input.root,
          files: [{ path: input.file, text: input.text }],
          read,
        });
        const found = yield* Effect.forEach(
          all,
          (active) =>
            checkNative(encoded)({ id: active.id, rule: active.rule, options: active.options }),
          { concurrency: 1 },
        );
        return pipe(Arr.flatten(found), Arr.map(findingOfNative));
      }),
  });

/** @internal */
export const diagnosticsOf = (
  input: SongInput,
): Effect.Effect<readonly Diagnostic[], ToolError> => {
  const { source } = input;
  if (source.status === "invalid") {
    const diagnosticIn = parseDiagnosticOf(input, source.outline);
    return Effect.succeed(pipe(source.issues, Arr.map(diagnosticIn)));
  }
  const { song } = source;
  const own = Effect.forEach(
    pipe(
      input.rules,
      Arr.filter((active) => ownRule(active)),
    ),
    runOwn(input, song),
    {
      concurrency: 1,
    },
  );
  const native = runNative(
    input,
    song,
    pipe(
      input.rules,
      Arr.filter((active) => nativeRule(active)),
    ),
  );
  const suppressed = suppressionsOf(source.outline.comments);
  return Effect.all([own, native], { concurrency: 1 }).pipe(
    Effect.map(([ownFound, nativeFound]) =>
      pipe(
        [...Arr.flatten(ownFound), ...nativeFound],
        Arr.filter((diagnostic) => !suppressed(diagnostic)),
      ),
    ),
  );
};

/** @internal */
export const findingOf = (diagnostic: Diagnostic): Finding => ({
  rule: diagnostic.rule,
  file: diagnostic.path,
  line: diagnostic.line,
  column: diagnostic.column,
  message: Option.match(Option.fromUndefinedOr(diagnostic.detail), {
    onNone: () => diagnostic.message,
    onSome: (detail) => `${diagnostic.message} [${detail}]`,
  }),
});

const lintFile =
  (root: string, rules: readonly Active[]) =>
  (file: string): Effect.Effect<readonly Diagnostic[], ToolError, ToolServices> =>
    Effect.gen(function* lintOne() {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const full = path.join(root, file);
      const bytes = yield* fileSystem.readFile(full);
      const text = Option.liftThrowable(() =>
        new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      )();
      if (Option.isNone(text)) {
        return [{ path: file, line: FIRST, column: FIRST, rule: PARSE_RULE, message: NOT_UTF8 }];
      }
      const source = yield* readSong({
        path: full,
        read: (target) => {
          if (target === full) {
            return Effect.succeed(text.value);
          }
          return fileSystem.readFileString(target);
        },
      });
      return yield* diagnosticsOf({ root, file, path: full, text: text.value, source, rules });
    });

/** @internal */
export const lint: Lint = ({ root, groups }) =>
  Effect.forEach(
    groups,
    (group) =>
      Effect.forEach(group.files, lintFile(root, group.rules), { concurrency: "unbounded" }),
    { concurrency: 1 },
  ).pipe(Effect.map((found) => pipe(found, Arr.flatten, Arr.flatten, Arr.map(findingOf))));

import { Array as Arr, Option, Result, pipe } from "effect";
import { AstUtils, getDiagnosticRange } from "langium";
import type { LangiumCoreServices, URI, ValidationAcceptor } from "langium";

import type { Song } from "#/song/index.ts";
import type { FumxAstType, Song as SongNode } from "#generated/langium/ast.ts";

import { compileSong } from "./compile.ts";
import { missingProblemsOf } from "./imports.ts";
import { issueIn, issueText } from "./issue.ts";
import { problemAt } from "./problem.ts";
import type { Compiled, From, Problem } from "./problem.ts";
import { reachesMisread } from "./reached.ts";
import { importedUriOf } from "./scope.ts";

/** @hime5 fumx.checks.too-deep */
export const TOO_DEEP = "入れ子が深すぎて読めません";

/** @hime5 fumx.checks.compile */
export type Compile = From<SongNode, Compiled<Song>>;

const problemsIn: From<Compile, From<SongNode, readonly Problem[]>> = (compile) => (song) => {
  if (reachesMisread(song)) {
    return [];
  }
  return pipe(
    Result.try(() => compile(song).problems),
    Result.getOrElse(() => [problemAt(song)("$type")(TOO_DEEP)]),
  );
};

/** @hime5 fumx.checks.validation */
interface Validation {
  readonly song: SongNode;
  readonly accept: ValidationAcceptor;
}

const report: From<Validation, From<Problem, void>> =
  ({ song, accept }) =>
  ({ node, property, message }) => {
    const document = AstUtils.getDocument(node);
    if (document === AstUtils.getDocument(song)) {
      accept("error", message, { node, property });
      return;
    }
    const range = getDiagnosticRange({ node, property });
    const elsewhere = issueIn({ document, range, message });
    const source = pipe(
      song.imports,
      Arr.findFirst((found) => importedUriOf(found).toString() === document.uri.toString()),
      Option.getOrElse(() => song),
    );
    accept("error", issueText(elsewhere), { node: source, property: "path", data: { elsewhere } });
  };

export const registerChecksWith: From<Compile, From<LangiumCoreServices, void>> =
  (compile) => (fumx) => {
    const { LangiumDocuments } = fumx.shared.workspace;
    const missing = missingProblemsOf((uri: URI) => LangiumDocuments.hasDocument(uri));
    const problems = problemsIn(compile);
    fumx.validation.ValidationRegistry.register<FumxAstType>({
      Song: (song, accept) => {
        const tell = report({ song, accept });
        for (const problem of [...missing(song), ...problems(song)]) {
          tell(problem);
        }
      },
    });
  };

export const registerChecks: From<LangiumCoreServices, void> = registerChecksWith(compileSong);

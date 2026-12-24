import { Array as Arr, Effect, Option, pipe } from "effect";
import type { URI } from "langium";

import { isSong } from "#generated/langium/ast.ts";

import { issuesIn } from "./collect-issues.ts";
import { compileSong } from "./compile.ts";
import type { FumxServices } from "./fumx-module.ts";
import { TooDeep } from "./load.ts";
import { emptyOutline, outlineOf } from "./outline.ts";
import type { From } from "./problem.ts";
import type { SongSource } from "./song-source.ts";

/** @hime5 fumx.build.validation */
const VALIDATION = {
  stopAfterLexingErrors: true,
  stopAfterParsingErrors: true,
};

export const builtOf: From<FumxServices, From<URI, Effect.Effect<SongSource, TooDeep>>> =
  (services) => (entry) =>
    Effect.gen(function* build() {
      const { workspace } = services.shared;
      const documents = workspace.LangiumDocuments.all.toArray();
      yield* Effect.tryPromise({
        try: () => workspace.DocumentBuilder.build(documents, { validation: VALIDATION }),
        catch: () => TooDeep.make({ path: entry.fsPath }),
      });
      const files = pipe(
        documents,
        Arr.map((document) => document.uri.fsPath),
      );
      const root = pipe(
        Option.fromNullishOr(workspace.LangiumDocuments.getDocument(entry)),
        Option.map((document) => document.parseResult.value),
        Option.filter(isSong),
      );
      const outline = pipe(
        root,
        Option.map(outlineOf(files)),
        Option.getOrElse(() => ({ ...emptyOutline, files })),
      );
      const issues = issuesIn(documents);
      if (Arr.isReadonlyArrayNonEmpty(issues)) {
        return { status: "invalid", issues, outline };
      }
      return Option.match(root, {
        onNone: (): SongSource => ({ status: "invalid", issues: [], outline }),
        onSome: (song): SongSource => ({ status: "valid", song: compileSong(song).value, outline }),
      });
    });

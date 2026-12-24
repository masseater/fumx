import { Array as Arr, Effect, Option, Schema, pipe } from "effect";
import { DocumentState, UriUtils } from "langium";
import type { LangiumDocument, LangiumSharedCoreServices, URI } from "langium";

import { isSong } from "#generated/langium/ast.ts";

import type { From } from "./problem.ts";
import { importedUriOf } from "./scope.ts";

const taggedError = Schema.TaggedError;

class Unreadable extends taggedError<Unreadable, { readonly brand: unique symbol }>()(
  "Unreadable",
  {},
) {}

const importsOf: From<LangiumDocument, readonly URI[]> = (document) => {
  const root = document.parseResult.value;
  if (!isSong(root)) {
    return [];
  }
  return pipe(root.imports, Arr.map(importedUriOf));
};

type Workspace = LangiumSharedCoreServices["workspace"];

const missingOf: From<Workspace, From<readonly LangiumDocument[], readonly URI[]>> =
  ({ LangiumDocuments }) =>
  (documents) =>
    pipe(
      documents,
      Arr.flatMap(importsOf),
      Arr.dedupeWith((one, other) => UriUtils.equals(one, other)),
      Arr.filter((uri) => !LangiumDocuments.hasDocument(uri)),
    );

const loadedOf: From<Workspace, From<URI, Effect.Effect<Option.Option<URI>>>> =
  ({ LangiumDocuments }) =>
  (uri) =>
    Effect.tryPromise({
      try: () => LangiumDocuments.getOrCreateDocument(uri),
      catch: () => Unreadable.make({}),
    }).pipe(Effect.as(uri), Effect.option);

const loadMissing: From<Workspace, From<readonly LangiumDocument[], Effect.Effect<void>>> =
  (workspace) => (documents) =>
    Effect.gen(function* load() {
      const found = yield* Effect.forEach(missingOf(workspace)(documents), loadedOf(workspace), {
        concurrency: "unbounded",
      });
      const loaded = Arr.getSomes(found);
      if (Arr.isReadonlyArrayNonEmpty(loaded)) {
        yield* Effect.forkDetach(
          Effect.promise(() =>
            workspace.WorkspaceLock.write((token) =>
              workspace.DocumentBuilder.update(Arr.copy(loaded), [], token),
            ),
          ),
          { startImmediately: true },
        );
      }
    });

const reachedFrom =
  ({ LangiumDocuments }: Workspace) =>
  (document: LangiumDocument): ReadonlySet<string> => {
    const reached = new Set<string>();
    const visit: From<LangiumDocument, void> = (from) => {
      for (const uri of importsOf(from)) {
        if (!reached.has(uri.toString())) {
          reached.add(uri.toString());
          pipe(Option.fromNullishOr(LangiumDocuments.getDocument(uri)), Option.map(visit));
        }
      }
    };
    visit(document);
    return reached;
  };

export const followImports: From<LangiumSharedCoreServices, void> = ({ workspace }) => {
  const { DocumentBuilder, IndexManager } = workspace;
  DocumentBuilder.onBuildPhase(DocumentState.Parsed, (documents) =>
    Effect.runPromise(loadMissing(workspace)(documents)),
  );
  const isAffected = IndexManager.isAffected.bind(IndexManager);
  IndexManager.isAffected = (document, changed): boolean =>
    isAffected(document, changed) ||
    pipe(
      Arr.fromIterable(reachedFrom(workspace)(document)),
      Arr.some((uri) => changed.has(uri)),
    );
};

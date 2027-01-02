import { Array as Arr, Effect, Option, Schema, pipe } from "effect";
import { DocumentState } from "langium";
import type { LangiumDocument, LangiumSharedCoreServices, URI } from "langium";

import type { From } from "#/read-song/problem.ts";
import { importedUriOf } from "#/read-song/resolve-names/index.ts";
import { isSong } from "#generated/langium/ast.ts";

const taggedError = Schema.TaggedError;

class Unreadable extends taggedError<Unreadable, { readonly brand: unique symbol }>()(
  "Unreadable",
  { cause: Schema.Defect() },
) {}

const unlessUnreadable = <Read>(
  reading: Effect.Effect<Read, Unreadable>,
): Effect.Effect<Option.Option<Read>> =>
  reading.pipe(
    Effect.tapError(({ cause }) => Effect.logDebug("An imported song cannot be read", cause)),
    Effect.option,
  );

const importsOf: From<LangiumDocument, readonly URI[]> = (document) => {
  const root = document.parseResult.value;
  if (!isSong(root)) {
    return [];
  }
  return pipe(root.imports, Arr.map(importedUriOf));
};

type Workspace = LangiumSharedCoreServices["workspace"];

/** @internal */
export const isOpen: From<Workspace, From<URI, boolean>> =
  ({ TextDocuments }) =>
  (uri) =>
    pipe(
      Option.fromUndefinedOr(TextDocuments),
      Option.flatMap((documents) => Option.fromUndefinedOr(documents.get(uri))),
      Option.isSome,
    );

/** @internal */
export const textOf: From<Workspace, From<URI, Effect.Effect<Option.Option<string>>>> =
  ({ FileSystemProvider }) =>
  (uri) =>
    Effect.tryPromise({
      try: () => FileSystemProvider.readFile(uri),
      catch: (cause) => Unreadable.make({ cause }),
    }).pipe(unlessUnreadable);

const isLoaded: From<Workspace, From<URI, Effect.Effect<boolean>>> =
  ({ LangiumDocuments }) =>
  (uri) =>
    Effect.tryPromise({
      try: () => LangiumDocuments.getOrCreateDocument(uri),
      catch: (cause) => Unreadable.make({ cause }),
    }).pipe(unlessUnreadable, Effect.map(Option.isSome));

const hasNews: From<Workspace, From<URI, Effect.Effect<boolean>>> = (workspace) => (uri) =>
  pipe(
    Option.fromNullishOr(workspace.LangiumDocuments.getDocument(uri)),
    Option.match({
      onNone: () => isLoaded(workspace)(uri),
      onSome: ({ textDocument }) =>
        pipe(
          textOf(workspace)(uri),
          Effect.map((text) => !Option.contains(text, textDocument.getText())),
        ),
    }),
  );

const reachedFrom: From<Workspace, From<readonly LangiumDocument[], ReadonlyMap<string, URI>>> =
  ({ LangiumDocuments }) =>
  (documents) => {
    const reached = new Map<string, URI>();
    const visit: From<LangiumDocument, void> = (from) => {
      for (const uri of importsOf(from)) {
        if (!reached.has(uri.toString())) {
          reached.set(uri.toString(), uri);
          pipe(Option.fromNullishOr(LangiumDocuments.getDocument(uri)), Option.map(visit));
        }
      }
    };
    for (const document of documents) {
      visit(document);
    }
    return reached;
  };

const checkAgain: From<Workspace, From<readonly URI[], Effect.Effect<void>>> =
  ({ WorkspaceLock, DocumentBuilder }) =>
  (uris) =>
    Effect.promise(() =>
      WorkspaceLock.write((token) => DocumentBuilder.update(Arr.copy(uris), [], token)),
    ).pipe(Effect.forkDetach({ startImmediately: true }), Effect.asVoid);

const lookAround: From<Workspace, From<readonly LangiumDocument[], Effect.Effect<void>>> = (
  workspace,
) => {
  const onNonEmpty = checkAgain(workspace);
  return (documents) =>
    pipe(
      Arr.fromIterable(reachedFrom(workspace)(documents).values()),
      Arr.filter((uri) => !isOpen(workspace)(uri)),
      Effect.filter(hasNews(workspace), { concurrency: "unbounded" }),
      Effect.flatMap(Arr.match({ onEmpty: () => Effect.void, onNonEmpty })),
    );
};

export const followImports: From<LangiumSharedCoreServices, Effect.Effect<void>> = Effect.fn(
  function* followImports({ workspace }) {
    const context = yield* Effect.context();
    const runPromise = Effect.runPromiseWith(context);
    const { DocumentBuilder, IndexManager } = workspace;
    DocumentBuilder.onBuildPhase(DocumentState.Parsed, (documents) =>
      runPromise(lookAround(workspace)(documents)),
    );
    const isAffected = IndexManager.isAffected.bind(IndexManager);
    IndexManager.isAffected = (document, changed): boolean =>
      isAffected(document, changed) ||
      pipe(
        Arr.fromIterable(reachedFrom(workspace)([document]).keys()),
        Arr.some((uri) => changed.has(uri)),
      );
  },
);

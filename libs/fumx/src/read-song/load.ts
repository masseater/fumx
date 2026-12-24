import { Effect, Option, Schema } from "effect";
import type { URI } from "langium";

import type { Song as SongNode } from "#generated/langium/ast.ts";

import type { FumxServices } from "./fumx-module.ts";
import type { From } from "./problem.ts";
import { importedUriOf } from "./scope.ts";

const taggedError = Schema.TaggedError;

export class TooDeep extends taggedError<TooDeep, { readonly brand: unique symbol }>()("TooDeep", {
  path: Schema.String,
}) {}

/** @hime5 fumx.load.reader */
export type Reader = From<string, Effect.Effect<Option.Option<string>>>;

export const loader: From<FumxServices, From<Reader, From<URI, Effect.Effect<void, TooDeep>>>> =
  (services) => (read) => {
    const { LangiumDocuments, LangiumDocumentFactory } = services.shared.workspace;
    const load: From<URI, Effect.Effect<void, TooDeep>> = (uri) =>
      Effect.gen(function* loadDocument() {
        if (LangiumDocuments.hasDocument(uri)) {
          return;
        }
        const text = yield* read(uri.fsPath);
        if (Option.isNone(text)) {
          return;
        }
        const document = yield* Effect.try({
          try: () => LangiumDocumentFactory.fromString<SongNode>(text.value, uri),
          catch: () => TooDeep.make({ path: uri.fsPath }),
        });
        LangiumDocuments.addDocument(document);
        yield* Effect.forEach(
          document.parseResult.value.imports,
          (node) => load(importedUriOf(node)),
          { concurrency: 1, discard: true },
        );
      });
    return load;
  };

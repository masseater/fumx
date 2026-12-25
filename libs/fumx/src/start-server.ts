import { Effect } from "effect";
import { inject, URI, ValidationCategory } from "langium";
import type { LangiumSharedCoreServices } from "langium";
import { createDefaultModule, createDefaultSharedModule, startLanguageServer } from "langium/lsp";
import { NodeFileSystem } from "langium/node";
import { createConnection, ProposedFeatures } from "vscode-languageserver/node";

import { editor } from "#/read-song/index.ts";
import { FumxGeneratedModule, FumxGeneratedSharedModule } from "#generated/langium/module.ts";

import type { From } from "./from.ts";

const checkAgain: From<LangiumSharedCoreServices["workspace"], From<URI, void>> =
  ({ WorkspaceLock, DocumentBuilder }) =>
  (uri) => {
    Effect.runFork(
      Effect.promise(() =>
        WorkspaceLock.write((token) => DocumentBuilder.update([uri], [], token)),
      ),
    );
  };

/** @hime5 fumx.start-server.start-server */
export const startServer = Effect.gen(function* startServer() {
  const { EditorModule, FumxModule, openLanguage } = yield* editor;
  const connection = createConnection(ProposedFeatures.all);
  const shared = inject(
    createDefaultSharedModule({ connection, ...NodeFileSystem }),
    FumxGeneratedSharedModule,
    EditorModule,
  );
  const fumx = inject(createDefaultModule({ shared }), FumxGeneratedModule, FumxModule);
  openLanguage({ shared, fumx });
  shared.workspace.DocumentBuilder.updateBuildOptions = {
    validation: {
      categories: [...ValidationCategory.defaults],
      stopAfterLexingErrors: true,
      stopAfterParsingErrors: true,
    },
  };
  shared.workspace.TextDocuments.onDidClose(({ document }) => {
    checkAgain(shared.workspace)(URI.parse(document.uri));
  });
  startLanguageServer(shared);
});

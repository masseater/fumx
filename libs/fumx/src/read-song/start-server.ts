import { Effect } from "effect";
import { inject, URI, ValidationCategory } from "langium";
import { createDefaultModule, createDefaultSharedModule, startLanguageServer } from "langium/lsp";
import { NodeFileSystem } from "langium/node";
import { createConnection, ProposedFeatures } from "vscode-languageserver/node";

import { FumxGeneratedModule, FumxGeneratedSharedModule } from "#generated/langium/module.ts";

import { EditorModule, openLanguage } from "./editor-module.ts";
import { FumxModule } from "./fumx-module.ts";

/** @internal */
export const startServer = (): void => {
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
    const closed = URI.parse(document.uri);
    Effect.runFork(
      Effect.promise(() =>
        shared.workspace.WorkspaceLock.write((token) =>
          shared.workspace.DocumentBuilder.update([closed], [], token),
        ),
      ),
    );
  });
  startLanguageServer(shared);
};

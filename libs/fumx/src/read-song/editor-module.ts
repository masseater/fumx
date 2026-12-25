import { Array as Arr, Effect, Exit, Option, Predicate, pipe } from "effect";
import { Cancellation, DefaultDocumentBuilder, DocumentState, isOperationCancelled } from "langium";
import type {
  LangiumCoreServices,
  LangiumDocument,
  LangiumSharedCoreServices,
  Module,
  PartialLangiumSharedCoreServices,
  URI,
} from "langium";

import { registerChecks } from "./checks.ts";
import { followImports } from "./follow-imports.ts";
import type { From } from "./problem.ts";

export { FumxModule } from "./fumx-module.ts";

type Workspace = LangiumSharedCoreServices["workspace"];

const isOpen: From<Workspace, From<LangiumDocument, boolean>> =
  ({ TextDocuments }) =>
  ({ uri }) =>
    pipe(
      Option.fromUndefinedOr(TextDocuments),
      Option.flatMap((documents) => Option.fromUndefinedOr(documents.get(uri))),
      Option.isSome,
    );

const openIn: From<Workspace, From<readonly URI[], URI[]>> = (workspace) => (folders) =>
  pipe(
    folders,
    Arr.flatMap((folder) => workspace.LangiumDocuments.getDocuments(folder)),
    Arr.filter(isOpen(workspace)),
    Arr.map(({ uri }) => uri),
  );

const isGone: From<Workspace, From<URI, Effect.Effect<boolean>>> =
  ({ FileSystemProvider }) =>
  (uri) =>
    Effect.promise(() => FileSystemProvider.readFile(uri)).pipe(
      Effect.exit,
      Effect.map(Exit.isFailure),
    );

const isFileFailure = Predicate.hasProperty("syscall");

const goneIn: From<Workspace, Effect.Effect<URI[]>> = (workspace) => {
  const unread = pipe(
    workspace.LangiumDocuments.all.toArray(),
    Arr.filter(({ state }) => state === DocumentState.Changed),
    Arr.filter((document) => !isOpen(workspace)(document)),
    Arr.map(({ uri }) => uri),
  );
  return Effect.filter(unread, isGone(workspace), { concurrency: "unbounded" });
};

class EditorBuilder extends DefaultDocumentBuilder {
  private readonly workspace: Workspace;

  public constructor(services: LangiumSharedCoreServices) {
    super(services);
    this.workspace = services.workspace;
  }

  public override update(
    changed: readonly URI[],
    deleted: readonly URI[],
    cancelToken?: Cancellation.CancellationToken,
  ): Promise<void> {
    const present = [...changed, ...openIn(this.workspace)(deleted)];
    return pipe(
      Effect.promise(() => super.update(present, Arr.copy(deleted), cancelToken)),
      Effect.catchDefect((defect) => this.updateAfter(defect, cancelToken)),
      Effect.runPromise,
    );
  }

  private updateAfter(
    defect: unknown,
    cancelToken?: Cancellation.CancellationToken,
  ): Effect.Effect<void> {
    if (isOperationCancelled(defect)) {
      return Effect.die(defect);
    }
    return pipe(
      goneIn(this.workspace),
      Effect.flatMap((gone) => {
        if (Arr.isArrayEmpty(gone) && !isFileFailure(defect)) {
          return Effect.die(defect);
        }
        return Effect.promise(() => this.update([], gone, cancelToken));
      }),
    );
  }

  protected override notifyDocumentPhase(
    document: LangiumDocument,
    state: DocumentState,
  ): Promise<void> {
    return super.notifyDocumentPhase(document, state, Cancellation.CancellationToken.None);
  }
}

/** @hime5 fumx.editor-module.shared-module */
export const EditorModule: Module<LangiumSharedCoreServices, PartialLangiumSharedCoreServices> = {
  workspace: { DocumentBuilder: (services) => new EditorBuilder(services) },
};

/** @hime5 fumx.editor-module.services */
interface EditorServices {
  readonly shared: LangiumSharedCoreServices;
  readonly fumx: LangiumCoreServices;
}

export const openLanguage: From<EditorServices, void> = ({ shared, fumx }) => {
  shared.ServiceRegistry.register(fumx);
  registerChecks(fumx);
  followImports(shared);
};

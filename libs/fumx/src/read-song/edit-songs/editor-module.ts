import { Array as Arr, Effect, Option, Predicate, pipe } from "effect";
import { Cancellation, DefaultDocumentBuilder, DocumentState, isOperationCancelled } from "langium";
import type {
  LangiumCoreServices,
  LangiumDocument,
  LangiumSharedCoreServices,
  Module,
  PartialLangiumSharedCoreServices,
  URI,
} from "langium";

import { registerChecks } from "#/read-song/checks.ts";
import type { From } from "#/read-song/problem.ts";

import { followImports, isOpen, textOf } from "./follow-imports.ts";

export { FumxModule } from "#/read-song/parse-song/index.ts";

type Workspace = LangiumSharedCoreServices["workspace"];

const openIn: From<Workspace, From<readonly URI[], URI[]>> = (workspace) => (folders) =>
  pipe(
    folders,
    Arr.flatMap((folder) => workspace.LangiumDocuments.getDocuments(folder)),
    Arr.map(({ uri }) => uri),
    Arr.filter(isOpen(workspace)),
  );

const isFileFailure = Predicate.hasProperty("syscall");

const goneIn: From<Workspace, Effect.Effect<URI[]>> = (workspace) => {
  const unread = pipe(
    workspace.LangiumDocuments.all.toArray(),
    Arr.filter(({ state }) => state === DocumentState.Changed),
    Arr.map(({ uri }) => uri),
    Arr.filter((uri) => !isOpen(workspace)(uri)),
  );
  const isGone: From<URI, Effect.Effect<boolean>> = (uri) =>
    pipe(textOf(workspace)(uri), Effect.map(Option.isNone));
  return Effect.filter(unread, isGone, { concurrency: "unbounded" });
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

export const openLanguage: From<EditorServices, Effect.Effect<void>> = Effect.fn(
  function* openLanguage({ shared, fumx }) {
    shared.ServiceRegistry.register(fumx);
    registerChecks(fumx);
    yield* followImports(shared);
  },
);

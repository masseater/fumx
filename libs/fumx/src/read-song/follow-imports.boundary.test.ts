import { layer as fixtureLayer } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Path,
  Predicate,
  Record as Rec,
  pipe,
} from "effect";
import type { PlatformError } from "effect";
import { createDefaultCoreModule, createDefaultSharedCoreModule, inject, URI } from "langium";
import type { LangiumSharedCoreServices } from "langium";
import { NodeFileSystem } from "langium/node";

import { FumxGeneratedModule, FumxGeneratedSharedModule } from "#generated/langium/module.ts";

import { registerChecks } from "./checks.ts";
import { followImports } from "./follow-imports.ts";
import { FumxModule } from "./fumx-module.ts";
import type { From } from "./problem.ts";

type Workspace = LangiumSharedCoreServices["workspace"];

/** @hime5 fumx.test.follow-imports.song */
const SONG = `import { low } from "../shared/notes.fumx"
song "t"
instrument bass sample "bass.flac" root C2
track low instrument bass
bar meter 4/4 tempo 120bpm {
  low: (low) 1/1
}
`;

/** @hime5 fumx.test.follow-imports.files */
const FILES: Readonly<Record<string, string>> = {
  "songs/main.fumx": SONG,
  "shared/notes.fumx": 'import { root } from "./root.fumx"\nlet low = root\n',
  "shared/root.fumx": "let root = C2\n",
};

const openWorkspace = (): Workspace => {
  const shared = inject(createDefaultSharedCoreModule(NodeFileSystem), FumxGeneratedSharedModule);
  const fumx = inject(createDefaultCoreModule({ shared }), FumxGeneratedModule, FumxModule);
  shared.ServiceRegistry.register(fumx);
  registerChecks(fumx);
  followImports(shared);
  shared.workspace.DocumentBuilder.updateBuildOptions = { validation: true };
  return shared.workspace;
};

const changedIn: From<Workspace, From<URI, Effect.Effect<void>>> =
  ({ WorkspaceLock, DocumentBuilder }) =>
  (uri) =>
    pipe(
      Effect.promise(() =>
        WorkspaceLock.write((token) => DocumentBuilder.update([uri], [], token)),
      ),
      Effect.andThen(Effect.promise(() => WorkspaceLock.read(() => uri))),
      Effect.asVoid,
    );

const messagesIn: From<Workspace, From<URI, readonly string[]>> =
  ({ LangiumDocuments }) =>
  (uri) =>
    pipe(
      Option.fromNullishOr(LangiumDocuments.getDocument(uri)),
      Option.flatMap((document) => Option.fromNullishOr(document.diagnostics)),
      Option.getOrElse(() => []),
      Arr.map(({ message }) => message),
      Arr.filter(Predicate.isString),
    );

/** @hime5 fumx.test.follow-imports.workspace */
interface Opened {
  readonly after: (
    file: string,
    text: string,
  ) => Effect.Effect<readonly string[], PlatformError.PlatformError>;
}

/** @hime5 fumx.test.follow-imports.opened */
const opened = Effect.gen(function* opened() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* fs.makeTempDirectoryScoped({ prefix: "fumx-" });
  const write = Effect.fnUntraced(function* write(file: string, text: string) {
    const target = path.join(directory, file);
    yield* fs.makeDirectory(path.dirname(target), { recursive: true });
    yield* fs.writeFileString(target, text);
    return URI.file(target);
  });
  yield* Effect.forEach(Rec.toEntries(FILES), ([file, text]) => write(file, text), {
    concurrency: 1,
  });
  const workspace = openWorkspace();
  const main = URI.file(path.join(directory, "songs/main.fumx"));
  const after: Opened["after"] = (file, text) =>
    write(file, text).pipe(
      Effect.flatMap(changedIn(workspace)),
      Effect.map(() => messagesIn(workspace)(main)),
    );
  return after;
});

layer(fixtureLayer)("followImports", (it) => {
  it.effect("reads what an opened song imports and notices when it changes", () =>
    Effect.gen(function* changes() {
      const after = yield* opened;
      const read = yield* after("songs/main.fumx", SONG);
      const broken = yield* after("shared/root.fumx", "let root = 3\n");
      const fixed = yield* after("shared/root.fumx", "let root = C2\n");

      expect(read).toStrictEqual([]);
      expect(broken).toStrictEqual(["音高か音高のリストが要るところに number があります"]);
      expect(fixed).toStrictEqual([]);
    }),
  );
});

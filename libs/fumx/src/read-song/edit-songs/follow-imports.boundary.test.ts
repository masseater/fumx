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
import {
  createDefaultCoreModule,
  createDefaultSharedCoreModule,
  DocumentState,
  inject,
  URI,
  UriUtils,
} from "langium";
import type { LangiumSharedCoreServices } from "langium";
import { NodeFileSystem } from "langium/node";

import type { From } from "#/read-song/problem.ts";
import { FumxGeneratedModule, FumxGeneratedSharedModule } from "#generated/langium/module.ts";

import { EditorModule, FumxModule, openLanguage } from "./editor-module.ts";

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

/** @hime5 fumx.test.follow-imports.spaced-song */
const SPACED = `${SONG}\n`;

/** @hime5 fumx.test.follow-imports.short-song */
const SHORT = 'song "s"\n';

/** @hime5 fumx.test.follow-imports.notes */
const NOTES = 'import { root } from "./root.fumx"\nlet low = root\n';

/** @hime5 fumx.test.follow-imports.root */
const ROOT = "let root = C2\n";

/** @hime5 fumx.test.follow-imports.broken-root */
const BROKEN_ROOT = "let root = 3\n";

/** @hime5 fumx.test.follow-imports.files */
const FILES: Readonly<Record<string, string>> = {
  "songs/main.fumx": SONG,
  "shared/notes.fumx": NOTES,
  "shared/root.fumx": ROOT,
};

const openWorkspace = Effect.fn(function* openWorkspace() {
  const shared = inject(
    createDefaultSharedCoreModule(NodeFileSystem),
    FumxGeneratedSharedModule,
    EditorModule,
  );
  const fumx = inject(createDefaultCoreModule({ shared }), FumxGeneratedModule, FumxModule);
  yield* openLanguage({ shared, fumx });
  shared.workspace.DocumentBuilder.updateBuildOptions = { validation: true };
  return shared.workspace;
});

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

const changeLater: From<Workspace, From<URI, void>> = (workspace) => (uri) => {
  Effect.runFork(changedIn(workspace)(uri));
};

const missOnce: From<Workspace, void> = ({ FileSystemProvider }) => {
  const readFile = FileSystemProvider.readFile.bind(FileSystemProvider);
  FileSystemProvider.readFile = (uri): Promise<string> => {
    FileSystemProvider.readFile = readFile;
    return readFile(UriUtils.joinPath(uri, "gone"));
  };
};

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

type Change<Made> = Effect.Effect<Made, PlatformError.PlatformError>;

/** @hime5 fumx.test.follow-imports.workspace */
interface Opened {
  readonly workspace: Workspace;
  readonly write: (file: string, text: string) => Change<URI>;
  readonly remove: From<string, Change<URI>>;
  readonly seenAfter: From<Change<URI>, Change<readonly string[]>>;
}

/** @hime5 fumx.test.follow-imports.opened */
const opened = Effect.gen(function* opened() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* fs.makeTempDirectoryScoped({ prefix: "fumx-" });
  const write: Opened["write"] = Effect.fnUntraced(function* write(file, text) {
    const target = path.join(directory, file);
    yield* fs.makeDirectory(path.dirname(target), { recursive: true });
    yield* fs.writeFileString(target, text);
    return URI.file(target);
  });
  const remove: Opened["remove"] = (file) => {
    const target = path.join(directory, file);
    return fs.remove(target).pipe(Effect.map(() => URI.file(target)));
  };
  yield* Effect.forEach(Rec.toEntries(FILES), ([file, text]) => write(file, text), {
    concurrency: 1,
  });
  const workspace = yield* openWorkspace();
  const main = URI.file(path.join(directory, "songs/main.fumx"));
  const seenAfter: Opened["seenAfter"] = (change) =>
    change.pipe(
      Effect.flatMap(changedIn(workspace)),
      Effect.map(() => messagesIn(workspace)(main)),
    );
  return { workspace, write, remove, seenAfter };
});

/** @hime5 fumx.test.follow-imports.reads-imports */
const readsImports = Effect.gen(function* readsImports() {
  const { write, seenAfter } = yield* opened;
  const read = yield* seenAfter(write("songs/main.fumx", SONG));
  const broken = yield* seenAfter(write("shared/root.fumx", BROKEN_ROOT));
  const fixed = yield* seenAfter(write("shared/root.fumx", ROOT));

  expect(read).toStrictEqual([]);
  expect(broken).toStrictEqual(["音高か音高のリストが要るところに number があります"]);
  expect(fixed).toStrictEqual([]);
});

/** @hime5 fumx.test.follow-imports.sees-untold-change */
const seesUntoldChange = Effect.gen(function* seesUntoldChange() {
  const { write, seenAfter } = yield* opened;
  yield* seenAfter(write("songs/main.fumx", SONG));
  yield* write("shared/root.fumx", BROKEN_ROOT);
  const broken = yield* seenAfter(write("songs/main.fumx", SPACED));
  yield* write("shared/root.fumx", ROOT);
  const fixed = yield* seenAfter(write("songs/main.fumx", SONG));

  expect(broken).toStrictEqual(["音高か音高のリストが要るところに number があります"]);
  expect(fixed).toStrictEqual([]);
});

/** @hime5 fumx.test.follow-imports.sees-untold-loss */
const seesUntoldLoss = Effect.gen(function* seesUntoldLoss() {
  const { write, remove, seenAfter } = yield* opened;
  yield* seenAfter(write("songs/main.fumx", SONG));
  yield* remove("shared/notes.fumx");
  const gone = yield* seenAfter(write("songs/main.fumx", SPACED));
  yield* write("shared/notes.fumx", NOTES);
  const back = yield* seenAfter(write("songs/main.fumx", SONG));

  expect(gone).toContain("../shared/notes.fumx というファイルがありません");
  expect(back).toStrictEqual([]);
});

/** @hime5 fumx.test.follow-imports.takes-gone-file-for-missing */
const takesGoneFileForMissing = Effect.gen(function* takesGoneFileForMissing() {
  const { write, remove, seenAfter } = yield* opened;
  const read = yield* seenAfter(write("songs/main.fumx", SONG));
  const gone = yield* seenAfter(remove("shared/notes.fumx"));
  const back = yield* seenAfter(write("shared/notes.fumx", NOTES));

  expect(read).toStrictEqual([]);
  expect(gone).toContain("../shared/notes.fumx というファイルがありません");
  expect(back).toStrictEqual([]);
});

/** @hime5 fumx.test.follow-imports.reads-file-that-is-back */
const readsFileThatIsBack = Effect.gen(function* readsFileThatIsBack() {
  const { workspace, write, seenAfter } = yield* opened;
  yield* seenAfter(write("songs/main.fumx", SONG));
  missOnce(workspace);
  const back = yield* seenAfter(write("shared/notes.fumx", NOTES));

  expect(back).toStrictEqual([]);
});

/** @hime5 fumx.test.follow-imports.tells-about-both-songs */
const tellsAboutBothSongs = Effect.gen(function* tellsAboutBothSongs() {
  const { workspace, write } = yield* opened;
  const first = yield* write("songs/first.fumx", SHORT);
  const second = yield* write("songs/second.fumx", SHORT);
  const told: string[] = [];
  workspace.DocumentBuilder.onDocumentPhase(DocumentState.Validated, ({ uri }) => {
    if (UriUtils.equals(uri, first)) {
      changeLater(workspace)(second);
    }
  });
  workspace.DocumentBuilder.onDocumentPhase(DocumentState.Validated, ({ uri }) => {
    told.push(UriUtils.basename(uri));
  });
  yield* changedIn(workspace)(first);

  expect(told).toStrictEqual(["first.fumx", "second.fumx"]);
});

layer(fixtureLayer)("followImports", (it) => {
  it.effect("reads what an opened song imports and notices when it changes", () => readsImports);

  it.effect("sees at the next edit a file that changed without a word", () => seesUntoldChange);

  it.effect(
    "sees at the next edit a file that is gone or back without a word",
    () => seesUntoldLoss,
  );

  it.effect(
    "takes a file that is gone before it is read for a missing one",
    () => takesGoneFileForMissing,
  );

  it.effect(
    "reads a file again that is back after it was gone for a moment",
    () => readsFileThatIsBack,
  );

  it.effect(
    "tells about a song although another one changes while it is checked",
    () => tellsAboutBothSongs,
  );
});

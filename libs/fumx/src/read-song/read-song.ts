import { Array as Arr, Effect, pipe } from "effect";
import { URI } from "langium";

import { builtOf } from "./build.ts";
import { TOO_DEEP } from "./checks.ts";
import { createFumxServices } from "./fumx-module.ts";
import type { SourceIssue } from "./issue.ts";
import { loader } from "./load.ts";
import type { Reader, TooDeep } from "./load.ts";
import type { From } from "./problem.ts";
import { invalidAtTop } from "./song-source.ts";
import type { SongSource } from "./song-source.ts";

export interface SongFiles<Failure> {
  readonly path: string;
  readonly read: (path: string) => Effect.Effect<string, Failure>;
}

/** @hime5 fumx.read-song.rooted-path */
const ROOTED = /^(?:[\\/]|[A-Za-z]:)/u;

const namedAs =
  (path: string, entry: URI): From<SourceIssue, SourceIssue> =>
  (issue) => {
    if (issue.path === entry.fsPath) {
      return { ...issue, path };
    }
    return issue;
  };

const withPath =
  (path: string, entry: URI): From<SongSource, SongSource> =>
  (source) => {
    if (source.status === "valid") {
      return source;
    }
    return { ...source, issues: pipe(source.issues, Arr.map(namedAs(path, entry))) };
  };

const readerOf =
  <Failure>({ path, read }: SongFiles<Failure>, entry: URI): Reader =>
  (target) => {
    if (target === entry.fsPath) {
      return Effect.option(read(path));
    }
    return Effect.option(read(target));
  };

const readFrom = Effect.fnUntraced(function* readFiles<Failure>(
  files: SongFiles<Failure>,
): Effect.fn.Return<SongSource, TooDeep> {
  if (!ROOTED.test(files.path)) {
    return invalidAtTop({ path: files.path, message: "/ から始まる絶対パスを渡します" });
  }
  const services = createFumxServices();
  const entry = URI.file(files.path);
  yield* loader(services)(readerOf(files, entry))(entry);
  if (!services.shared.workspace.LangiumDocuments.hasDocument(entry)) {
    return invalidAtTop({ path: files.path, message: "ファイルを読めません" });
  }
  return yield* builtOf(services)(entry).pipe(Effect.map(withPath(files.path, entry)));
});

export const readSong = <Failure>(files: SongFiles<Failure>): Effect.Effect<SongSource> =>
  readFrom(files).pipe(
    Effect.catchTag("TooDeep", ({ path }) =>
      Effect.succeed(invalidAtTop({ path, message: TOO_DEEP })),
    ),
  );

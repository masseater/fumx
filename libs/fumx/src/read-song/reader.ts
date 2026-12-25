import { Effect } from "effect";

import type { SongFiles } from "./read-song.ts";
import type { SongSource } from "./song-source.ts";

/** @hime5 fumx.reader.editor */
export const editorOnDemand = Effect.promise(() => import("./editor-module.ts"));

export const readSongOnDemand = <Failure>(files: SongFiles<Failure>): Effect.Effect<SongSource> =>
  Effect.promise(() => import("./read-song.ts")).pipe(
    Effect.flatMap((reader) => reader.readSong(files)),
  );

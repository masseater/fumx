import { Effect } from "effect";

import type { SongFiles } from "./read-song.ts";
import type { SongSource } from "./song-source.ts";

/** @hime5 fumx.reader.start-server */
export const startServerOnDemand = Effect.promise(() => import("./start-server.ts")).pipe(
  Effect.flatMap(({ startServer }) => Effect.sync(startServer)),
);

export const readSongOnDemand = <Failure>(files: SongFiles<Failure>): Effect.Effect<SongSource> =>
  Effect.promise(() => import("./read-song.ts")).pipe(
    Effect.flatMap((reader) => reader.readSong(files)),
  );

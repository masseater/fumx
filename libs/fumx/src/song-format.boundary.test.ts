import { NodeFileSystem } from "@effect/platform-node-shared";
import { expect, expectTypeOf, layer } from "@effect/vitest";
import { Effect, FileSystem } from "effect";

import { readSong } from "#/read-song/index.ts";
import { song } from "#fixtures/two-five-one.fumx";

import { songFormat } from "./song-format.ts";

/** @hime5 fumx.song-format-boundary-test.directory */
const DIRECTORY = new URL("../tests/fixtures/", import.meta.url).pathname;

/** @hime5 fumx.song-format-boundary-test.song */
const SONG = `${DIRECTORY}two-five-one.fumx`;

/** @hime5 fumx.song-format-boundary-test.declaration */
const DECLARATION = `${DIRECTORY}two-five-one.d.fumx.ts`;

const songOnDisk = Effect.fn(function* songOnDisk() {
  const fileSystem = yield* FileSystem.FileSystem;
  const source = yield* readSong({
    path: SONG,
    read: (path) => fileSystem.readFileString(path),
  });
  if (source.status === "invalid") {
    return yield* Effect.die(source.issues);
  }
  return source.song;
});

layer(NodeFileSystem.layer)("a song that TypeScript imports", (it) => {
  it.effect("is the song of the file, with its names as literal types", () =>
    Effect.gen(function* imported() {
      const [drums] = song.tracks;
      const [room] = song.buses;

      expectTypeOf(song.title).toEqualTypeOf<"two five one">();
      expectTypeOf(drums.name).toEqualTypeOf<"drums">();
      expectTypeOf(room.name).toEqualTypeOf<"room">();

      const onDisk = yield* songOnDisk();

      expect(song).toStrictEqual(onDisk);
    }),
  );

  it.effect("has the declaration that the content mapper writes", () =>
    Effect.gen(function* declared() {
      const fileSystem = yield* FileSystem.FileSystem;
      const content = yield* fileSystem.readFileString(SONG);
      const written = yield* fileSystem.readFileString(DECLARATION);
      const { text } = yield* Effect.promise(() =>
        songFormat.transform({ fileName: SONG, content, positionEncoding: "utf-16" }),
      );

      expect(written).toBe(text);
    }),
  );
});

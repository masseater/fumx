import { NodeFileSystem } from "@effect/platform-node-shared";
import { expect, expectTypeOf, it, layer } from "@effect/vitest";
import { withoutSuffix } from "@r_masseater/quinvaro";
import { Array as Arr, Effect, FileSystem, Option, String as Str, pipe } from "effect";

import { FumxLanguageMetaData } from "#generated/langium/module.ts";

import { song } from "./build-song-module/fixtures/two-five-one.fumx";
import { songFormat } from "./song-format.ts";

const [EXTENSION] = FumxLanguageMetaData.fileExtensions;

/** @hime5 fumx.test.song-format.fixtures */
const FIXTURES = new URL("./build-song-module/fixtures/", import.meta.url).pathname;

const pairOf = Effect.fn(function* pairOf(path: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const content = yield* fileSystem.readFileString(path);
  const written = yield* fileSystem.readFileString(
    `${withoutSuffix(EXTENSION)(path)}.d${EXTENSION}.ts`,
  );
  const mapped = yield* Effect.promise(() =>
    songFormat.transform({ fileName: path, content, positionEncoding: "utf-16" }),
  );
  return { written, mapped: mapped.text };
});

it("読み込んだ曲の名前がリテラル型になる", () => {
  const [drums, keys] = song.tracks;
  const [room] = song.buses;

  expectTypeOf(song.title).toEqualTypeOf<"two five one">();
  expectTypeOf(drums.name).toEqualTypeOf<"drums">();
  expectTypeOf(room.name).toEqualTypeOf<"room">();

  expect(
    pipe(
      song.tracks,
      Arr.map((track) => track.name),
    ),
  ).toStrictEqual(["drums", "keys", "bass", "loop"]);
  expect(Option.isSome(keys.role)).toBe(true);
});

layer(NodeFileSystem.layer)("書き出した型宣言", (test) => {
  test.effect("content mapper の出力と同じ", () =>
    Effect.gen(function* compare() {
      const fileSystem = yield* FileSystem.FileSystem;
      const names = yield* fileSystem.readDirectory(FIXTURES);
      const pairs = yield* pipe(names, Arr.filter(Str.endsWith(EXTENSION)), (items) =>
        Effect.forEach(items, (name) => pairOf(`${FIXTURES}${name}`), { concurrency: 1 }),
      );

      expect(Arr.isReadonlyArrayNonEmpty(pairs)).toBe(true);

      for (const { written, mapped } of pairs) {
        expect(written).toStrictEqual(mapped);
      }
    }),
  );
});

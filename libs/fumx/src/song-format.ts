import { defineFormat } from "@r_masseater/content-modules";
import { Effect, FileSystem } from "effect";

import { readSongModule } from "#/build-song-module/index.ts";
import type { FumxLanguageMetaData } from "#generated/langium/module.ts";

type Extension = (typeof FumxLanguageMetaData)["fileExtensions"][0];

/** @hime5 fumx.song-format.extension */
const EXTENSION: Extension = ".fumx";

/**
 * @hime5 fumx.song-format.song-format
 * @internal
 */
export const songFormat = defineFormat({
  name: "fumx",
  extension: EXTENSION,
  unreadable: "export declare const song: never;\n",
  read: Effect.fn(function* read({ path, content }) {
    const fileSystem = yield* FileSystem.FileSystem;
    return yield* readSongModule({
      path,
      content,
      read: (target) => fileSystem.readFileString(target),
    });
  }),
});

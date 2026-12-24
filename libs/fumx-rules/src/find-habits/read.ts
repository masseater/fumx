import { readSong, soundingsOf } from "@r_masseater/fumx/song";
import { Array as Arr, Effect, Schema, pipe } from "effect";

import { progressionOf } from "#/degrees.ts";
import { mixFactsOf } from "#/mix-facts.ts";

import type { StyleSong } from "./habits.ts";

const taggedError = Schema.TaggedError;

export class UnreadableSong extends taggedError<
  UnreadableSong,
  { readonly brand: unique symbol }
>()("UnreadableSong", { message: Schema.String }, { identifier: "UnreadableSong" }) {}

/** @hime5 fumx-rules.read.song-text */
export interface SongText {
  readonly name: string;
  readonly text: string;
}

export const styleSongFromText = Effect.fn(function* styleSongFromText({ name, text }: SongText) {
  const path = `/${name}.fumx`;
  const source = yield* readSong({
    path,
    read: (target) =>
      Effect.succeed(text).pipe(
        Effect.filterOrFail(
          () => target === path,
          () => target,
        ),
      ),
  });
  if (source.status === "invalid") {
    const issues = pipe(
      source.issues,
      Arr.map(({ line, column, message }) => `${String(line)}:${String(column)} ${message}`),
      Arr.join(", "),
    );
    return yield* UnreadableSong.make({
      message: `${name} is not a song fumx can read: ${issues}`,
    });
  }
  const soundings = soundingsOf(source.song);
  const song: StyleSong = {
    name,
    steps: progressionOf(soundings)(source.song),
    mix: mixFactsOf(soundings)(source.song),
  };
  return song;
});

import { Effect, Option, Schema, Predicate } from "effect";
import { parseMidi } from "midi-file";

import { summedOf, writeFumx } from "#/timeline/index.ts";
import type { Unwritten, Written } from "#/timeline/index.ts";

import { isWhole, unreadTracksOf } from "./check-events.ts";
import { timelineOf } from "./timeline.ts";

const taggedError = Schema.TaggedError;

export class UnreadableMidi extends taggedError<
  UnreadableMidi,
  { readonly brand: unique symbol }
>()("UnreadableMidi", { message: Schema.String }, { identifier: "UnreadableMidi" }) {}

/** @hime5 fumx.convert.midi-file */
export interface MidiFile {
  readonly bytes: Uint8Array;
  readonly title: string;
}

/** @hime5 fumx.convert.fumx-type */
export interface Fumx extends Written {
  readonly offGrid: number;
  readonly unwritten: Unwritten;
}

/** @hime5 fumx.convert.no-ticks */
const NO_TICKS = 0;

const parsedFrom = Effect.fnUntraced(function* parse(bytes: MidiFile["bytes"]) {
  const midi = yield* Effect.try({
    try: () => parseMidi(bytes),
    catch: (cause) => UnreadableMidi.make({ message: String(cause) }),
  });
  if (Predicate.isUndefined(midi.header.ticksPerBeat)) {
    return yield* UnreadableMidi.make({ message: "SMPTE time division is not supported" });
  }
  const parsed = { bytes, midi };
  if (midi.header.ticksPerBeat === NO_TICKS || !isWhole(parsed)) {
    return yield* UnreadableMidi.make({ message: "The MIDI file is damaged or cut off" });
  }
  return parsed;
});

export const midiToFumx = Effect.fn(function* convert(input: MidiFile) {
  const parsed = yield* parsedFrom(input.bytes);
  const timeline = yield* Effect.sync(() => timelineOf(parsed.midi)).pipe(
    Effect.withSpan("timelineOf"),
  );
  const written = yield* Effect.sync(() =>
    writeFumx({ timeline, title: Option.getOrElse(timeline.title, () => input.title) }),
  ).pipe(Effect.withSpan("writeFumx"));
  yield* Effect.annotateCurrentSpan({
    parts: written.plan.parts.length,
    bars: written.bars.length,
  });
  const fumx: Fumx = {
    ...written,
    offGrid: timeline.offGrid,
    unwritten: summedOf([timeline.unwritten, { track: unreadTracksOf(parsed) }]),
  };
  return fumx;
});

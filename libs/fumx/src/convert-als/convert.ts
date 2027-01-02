import { Effect } from "effect";

import { summedOf, writeFumx } from "#/timeline/index.ts";
import type { Unwritten, Written } from "#/timeline/index.ts";

import { readAlsDocument } from "./live-set.ts";
import { timelineOf } from "./timeline.ts";
import { unreadElementsOf } from "./unread-elements.ts";

/** @hime5 fumx.convert.live-set-file */
export interface LiveSetFile {
  readonly bytes: Uint8Array;
  readonly title: string;
}

/** @hime5 fumx.convert.fumx */
export interface Fumx extends Written {
  readonly offGrid: number;
  readonly unwritten: Unwritten;
}

export const alsToFumx = Effect.fn(function* convert(input: LiveSetFile) {
  const { document, raw } = yield* readAlsDocument(input.bytes);
  const timeline = yield* Effect.sync(() => timelineOf(document.Ableton.LiveSet)).pipe(
    Effect.withSpan("timelineOf"),
  );
  const written = yield* Effect.sync(() => writeFumx({ timeline, title: input.title })).pipe(
    Effect.withSpan("writeFumx"),
  );
  yield* Effect.annotateCurrentSpan({
    creator: document.Ableton.Creator ?? "",
    parts: written.plan.parts.length,
    bars: written.bars.length,
  });
  const fumx: Fumx = {
    ...written,
    offGrid: timeline.offGrid,
    unwritten: summedOf([timeline.unwritten, unreadElementsOf(raw)]),
  };
  return fumx;
});

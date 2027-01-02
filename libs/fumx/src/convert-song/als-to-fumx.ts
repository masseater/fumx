import { Effect } from "effect";

import { alsToFumx } from "#/convert-als/index.ts";

import { roundTrip } from "./round-trip.ts";

type LiveSetFile = Parameters<typeof alsToFumx>[0];

/** @hime5 fumx.als-to-fumx.live-set-source */
export interface LiveSetSource extends LiveSetFile {
  readonly path: string;
}

export const convertLiveSetFile = Effect.fn(function* convert(source: LiveSetSource) {
  const fumx = yield* alsToFumx(source);
  return yield* roundTrip(source.path, fumx);
});

import { Array as Arr, Number as Num, Record as Rec, pipe } from "effect";

import type { From } from "#/from.ts";

import type { Unwritten } from "./events.ts";

/** @hime5 fumx.unwritten.all-written */
const ALL_WRITTEN = 0;

export const summedOf: From<readonly Unwritten[], Unwritten> = (counts) =>
  pipe(
    Arr.reduce(counts, Rec.empty<string, number>(), (total, more) =>
      Rec.union(total, more, Num.sum),
    ),
    Rec.filter((count) => count > ALL_WRITTEN),
  );

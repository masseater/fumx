import { Array as Arr, Match, Option, Record as Rec, pipe } from "effect";

import type { From } from "#/from.ts";
import type { Text } from "#/timeline/index.ts";

import type { Placed } from "./placed.ts";
import { textOf } from "./text.ts";

/** @hime5 fumx.midi-texts.text-kind */
type TextKind = "name" | "lyric" | "marker";

/** @hime5 fumx.midi-texts.texts */
export type Texts = Readonly<Record<string, readonly Text[]>>;

const kindOf: From<Placed["event"], Option.Option<readonly [TextKind, string]>> = (event) =>
  Match.value(event).pipe(
    Match.withReturnType<Option.Option<readonly [TextKind, string]>>(),
    Match.when({ type: "trackName" }, ({ text }) => Option.some(["name", text])),
    Match.when({ type: "lyrics" }, ({ text }) => Option.some(["lyric", text])),
    Match.when({ type: "marker" }, ({ text }) => Option.some(["marker", text])),
    Match.when({ type: "cuePoint" }, ({ text }) => Option.some(["marker", text])),
    Match.orElse(() => Option.none()),
  );

export const textsOf: From<readonly Placed[], Texts> = (placed) =>
  pipe(
    placed,
    Arr.map(({ tick, event }) =>
      pipe(
        kindOf(event),
        Option.map(([kind, text]) => ({ kind, text: { tick, text: textOf(text) } })),
      ),
    ),
    Arr.getSomes,
    Arr.groupBy(({ kind }): string => kind),
    Rec.map((entries) =>
      pipe(
        entries,
        Arr.map(({ text }) => text),
      ),
    ),
  );

export const textsIn =
  (kind: TextKind): From<{ readonly texts: Texts }, readonly Text[]> =>
  (read) =>
    Option.getOrElse(Rec.get(read.texts, kind), () => []);

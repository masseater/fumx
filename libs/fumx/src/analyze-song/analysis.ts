import { Array as Arr, Option, Schema, pipe } from "effect";

import type { Song } from "#/song/index.ts";

import { ChordSpanSchema, chordsOf } from "./chords.ts";
import { BarRangeSchema, KeySpanSchema, keyIn } from "./keys.ts";
import type { BarRange } from "./keys.ts";
import { repeatsOf } from "./repeats.ts";

/** @hime5 fumx.analysis.opening-bar */
const OPENING_BAR = 1;

/** @hime5 fumx.analysis.next-phrase */
const NEXT_PHRASE = 1;

/** @hime5 fumx.analysis.no-bars */
const NO_BARS = 0;

/** @hime5 fumx.analysis.phrase-bars */
const PHRASE_BARS = 4;

/** @hime5 fumx.analysis.analysis-schema */
export const AnalysisSchema = Schema.Struct({
  bars: Schema.Int,
  key: Schema.OptionFromNullOr(KeySpanSchema),
  keys: Schema.Array(KeySpanSchema),
  chords: Schema.Array(ChordSpanSchema),
  repeats: Schema.Array(BarRangeSchema),
});

export type Analysis = typeof AnalysisSchema.Type;

const phrasesOf = (bars: number): readonly BarRange[] =>
  Arr.makeBy(Math.ceil(bars / PHRASE_BARS), (phrase) => ({
    fromBar: phrase * PHRASE_BARS + OPENING_BAR,
    toBar: Math.min(bars, (phrase + NEXT_PHRASE) * PHRASE_BARS),
  }));

export const analyze = (song: Song): Analysis => {
  const bars = song.bars.length;
  if (bars === NO_BARS) {
    return { bars, key: Option.none(), keys: [], chords: [], repeats: [] };
  }
  return {
    bars,
    key: keyIn(song)({ fromBar: OPENING_BAR, toBar: bars }),
    keys: pipe(phrasesOf(bars), Arr.map(keyIn(song)), Arr.getSomes),
    chords: chordsOf(song),
    repeats: repeatsOf(song),
  };
};

import { keyIn } from "@r_masseater/fumx/song";
import { Array as Arr, Function as Func, Option, String as Str, pipe } from "effect";

import type { Bar, BarRange, KeySpan, Song } from "#/song-types.ts";

/** @hime5 fumx-rules.keys.unlabeled */
const UNLABELED = "#song";

/** @hime5 fumx-rules.keys.labeled */
interface Labeled {
  readonly bar: Bar;
  readonly label: string;
}

const carriedFrom = (previous: string): string => {
  if (Str.startsWith("#")(previous)) {
    return UNLABELED;
  }
  return previous;
};

const labeled = (bars: readonly Bar[]): readonly Labeled[] => {
  const [, found] = Arr.mapAccum(bars, UNLABELED, (previous, bar) => {
    const label = Option.getOrElse(bar.section, () => carriedFrom(previous));
    return [label, { bar, label }];
  });
  return found;
};

const rangesOf = (song: Song): readonly BarRange[] =>
  pipe(
    Arr.match(labeled(song.bars), {
      onEmpty: (): readonly Arr.NonEmptyReadonlyArray<Labeled>[] => [],
      onNonEmpty: (bars) => Arr.groupWith(bars, (left, right) => left.label === right.label),
    }),
    Arr.map(Arr.map(({ bar }) => bar)),
    Arr.map((bars) => ({
      fromBar: Arr.headNonEmpty(bars).index,
      toBar: Arr.lastNonEmpty(bars).index,
    })),
  );

export const keysOf = Func.memoize((song: Song): readonly KeySpan[] =>
  pipe(rangesOf(song), Arr.map(keyIn(song)), Arr.getSomes),
);

export const keyAt = (keys: readonly KeySpan[]): ((bar: number) => Option.Option<KeySpan>) => {
  const byBar = new Map(
    pipe(
      Arr.reverse(keys),
      Arr.flatMap((span) =>
        pipe(
          Arr.range(span.fromBar, span.toBar),
          Arr.map((bar) => [bar, span] as const),
        ),
      ),
    ),
  );
  return (bar) => Option.fromUndefinedOr(byBar.get(bar));
};

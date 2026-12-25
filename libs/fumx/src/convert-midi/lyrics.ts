import { Array as Arr, Function as Func, Option, Order, Record as Rec, pipe } from "effect";

import type { From } from "#/from.ts";
import { isDrumPart } from "#/timeline/index.ts";
import type { Part, Text } from "#/timeline/index.ts";

/** @hime5 fumx.midi-lyrics.sung */
interface Sung {
  readonly part: Part;
  readonly lyrics: readonly Text[];
}

/** @hime5 fumx.midi-lyrics.handed */
export interface Handed {
  readonly parts: readonly Part[];
  readonly left: readonly Text[];
}

const startsOf = Func.memoize(
  (notes: Part["notes"]): ReadonlySet<number> =>
    new Set(
      pipe(
        notes,
        Arr.map((note) => note.tick),
      ),
    ),
);

const sungIn =
  (lyrics: readonly Text[]): From<Part, Sung> =>
  (part) => ({
    part,
    lyrics: pipe(
      lyrics,
      Arr.filter((lyric) => startsOf(part.notes).has(lyric.tick)),
    ),
  });

const byMostSung = Order.mapInput(Order.flip(Order.Number), (sung: Sung) => sung.lyrics.length);

const joinedAtOneTick = (lyrics: Arr.NonEmptyReadonlyArray<Text>): Text => ({
  ...Arr.headNonEmpty(lyrics),
  text: pipe(
    lyrics,
    Arr.map((lyric) => lyric.text),
    Arr.join(""),
  ),
});

const joinedAtEachTick: From<readonly Text[], readonly Text[]> = (lyrics) =>
  pipe(
    lyrics,
    Arr.groupBy((lyric) => String(lyric.tick)),
    Rec.values,
    Arr.map(joinedAtOneTick),
  );

const withSung =
  (sung: Sung): From<readonly Part[], readonly Part[]> =>
  (parts) =>
    pipe(
      parts,
      Arr.map((part) => {
        if (part !== sung.part) {
          return part;
        }
        return { ...part, lyrics: joinedAtEachTick([...part.lyrics, ...sung.lyrics]) };
      }),
    );

export const handedTo = (sings: From<Part, boolean>): From<Handed, Handed> => {
  const hand: From<Handed, Handed> = ({ parts, left }) =>
    pipe(
      parts,
      Arr.filter((part) => sings(part) && !isDrumPart(part)),
      Arr.map(sungIn(left)),
      Arr.filter((sung) => Arr.isReadonlyArrayNonEmpty(sung.lyrics)),
      Arr.sortBy(byMostSung),
      Arr.head,
      Option.match({
        onNone: () => ({ parts, left }),
        onSome: (sung) =>
          hand({
            parts: withSung(sung)(parts),
            left: pipe(
              left,
              Arr.filter((lyric) => !startsOf(sung.part.notes).has(lyric.tick)),
            ),
          }),
      }),
    );
  return hand;
};

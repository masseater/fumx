import { Array as Arr, Option, Order, pipe } from "effect";

import type { From } from "#/from.ts";
import { isDrumPart } from "#/timeline/index.ts";
import type { Part, Text } from "#/timeline/index.ts";

/** @hime5 fumx.midi-lyrics.last */
const LAST = 1;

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

const sungIn =
  (lyrics: readonly Text[]): From<Part, Sung> =>
  (part) => {
    const starts = new Set(
      pipe(
        part.notes,
        Arr.map((note) => note.tick),
      ),
    );
    return {
      part,
      lyrics: pipe(
        lyrics,
        Arr.filter((lyric) => starts.has(lyric.tick)),
      ),
    };
  };

const byMostSung = Order.mapInput(Order.flip(Order.Number), (sung: Sung) => sung.lyrics.length);

const joinedAtOneTick = (joined: readonly Text[], lyric: Text): readonly Text[] =>
  pipe(
    Arr.last(joined),
    Option.filter((last) => last.tick === lyric.tick),
    Option.match({
      onNone: () => [...joined, lyric],
      onSome: (last) => [
        ...Arr.dropRight(joined, LAST),
        { ...last, text: `${last.text}${lyric.text}` },
      ],
    }),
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
        return { ...part, lyrics: Arr.reduce(sung.lyrics, part.lyrics, joinedAtOneTick) };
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
              Arr.filter((lyric) => !sung.lyrics.includes(lyric)),
            ),
          }),
      }),
    );
  return hand;
};

import { roles } from "@r_masseater/fumx/song";
import { Array as Arr, Function as Func, Option, Order, pipe } from "effect";

import type { Sounding } from "#/song-types.ts";
import { MELODIC, hasRole, highest, lowest, soundingAt } from "#/voices.ts";

const isBass = hasRole([roles().bass]);

/** @hime5 fumx-rules.outer-voices.outer-pair */
export interface OuterPair {
  readonly tick: number;
  readonly melody: Sounding;
  readonly bass: Sounding;
}

const pickAt = (
  soundings: readonly Sounding[],
  pick: (found: Arr.NonEmptyReadonlyArray<Sounding>) => Sounding,
): ((tick: number) => Option.Option<Sounding>) => {
  const heardAt = soundingAt(soundings);
  return (tick) =>
    pipe(
      heardAt(tick),
      Arr.match({ onEmpty: () => Option.none(), onNonEmpty: (found) => Option.some(pick(found)) }),
    );
};

export const outerVoicesOf = Func.memoize(
  (soundings: readonly Sounding[]): readonly OuterPair[] => {
    const melodic = pipe(soundings, Arr.filter(hasRole(MELODIC)));
    const low = pipe(soundings, Arr.filter(isBass));
    const topAt = pickAt(melodic, highest);
    const bottomAt = pickAt(low, lowest);
    const ticks = pipe(
      [...melodic, ...low],
      Arr.map((sounding) => sounding.start),
      (all) => Arr.sort(new Set(all), Order.Number),
    );
    const pairAt = (tick: number): Option.Option<OuterPair> =>
      pipe(
        Option.all({ melody: topAt(tick), bass: bottomAt(tick) }),
        Option.map(({ melody, bass }) => ({ tick, melody, bass })),
      );
    return pipe(ticks, Arr.map(pairAt), Arr.getSomes);
  },
);

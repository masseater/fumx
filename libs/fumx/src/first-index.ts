import { Array as Arr } from "effect";
import type { Predicate } from "effect";

/** @hime5 fumx.first-index.start */
const START = 0;

/** @hime5 fumx.first-index.index-step */
const INDEX_STEP = 1;

/** @hime5 fumx.first-index.halves */
const HALVES = 2;

export const firstIndexIn =
  <Value>(values: readonly Value[]) =>
  (reached: Predicate.Predicate<Value>): number => {
    let low = START;
    let high = values.length;
    while (low < high) {
      const middle = Math.floor((low + high) / HALVES);
      if (reached(Arr.getUnsafe(values, middle))) {
        high = middle;
      } else {
        low = middle + INDEX_STEP;
      }
    }
    return low;
  };

import { Array as Arr, Option, pipe } from "effect";
import type { AstNode } from "langium";

import { problemAt } from "#/read-song/problem.ts";
import type { From, Problem } from "#/read-song/problem.ts";
import { isSlice } from "#generated/langium/ast.ts";
import type { Sample, Slice } from "#generated/langium/ast.ts";

/** @hime5 fumx.slice-check.last-offset */
const LAST_OFFSET = 1;

const problemIn: From<Slice, From<Sample, Option.Option<Problem>>> = (slice) => (sample) => {
  if (sample.onsets) {
    return Option.none();
  }
  const at = problemAt(slice);
  return pipe(
    Option.fromNullishOr(sample.count),
    Option.match({
      onNone: () => Option.some(at("sample")(`${sample.name} に slices がありません`)),
      onSome: (count) =>
        pipe(
          Option.some(slice.index),
          Option.filter((index) => index >= count),
          Option.map((index) =>
            at("index")(
              `${String(index)} は使えません。${sample.name} のスライスは 0 から ${String(count - LAST_OFFSET)} です`,
            ),
          ),
        ),
    }),
  );
};

export const sliceProblemsOf: From<readonly AstNode[], readonly Problem[]> = (nodes) =>
  pipe(
    nodes,
    Arr.filter(isSlice),
    Arr.flatMap((slice) =>
      pipe(
        Option.fromNullishOr(slice.sample.ref),
        Option.flatMap(problemIn(slice)),
        Option.toArray,
      ),
    ),
  );

import { Array as Arr, Option, Record as Rec, pipe } from "effect";
import type { AstNode } from "langium";

import { problemAt, problemsOf } from "./problem.ts";
import type { Compiled, From, Problem } from "./problem.ts";

export const joined = <Value extends Joinable>([head, tail]: readonly [Value, Value]): Value => ({
  ...head,
  length: head.length + tail.length,
  releaseVelocity: tail.releaseVelocity,
});

/** @hime5 fumx.ties.joinable */
export interface Joinable {
  readonly length: number;
  readonly releaseVelocity: Option.Option<number>;
}

/** @hime5 fumx.ties.tieable */
export interface Tieable {
  readonly track: string;
  readonly start: number;
  readonly item: { readonly length: number; readonly tie: Option.Option<AstNode> };
}

export interface Chaining<Placed extends Tieable, Value> {
  readonly identity: From<Placed, string>;
  readonly valueOf: From<Placed, Value>;
  readonly join: From<readonly [Value, Value], Value>;
}

export interface Tied<Value> {
  readonly values: readonly Value[];
  readonly problems: readonly Problem[];
}

const keyOf = (identity: string, start: number): string => `${identity}:${String(start)}`;

const startKeyOf =
  <Placed extends Tieable>(identity: From<Placed, string>): From<Placed, string> =>
  (item) =>
    keyOf(identity(item), item.start);

const endKeyOf =
  <Placed extends Tieable>(identity: From<Placed, string>): From<Placed, string> =>
  (item) =>
    keyOf(identity(item), item.start + item.item.length);

const danglingProblemsOf: From<Tieable, readonly Problem[]> = ({ item }) =>
  pipe(
    item.tie,
    Option.map((tie) => problemAt(tie)("tie")("tie の続きの音が次の小節の頭にありません")),
    Option.toArray,
  );

const successorIn = <Placed extends Tieable>(
  identity: From<Placed, string>,
  placed: readonly Placed[],
): From<Placed, Option.Option<Placed>> => {
  const endOf = endKeyOf(identity);
  const tied = pipe(
    placed,
    Arr.filter((item) => Option.isSome(item.item.tie)),
  );
  const tiedByEnd = pipe(tied, Arr.groupBy(endOf));
  const ends = new Set(
    pipe(
      tied,
      Arr.map((item) => item.start + item.item.length),
    ),
  );
  const byStart = pipe(
    placed,
    Arr.filter((item) => ends.has(item.start)),
    Arr.groupBy(startKeyOf(identity)),
  );
  return (item) =>
    pipe(
      item.item.tie,
      Option.flatMap(() => Rec.get(tiedByEnd, endOf(item))),
      Option.flatMap((sources) =>
        pipe(
          Rec.get(byStart, endOf(item)),
          Option.flatMap((candidates) => Arr.get(candidates, sources.indexOf(item))),
        ),
      ),
      Option.filter((next) => next.start > item.start),
    );
};

export const tieChains =
  <Placed extends Tieable, Value>(
    chaining: Chaining<Placed, Value>,
  ): From<readonly Placed[], Tied<Value>> =>
  (placed) => {
    const successorOf = successorIn(chaining.identity, placed);
    const consumed: ReadonlySet<Placed> = new Set(pipe(placed, Arr.map(successorOf), Arr.getSomes));
    const chainFrom: From<Placed, Compiled<Value>> = (head) => {
      if (Option.isNone(head.item.tie)) {
        return { value: chaining.valueOf(head), problems: [] };
      }
      const rest = Arr.unfold(head, (current) =>
        pipe(
          successorOf(current),
          Option.map((next) => [next, next] as const),
        ),
      );
      return {
        value: Arr.reduce(rest, chaining.valueOf(head), (value, next) =>
          chaining.join([value, chaining.valueOf(next)]),
        ),
        problems: pipe(
          Arr.last(rest),
          Option.getOrElse(() => head),
          danglingProblemsOf,
        ),
      };
    };
    const chains = pipe(
      placed,
      Arr.filter((item) => !consumed.has(item)),
      Arr.map((head) => chainFrom(head)),
    );
    return {
      values: pipe(
        chains,
        Arr.map((chain) => chain.value),
      ),
      problems: problemsOf(chains),
    };
  };

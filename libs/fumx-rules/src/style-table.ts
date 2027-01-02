import { Array as Arr, Number as Num, Option, Record as Rec, Schema, pipe } from "effect";

import type { Step } from "./degrees.ts";

/** @hime5 fumx-rules.style-table.style-table-schema */
export const StyleTableSchema = Schema.Struct({
  name: Schema.String,
  source: Schema.String,
  order: Schema.Int,
  transitions: Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Int)),
});

export const styleTableSchema = (): typeof StyleTableSchema => StyleTableSchema;

export type StyleTable = typeof StyleTableSchema.Type;

export type Transitions = StyleTable["transitions"];

/** @hime5 fumx-rules.style-table.context */
export interface Context {
  readonly words: string;
  readonly next: Readonly<Record<string, number>>;
  readonly total: number;
}

/** @hime5 fumx-rules.style-table.start */
const START = 0;

/** @hime5 fumx-rules.style-table.shortest-context */
const SHORTEST_CONTEXT = 1;

/** @hime5 fumx-rules.style-table.judge */
export interface Judge {
  readonly table: StyleTable;
  readonly seen: number;
  readonly steps: readonly Step[];
}

export const tokensBefore =
  (steps: readonly Step[], index: number) =>
  (length: number): string =>
    pipe(
      steps.slice(Math.max(START, index - length), index),
      Arr.map((step) => step.token),
      Arr.join(" "),
    );

const contextOf =
  ({ table, seen, steps }: Judge, index: number) =>
  (length: number): Option.Option<Context> => {
    const words = tokensBefore(steps, index)(length);
    return pipe(
      Rec.get(table.transitions, words),
      Option.map((next) => ({ words, next, total: Num.sumAll(Rec.values(next)) })),
      Option.filter((context) => context.total >= seen),
    );
  };

export const longestContext =
  (judge: Judge) =>
  (index: number): Option.Option<Context> =>
    pipe(
      Arr.range(SHORTEST_CONTEXT, Math.min(judge.table.order, index)),
      Arr.reverse,
      Arr.findFirst(contextOf(judge, index)),
    );

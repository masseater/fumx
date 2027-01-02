import { Array as Arr, Number as Num, Option, pipe } from "effect";

import { problemAt } from "#/read-song/problem.ts";
import type { Compiled, From } from "#/read-song/problem.ts";
import { barsOf, bpmOf } from "#/read-song/units.ts";
import type { Meter, Tempo } from "#/song/index.ts";
import { partsOf, ticksOf } from "#/ticks.ts";
import type { Meter as MeterNode, Tempo as TempoNode } from "#generated/langium/ast.ts";

const groupingProblemsOf: From<MeterNode, Compiled<Meter>["problems"]> = (node) => {
  const sum = Num.sumAll(node.groups);
  return pipe(
    partsOf(node.signature),
    Option.filter(({ numerator }) => Arr.isReadonlyArrayNonEmpty(node.groups) && sum !== numerator),
    Option.map(({ numerator }) =>
      problemAt(node)("groups")(
        `拍の区切りの合計は ${String(sum)} で、${node.signature} の ${String(numerator)} と合いません`,
      ),
    ),
    Option.toArray,
  );
};

export const meterOf: From<MeterNode, Compiled<Option.Option<Meter>>> = (node) =>
  Option.match(partsOf(node.signature), {
    onNone: () => ({
      value: Option.none(),
      problems: [problemAt(node)("signature")(`${node.signature} は拍子として読めません`)],
    }),
    onSome: (parts) => {
      if (Option.isNone(ticksOf(node.signature))) {
        return {
          value: Option.none(),
          problems: [problemAt(node)("signature")(`${node.signature} は細かすぎて表せません`)],
        };
      }
      return {
        value: Option.some({ ...parts, groups: node.groups }),
        problems: groupingProblemsOf(node),
      };
    },
  });

export const tempoOf: From<TempoNode, Tempo> = (node) => ({
  bpm: bpmOf(node.bpm),
  ramp: pipe(
    Option.all({
      target: Option.fromNullishOr(node.target),
      span: Option.fromNullishOr(node.span),
    }),
    Option.map(({ target, span }) => ({ bpm: bpmOf(target), bars: barsOf(span) })),
  ),
});

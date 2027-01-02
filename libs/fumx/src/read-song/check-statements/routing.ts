import { Array as Arr, Option, pipe } from "effect";

import type { Mixable } from "#/read-song/declare-parts/index.ts";
import { problemAt } from "#/read-song/problem.ts";
import type { From, Problem } from "#/read-song/problem.ts";
import { isBus, isTrack } from "#generated/langium/ast.ts";
import type { Declaration } from "#generated/langium/ast.ts";

const nextOf: From<Mixable, readonly Mixable[]> = (node) => {
  if (isTrack(node)) {
    return pipe(
      Option.fromNullishOr(node.into),
      Option.flatMap((into) => Option.fromNullishOr(into.ref)),
      Option.toArray,
    );
  }
  return pipe(
    node.sends,
    Arr.flatMap((send) => Option.toArray(Option.fromNullishOr(send.bus.ref))),
  );
};

const returns: From<Mixable, boolean> = (start) => {
  const reached = new Set<Mixable>();
  const waiting = [...nextOf(start)];
  for (const node of waiting) {
    if (!reached.has(node)) {
      reached.add(node);
      waiting.push(...nextOf(node));
    }
  }
  return reached.has(start);
};

const problemOf: From<Mixable, Problem> = (node) => {
  if (isTrack(node)) {
    return problemAt(node)("into")(`into をたどると ${node.name} に戻るので、音が出ません`);
  }
  return problemAt(node)("sends")(`send をたどると ${node.name} に戻るので、音が鳴り止みません`);
};

export const routingProblemsOf: From<readonly Declaration[], readonly Problem[]> = (declarations) =>
  pipe(
    declarations,
    Arr.filter((node) => isBus(node) || isTrack(node)),
    Arr.filter(returns),
    Arr.map((node) => problemOf(node)),
  );

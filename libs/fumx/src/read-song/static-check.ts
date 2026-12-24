import { Array as Arr, pipe } from "effect";
import { AstUtils } from "langium";

import type { Song as SongNode } from "#generated/langium/ast.ts";

import { limitProblemsOf } from "./limits.ts";
import type { From, Problem } from "./problem.ts";
import { repeatProblemsOf } from "./repeats.ts";
import { routingProblemsOf } from "./routing.ts";
import { sliceProblemsOf } from "./slice-check.ts";

export const staticProblemsOf: From<SongNode, readonly Problem[]> = (song) => {
  const nodes = AstUtils.streamAst(song).toArray();
  return [
    ...pipe(nodes, Arr.flatMap(limitProblemsOf)),
    ...pipe(nodes, Arr.flatMap(sliceProblemsOf)),
    ...repeatProblemsOf(nodes),
    ...routingProblemsOf(song.declarations),
  ];
};

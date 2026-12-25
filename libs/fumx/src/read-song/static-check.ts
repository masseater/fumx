import type { Song } from "#generated/langium/ast.ts";

import { limitProblemsOf } from "./limits.ts";
import { nodesIn } from "./nodes.ts";
import type { From, Problem } from "./problem.ts";
import { repeatProblemsOf } from "./repeats.ts";
import { routingProblemsOf } from "./routing.ts";
import { sliceProblemsOf } from "./slice-check.ts";

export const staticProblemsOf: From<Song, readonly Problem[]> = (song) => {
  const nodes = nodesIn(song);
  return [
    ...limitProblemsOf(nodes),
    ...sliceProblemsOf(nodes),
    ...repeatProblemsOf(nodes),
    ...routingProblemsOf(song.declarations),
  ];
};

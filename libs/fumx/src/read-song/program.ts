import { Array as Arr, pipe } from "effect";

import type { Song } from "#generated/langium/ast.ts";

import { typeProblemsOf } from "./check.ts";
import { runSong } from "./evaluate.ts";
import { automationsProblemsOf } from "./mixer.ts";
import { nodesIn } from "./nodes.ts";
import type { Compiled, From } from "./problem.ts";
import { reachesUnresolved } from "./reached.ts";
import type { PlayedBar } from "./runtime.ts";

export const programOf: From<Song, Compiled<readonly PlayedBar[]>> = (song) => {
  const typeProblems = typeProblemsOf(nodesIn(song));
  if (Arr.isReadonlyArrayNonEmpty(typeProblems) || reachesUnresolved(song)) {
    return { value: [], problems: typeProblems };
  }
  const { value, problems } = runSong(song);
  const bars = pipe(
    value,
    Arr.map((played) => played.bar),
  );
  return { value, problems: [...automationsProblemsOf(bars), ...problems] };
};

import { Array as Arr, pipe } from "effect";

import type { Song } from "#generated/langium/ast.ts";

import { typeProblemsOf } from "./check-types/index.ts";
import { automationsProblemsOf } from "./declare-parts/index.ts";
import { nodesIn } from "./nodes.ts";
import type { Compiled, From } from "./problem.ts";
import { reachesUnresolved } from "./resolve-names/index.ts";
import { runSong } from "./run-script/index.ts";
import type { PlayedBar } from "./run-script/index.ts";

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

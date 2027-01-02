import { Array as Arr, pipe } from "effect";
import type { URI } from "langium";

import { problemAt } from "#/read-song/problem.ts";
import type { From, Problem } from "#/read-song/problem.ts";
import type { Song as SongNode } from "#generated/langium/ast.ts";

import { importedUriOf } from "./scope.ts";

export const missingProblemsOf =
  (exists: From<URI, boolean>): From<SongNode, readonly Problem[]> =>
  (song) =>
    pipe(
      song.imports,
      Arr.filter((node) => !exists(importedUriOf(node))),
      Arr.map((node) => problemAt(node)("path")(`${node.path} というファイルがありません`)),
    );

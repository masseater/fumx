import { Array as Arr, Predicate, pipe } from "effect";

import type { Song } from "#/song/index.ts";
import type { Song as SongNode } from "#generated/langium/ast.ts";

import { barsOfSong } from "./bars.ts";
import { declarationsOf } from "./declarations.ts";
import { clashProblemsOf, importedOf, withImported } from "./imports.ts";
import { eventsOf } from "./placed-events.ts";
import { problemAt } from "./problem.ts";
import type { Compiled, From, Problem } from "./problem.ts";
import { programOf } from "./program.ts";
import { staticProblemsOf } from "./static-check.ts";

const titleProblemsOf: From<SongNode, From<readonly unknown[], readonly Problem[]>> =
  (song) => (bars) => {
    if (!Predicate.isString(song.title) && Arr.isReadonlyArrayNonEmpty(bars)) {
      return [problemAt(song)("bars")('小節を書くファイルには song "題名" を書きます')];
    }
    return [];
  };

export const compileSong: From<SongNode, Compiled<Song>> = (song) => {
  const declarations = declarationsOf(song.declarations);
  const merged = withImported(importedOf(song))(declarations.value);
  const program = programOf(song);
  const bars = barsOfSong(merged.kits)(program.value);
  const events = eventsOf(
    pipe(
      bars.value,
      Arr.flatMap((bar) => bar.items),
    ),
  );
  return {
    value: {
      title: song.title ?? "",
      ...merged,
      bars: pipe(
        bars.value,
        Arr.map((bar) => bar.bar),
      ),
      ...events.value,
      automations: pipe(
        bars.value,
        Arr.flatMap((bar) => bar.automations),
      ),
      controls: pipe(
        bars.value,
        Arr.flatMap((bar) => bar.controls),
      ),
    },
    problems: [
      ...staticProblemsOf(song),
      ...declarations.problems,
      ...bars.problems,
      ...events.problems,
      ...clashProblemsOf(song),
      ...titleProblemsOf(song)(bars.value),
      ...program.problems,
    ],
  };
};

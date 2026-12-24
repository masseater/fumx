import { Array as Arr, Effect, Schema, pipe } from "effect";

import { readSong } from "#/read-song/index.ts";
import type { SourceIssue } from "#/read-song/index.ts";
import { compareWithSong } from "#/timeline/index.ts";
import type { Comparison, Unwritten, Written } from "#/timeline/index.ts";

const taggedError = Schema.TaggedError;

export class InvalidOutput extends taggedError<InvalidOutput, { readonly brand: unique symbol }>()(
  "InvalidOutput",
  { message: Schema.String, text: Schema.String },
  { identifier: "InvalidOutput" },
) {}

/** @hime5 fumx.round-trip.adjustments */
export interface Adjustments {
  readonly offGrid: number;
  readonly movedMarks: number;
  readonly straightenedPoints: number;
  readonly unwritten: Unwritten;
}

/** @hime5 fumx.round-trip.converted */
export interface Converted {
  readonly text: string;
  readonly comparison: Comparison;
  readonly adjustments: Adjustments;
}

/** @hime5 fumx.round-trip.checked */
export interface Checked extends Written {
  readonly offGrid: number;
  readonly unwritten: Unwritten;
}

const issueText = (issue: SourceIssue): string =>
  `${String(issue.line)}:${String(issue.column)} ${issue.message}`;

export const roundTrip = Effect.fn(function* check(path: string, fumx: Checked) {
  const read = yield* readSong({ path, read: () => Effect.succeed(fumx.text) }).pipe(
    Effect.withSpan("readSong"),
  );
  if (read.status === "invalid") {
    return yield* InvalidOutput.make({
      message: pipe(read.issues, Arr.map(issueText), Arr.join("\n")),
      text: fumx.text,
    });
  }
  const comparison = compareWithSong({ plan: fumx.plan, bars: fumx.bars, song: read.song });
  yield* Effect.annotateCurrentSpan({
    matches: comparison.matches,
    notes: comparison.notes.expected,
  });
  const converted: Converted = {
    text: fumx.text,
    comparison,
    adjustments: {
      offGrid: fumx.offGrid,
      movedMarks: fumx.movedMarks,
      straightenedPoints: fumx.straightenedPoints,
      unwritten: fumx.unwritten,
    },
  };
  return converted;
});

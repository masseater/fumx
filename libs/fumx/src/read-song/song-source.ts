import type { Song } from "#/song/index.ts";

import { issueAtTop } from "./issue.ts";
import type { SourceIssue } from "./issue.ts";
import { emptyOutline } from "./outline.ts";
import type { Outline } from "./outline.ts";
import type { From } from "./problem.ts";

/** @hime5 fumx.song-source */
export type SongSource =
  | {
      readonly status: "invalid";
      readonly issues: readonly SourceIssue[];
      readonly outline: Outline;
    }
  | { readonly status: "valid"; readonly song: Song; readonly outline: Outline };

export const invalidAtTop: From<Pick<SourceIssue, "path" | "message">, SongSource> = (what) => ({
  status: "invalid",
  issues: [issueAtTop(what)],
  outline: emptyOutline,
});

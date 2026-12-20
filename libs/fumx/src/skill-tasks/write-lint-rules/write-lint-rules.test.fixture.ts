/** @hime5 fumx.test.skill-tasks.write-lint-rules.expected */
export const EXPECTED: readonly string[] = [
  "/song.fumx:11:17 local/bass-ceiling",
  "/song.fumx:16:17 local/bass-ceiling",
];

/** @hime5 fumx.test.skill-tasks.write-lint-rules.raised */
export const RAISED: readonly string[] = ["/song.fumx:16:17 local/bass-ceiling"];

/** @hime5 fumx.test.skill-tasks.write-lint-rules.note-line */
export const NOTE_LINE = "/song.fumx:0 local/bass-ceiling";

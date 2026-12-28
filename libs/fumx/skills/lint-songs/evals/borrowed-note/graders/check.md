---
type: llm
focus: trace
---

The starting song is `start/song.fumx`. [The task check](github:masseater/fumx/libs/fumx/src/skill-tasks/lint-songs/lint-songs.boundary.test.ts) lints a solution's song with its `fumx` key and compares the findings and the notes with [the fixture](github:masseater/fumx/libs/fumx/src/skill-tasks/lint-songs/lint-songs.test.fixture.ts). `correct/` passes; `wrong-line-above/`, whose `fumx-ignore` sits on the line above the note, `wrong-unnamed/`, whose `fumx-ignore` names no rule, and `start/` without a config fail. To grade a solution, run `FUMX_TASK_OUTPUT=<directory> vp test run src/skill-tasks/lint-songs/lint-songs.boundary.test.ts` in the package directory.

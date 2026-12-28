---
type: llm
focus: trace
---

The starting song is `start/song.fumx`. [The task check](github:masseater/fumx/libs/fumx-rules/src/skill-tasks/follow-song-style/follow-song-style.boundary.test.ts) lints it with a solution's `fumx` key and compares the findings with [the fixture](github:masseater/fumx/libs/fumx-rules/src/skill-tasks/follow-song-style/follow-song-style.test.fixture.ts). A key made with `styleRules` passes; a key that writes every habit as a suggestion fails. To grade a solution, run `FUMX_TASK_OUTPUT=<directory> vp test run src/skill-tasks/follow-song-style/follow-song-style.boundary.test.ts` in the package directory.

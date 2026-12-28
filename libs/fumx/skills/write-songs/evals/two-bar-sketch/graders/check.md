---
type: llm
focus: trace
---

The starting file is `start/song.fumx`. [The task check](github:masseater/fumx/libs/fumx/src/skill-tasks/write-songs/write-songs.boundary.test.ts) reads a solution's `song.fumx` and compares its parts, roles, bars and meter with [the fixture](github:masseater/fumx/libs/fumx/src/skill-tasks/write-songs/write-songs.test.fixture.ts). `correct/song.fumx` passes; a line that does not fill its bar and the starting file fail. To grade a solution, run `FUMX_TASK_OUTPUT=<directory> vp test run src/skill-tasks/write-songs/write-songs.boundary.test.ts` in the package directory.

---
type: llm
focus: trace
---

The starting song is `start/song.fumx`. [The task check](github:masseater/fumx/libs/fumx/src/lint-songs.boundary.test.ts) lints a solution's song and a second song with the same notes with its `fumx` key, and compares the findings and the notes with [the fixture](github:masseater/fumx/libs/fumx/src/lint-songs.test.fixture.ts). A config that turns the rule off for `song.fumx` in `overrides` passes; one that turns it off for every song, one that ignores `song.fumx` and no config fail. To grade a solution, run `FUMX_TASK_OUTPUT=<directory> vp test run src/lint-songs.boundary.test.ts` in the package directory.

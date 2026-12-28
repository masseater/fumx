---
type: llm
focus: trace
---

The starting songs are in `start/`, with `start/songs/main.fumx` as the entry. [The task check](github:masseater/fumx/libs/fumx/src/skill-tasks/read-songs/read-songs.boundary.test.ts) imports a solution's `melody.ts`, expects the range in [the fixture](github:masseater/fumx/libs/fumx/src/skill-tasks/read-songs/read-songs.test.fixture.ts) for `start/songs/main.fumx` and a rejection that names each problem of a broken song. A reader that reads every path it is given passes, and one that answers every path with the entry file fails. To grade a solution, run `FUMX_TASK_OUTPUT=<directory> vp test run src/skill-tasks/read-songs/read-songs.boundary.test.ts` in the package directory.

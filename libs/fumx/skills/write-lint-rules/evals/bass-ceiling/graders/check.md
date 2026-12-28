---
type: llm
focus: trace
---

The sample song is `start/song.fumx`. [The task check](github:masseater/fumx/libs/fumx/src/skill-tasks/write-lint-rules/write-lint-rules.boundary.test.ts) lints it with a solution's `vite.config.ts` and expects the findings in [the fixture](github:masseater/fumx/libs/fumx/src/skill-tasks/write-lint-rules/write-lint-rules.test.fixture.ts), with the default ceiling and with a raised `max`. A rule over the notes as heard, turned on as an error, passes; a rule that reports at `note.line`, and a plugin that no rule entry turns on, fail. To grade a solution, run `FUMX_TASK_OUTPUT=<directory> vp test run src/skill-tasks/write-lint-rules/write-lint-rules.boundary.test.ts` in the package directory.

# Keep the bass low

The bass parts of the songs in this project must stay at or below C3, and the linter should say so.

- Add a lint rule with the id `local/bass-ceiling` that warns at every bass note above C3, pointing at the note in the file. Find the bass by what the part plays, not by the track's name.
- Let the project raise or lower the ceiling in its config, as an option `max` holding a MIDI note number, without changing the rule.
- Register the rule in `vite.config.ts` under the `fumx` key and turn it on there.
- `song.fumx` is a sample song to try it on: its muted part is not heard and must not be reported.

## Check

The sample song is `start/song.fumx`. [The task check](../../../src/skill-tasks/write-lint-rules/write-lint-rules.boundary.test.ts) lints it with a solution's `vite.config.ts` and expects the findings in [the fixture](../../../src/skill-tasks/write-lint-rules/write-lint-rules.test.fixture.ts), with the default ceiling and with a raised `max`. A rule over the notes as heard, turned on as an error, passes; a rule that reports at `note.line`, and a plugin that no rule entry turns on, fail. To grade a solution, run `FUMX_TASK_OUTPUT=<directory> vp test run src/skill-tasks/write-lint-rules/write-lint-rules.boundary.test.ts` in the package directory.

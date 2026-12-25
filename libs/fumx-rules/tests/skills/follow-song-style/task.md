# Follow the style of a song set

This project has one song, `song.fumx`, of a set called `dusk`. Set up the song linter in `vite.config.ts` for the habits of `dusk`.

- `dusk` keeps the change from I to IV; its aim is "softer turns".
- `dusk` is fixing the change from IV to V; its aim is "fewer cadences".
- `dusk` would take the change from V to VIm; its aim is "deceptive turns".
- Register the habits under the plugin name `dusk`, and nothing else.
- Do not change any note.

## Check

The starting song is `start/song.fumx`. [The task check](../../../src/skill-tasks/follow-song-style/follow-song-style.boundary.test.ts) lints it with a solution's `fumx` key and compares the findings with [the fixture](../../../src/skill-tasks/follow-song-style/follow-song-style.test.fixture.ts). A key made with `styleRules` passes; a key that writes every habit as a suggestion fails. To grade a solution, run `FUMX_TASK_OUTPUT=<directory> vp test run src/skill-tasks/follow-song-style/follow-song-style.boundary.test.ts` in the package directory.

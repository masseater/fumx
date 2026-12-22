# @r_masseater/fumx

This workspace holds everything for the song file format `.fumx`: the grammar and the reader that turns a song into a value (`src/read-song`, `src/song`), key and chord analysis, the Vite plugin, the language server, MIDI and Live Set conversion, and the linter, which holds no rules. `.fumx` is a typed general-purpose language and will also be the save format of a future DAW. The one command is `fumx`, which lints the songs, with the subcommands `report`, `convert` and `language-server`; `bin/fumx.ts` hands `report`, `convert` and `language-server` to `src/cli.ts` and everything else to `runTool`.

A `.fumx` file is a typed language with a real parser, never bare JSON, and `fumx` is a coined word on purpose. Place everything by bar order and note values, never by absolute time, and derive keys and chords from the notes instead of writing them. Break samples, audio edits and effects belong to the score too. The language has `import` and is general-purpose, so every editor or DAW that evaluates it caps the number of steps. Converters lose nothing: extend the language instead of dropping what a source file holds.

The grammar is in `src/read-song/fumx.langium`. After changing it, run `vp run grammar` to regenerate the parser in `generated/langium`.

`@r_masseater/fumx` is the linter and runs in Node.js. `@r_masseater/fumx/song` reads and analyzes songs without Node.js, and compiled songs import it, so a page or a program that only uses songs never loads the linter.

`@r_masseater/fumx/convert-midi` and `/convert-als` export `midiToFumx` and `alsToFumx`, which the `fumx convert` command and other programs share.

`fumx convert` reads Live 8 to 12 arrangements: MIDI clips with their loops and start markers, tempo automation with ramps, time signatures and locators. Session clips, audio clips, devices and mixer settings are not converted yet. Its fixtures in `src/convert-als/fixtures/` come from [als-parser](https://github.com/live-daw-tools/als-parser) at `94fe482d66e9492f840fc59cc95f9a82a8c2ab35` (MIT; `live11-template.als` is its `Test Project.als`, with empty tracks the tests fill) and [dawtool](https://github.com/offlinemark/dawtool) at `44f3e19ffc686477051e2d8a9049a838018d6256` (BSD 3-Clause), each with its `LICENSE`. None of them holds music. `src/convert-als/fixtures/dawtool/cases.json` lists what each test in dawtool's Ableton test file `test_ableton.py` expects: the file, `theoretical`, the tempo points `[beat, bpm]`, the markers `[seconds, name]` and `unreadable`.

The linter is `defineLinter` of vpa-lintframe in `src/linter.ts`, with `scope: "file"` and `**/*.fumx`. The settings vocabulary, the files, the cache under `node_modules/.cache/fumx/` and the loading of Rust rules belong to vpa-lintframe; `src/lint.ts` only reads a song and runs the rules on it. The linter holds no rules and has no `./presets`; the official rules are the plugins of `@r_masseater/fumx-rules`. A rule gets the song and its soundings in TypeScript, and the song alone in Rust, through the types of `crate/`, which a TypeScript change to `src/song/` must follow by hand.

A song imports other songs, so a cached finding can be stale after an imported file changes. `defineRule` therefore sets `meta.readsOtherFiles` on every rule, and vpa-lintframe runs such a rule on every check.

Suppression comments follow ESLint's directives: the directive starts a `//` or `/* */` comment, rule names are comma-separated, and the reason follows a `--` separated by spaces. The linter reads comments from `outline.comments` of the reader, never from raw text, so a string is never a directive. A later layer that sets only `"error"` keeps the options of earlier layers. A throwing rule fails the run.

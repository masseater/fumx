# @r_masseater/fumx

![Logo](https://raw.githubusercontent.com/masseater/fumx/main/logo.svg)

Everything for `.fumx` songs: read a song as a typed value, import it from TypeScript with Vite, edit it with a language server, convert a MIDI file or an Ableton Live Set to `.fumx` with a check against the original, print the keys, chords and repeated bars of a song, and lint it with musical rules, taken from `@r_masseater/fumx-rules`, from rules you write in TypeScript or Rust, or both.

It requires [Vite+](https://viteplus.dev/) and Node.js 26 or later. `effect`, `vite-plus`, `@r_masseater/vpa` and `@r_masseater/vpa-lintframe` are peer dependencies. The song grammar is written with [Langium](https://langium.org), and the editor features follow the [Language Server Protocol](https://microsoft.github.io/language-server-protocol/).

```sh
vp add @r_masseater/fumx @r_masseater/vpa @r_masseater/vpa-lintframe effect vite-plus
```

## Core Concepts

- **Song**: a `.fumx` file read as a typed value, or as issues with their places when it is invalid.
- **Tick**: the unit of time, `ticksPerWhole()` to a whole note.
- **Analysis**: keys, chords and repeated bars estimated from the notes.
- **Rule**: a musical check, from `@r_masseater/fumx-rules` or your own.

## Read a song

```ts
import { readSong } from "@r_masseater/fumx/song";
import { Effect } from "effect";

const source = await Effect.runPromise(
  readSong({ path: "/song.fumx", read: () => Effect.succeed(text) }),
);
if (source.status === "valid") {
  const tooHigh = source.song.notes.filter((note) => note.midi > 79);
}
```

`readSong` follows `import` statements through `read`, so the files can come from disk, memory or a network. An invalid file gives `issues` with a path, line and column. The messages are in Japanese, except for syntax errors and names that nothing declares, which are in English.

Times are integer ticks, `ticksPerWhole()` to a whole note. The same entry estimates what the notes imply but the file does not write: the key of a range of bars (`keyIn`), the chord on each beat (`chordsOf`) and bars that repeat. `analyze` returns all of them for a song. Chord names follow the spelling as written, so `E G C` is `CM/E`, not `Em#5`. `@r_masseater/fumx/song` needs no Node.js, so a page can read songs in the browser.

## Import a song

Add the Vite plugin. TypeScript then reads a compiled song as a value.

```ts
import { fumx } from "@r_masseater/fumx/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({ plugins: [fumx()] });
```

```ts
import { song } from "./song.fumx";
```

For the TypeScript server to follow the import, list the package as a content mapper in `tsconfig.json`.

```json
{
  "compilerOptions": { "allowArbitraryExtensions": true },
  "contentMappers": [{ "package": "@r_masseater/fumx", "extensions": [".fumx"] }]
}
```

## Commands

```sh
vp exec fumx                      # lint every .fumx file git lists, or the paths given
vp exec fumx report song.fumx     # keys, chords and repeated bars as JSON
vp exec fumx convert song.mid     # or song.als; writes song.fumx, and --force replaces an edited one
vp exec fumx language-server --stdio
```

`fumx report` lets a reader that cannot listen to the song check what was written. `fumx convert` reads the written `.fumx` back, compares it with the events of the [MIDI](https://midi.org) file or the Live Set arrangement, and fails if even one differs. What the format has no words for, such as audio clips or the probability of a note, is counted in the printed summary. A track name that a song cannot hold, such as a Japanese one, stays as a comment on the line of the track. `@r_masseater/fumx/convert-midi` and `@r_masseater/fumx/convert-als` export `midiToFumx` and `alsToFumx` for programs.

## Lint

`.fumx` writes music as text, so the habits a composer keeps can be checked like code. The `fumx` key of `vite.config.ts` takes the same five words as every linter built on vpa: `extends`, `plugins`, `rules`, `overrides` and `ignores`. The linter holds no rules, so a run with none enabled fails. Official rules come from `@r_masseater/fumx-rules`.

```ts
import { fumx } from "@r_masseater/fumx";
import { recommended } from "@r_masseater/fumx-rules";
import { defineConfig } from "@r_masseater/vpa";

export default defineConfig({
  fumx: {
    extends: [recommended({ ranges: { lead: ["A3", "E5"] } })],
    rules: { "harmony/chord-above-melody": "off" },
    ignores: ["sketches/**"],
  },
  run: { tasks: { fumx: fumx().task } },
});
```

`fumx` prints each finding with its file, line and column and exits non-zero when there is one. A rule is `"error"`, `"off"` or `["error", options]`. Rules find parts by the `role` of their track (`melody`, `countermelody`, `harmony`, `bass`, `drums`), so give each track a role.

Write your own rules with `defineRule` and `definePlugin`, and register the plugin under a name in `plugins`:

```ts
import { definePlugin, defineRule } from "@r_masseater/fumx";

const noHighBass = defineRule({
  meta: { description: "The bass stays at or below C3" },
  check: (context) => {
    for (const note of context.soundings) {
      if (note.track === "bass" && note.midi > 48) {
        context.report({ line: note.line, column: note.column, message: "The bass is too high" });
      }
    }
  },
});

export const local = definePlugin({ rules: { "no-high-bass": noHighBass } });
```

A rule can also be written in Rust with the `fumx-core` crate, a git dependency on this repository at the tag of the installed version (`fumx-v<version>`), and exported with `nativePlugin(import.meta.url)`; it sets `READS_OTHER_FILES` to `true` and reads the same song from a buffer. [vpa-lintframe](https://github.com/masseater/vpa) loads it into the same `plugins`.

When a passage breaks a rule on purpose, say so in the file, and write why after `--`. The directives follow ESLint's: `fumx-ignore`, `fumx-ignore-next-line`, `fumx-ignore-file`, and `fumx-disable` up to `fumx-enable`.

```fumx
lead: C5 1/2, F#5 1/2  // fumx-ignore pop/out-of-key -- borrowed from the parallel minor
```

## Agent skills

The package ships agent skills in `skills/`. Add `permissions: { "@r_masseater/fumx": { skills: true } }` to `pnpm-workspace.yaml` and `vp install` links them into the skill directories of your agents.

## License

[MIT](LICENSE)

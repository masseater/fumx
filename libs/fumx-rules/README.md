# @r_masseater/fumx-rules

![Logo](https://raw.githubusercontent.com/masseater/fumx/main/logo.svg)

The official lint rules for `.fumx` songs: pop and harmony checks, classical voice leading, named chord progressions, chord changes that the Bach chorales rarely make, and rules built from the habits of a style. `fumx` enables no rule by itself, so a rule runs once one of these functions is in `extends`.

## Core Concepts

- **Config function**: such as `recommended()`, `classical()` or `bach()`, each turning on the rules of one style.
- **Track role**: how rules find the parts of a song.
- **Habit**: something your own songs do, which `styleRules()` checks.

## Usage

Requires Node.js 26.13.1 or later and [Vite+](https://viteplus.dev) 1.10 or later.

```sh
vp add -D @r_masseater/fumx @r_masseater/fumx-rules @r_masseater/vpa @r_masseater/vpa-lintframe
```

```ts
import { fumx } from "@r_masseater/fumx";
import { recommended } from "@r_masseater/fumx-rules";
// vite.config.ts
import { defineConfig } from "@r_masseater/vpa";

export default defineConfig({
  fumx: {
    extends: [recommended({ ranges: { vox: ["A3", "E5"] } })],
    rules: { "harmony/voice-jump": "off" },
  },
  run: {
    tasks: {
      fumx: fumx().task,
      verify: { command: [], dependsOn: ["fumx"] },
    },
  },
});
```

```sh
vp install
vp run verify
```

`recommended()` is `pop()` and `harmony()` together. Add `classical()`, `progressions()` or `bach()` to `extends` for other styles, and `styleRules()` for the habits of your own songs. Each function names the plugin it registers, so a rule id is `pop/part-range`, `harmony/voice-jump`, `classical/parallel-perfects` and so on. The rules find parts by the `role` of their track.

`bach()` compares chord changes with a table made from the 370 [Bach chorales](https://github.com/craigsapp/bach-370-chorales) of Craig Sapp. `vp run find-habits -- songs/*.fumx --against bach` lists the changes that your songs share and the table rarely makes.

## Find the habits of a style

`@r_masseater/fumx-rules/habits` finds what the songs of a style share and a baseline rarely does. It needs no Node.js, so an app can run it in the browser:

```ts
import {
  bachTable,
  defaultLimits,
  habitsOf,
  styleSongFromText,
} from "@r_masseater/fumx-rules/habits";
import { Effect } from "effect";

export const chordHabits = Effect.fn(function* chordHabits(texts: readonly string[]) {
  const songs = yield* Effect.forEach(texts, (text, index) =>
    styleSongFromText({ name: `song ${index}`, text }),
  );
  return habitsOf({ songs, baseline: bachTable(), limits: defaultLimits() });
});
```

`mixHabitsOf` does the same for mixer settings and automation. `styleRulesSchema()` is the schema of the file that `styleRules()` turns into rules, so an app can write one.

## Skills

The package ships agent skills in `skills/`. Add `permissions: { "@r_masseater/fumx-rules": { skills: true } }` to `pnpm-workspace.yaml` and `vp install` links them into the skill directories of your agents.

- [follow-song-style](skills/follow-song-style/SKILL.md)

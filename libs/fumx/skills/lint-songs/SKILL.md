---
name: lint-songs
description: Use when setting up or tuning the music linter of @r_masseater/fumx for .fumx songs, such as checking a song for notes outside the key, parts outside a singer's range, melody leaps, semitone clashes, parallel fifths or chord changes Bach avoids, choosing and configuring the rules of @r_masseater/fumx-rules under the fumx key in vite.config.ts, turning a rule off or changing its options, excluding drafts, running fumx, reading its findings, and allowing a passage that breaks a rule on purpose. Not for writing a new rule in TypeScript.
---

# lint-songs

`fumx` reads the `fumx` key of the `vite.config.ts` of the directory it runs in, lints every `.fumx` file that git lists there (tracked or untracked, not ignored), and prints each finding with file, line and column. It exits non-zero when there is any finding, fails when the key enables 0 rules, and enables no rule by itself: the rules come from `@r_masseater/fumx-rules` through `extends`.

## Setup

```ts
import { fumx } from "@r_masseater/fumx";
import { recommended } from "@r_masseater/fumx-rules";
import { defineConfig } from "@r_masseater/vpa";

export default defineConfig({
  fumx: {
    extends: [recommended({ ranges: { vox: ["A3", "E5"] } })],
    rules: { "harmony/voice-jump": "off" },
    ignores: ["drafts/**"],
  },
  run: { tasks: { fumx: fumx().task } },
});
```

Then run:

```sh
vp exec fumx                 # every .fumx file git lists
vp exec fumx songs/          # only these paths; ignores still apply
```

Each finding prints as `path:line:column plugin/rule message [how to fix]`.

## Core Patterns

### Give every pitched track a role first

The rules find parts by the `role` of their track (`melody`, `countermelody`, `harmony`, `bass`, `drums`), never by track name. A track without a role is skipped by nearly every rule, so a song converted from MIDI (whose pitched tracks have no role) gets almost no findings until roles are added:

```fumx
track vox  instrument piano role melody
track keys instrument piano role harmony
track low  instrument bass role bass
```

Muted tracks (`mute`) are not linted.

### Pick rules

`recommended(options)` is `pop(options)` plus `harmony()`. Add `classical()`, `progressions()` or `bach()` to `extends` for other styles. Each function registers its plugin and turns on every rule of it. When choosing rules, changing options, or explaining what a finding means, read [the rules](references/presets.md).

### Set ranges and other options

`pop` takes `{ ranges, maxLeap, breathSeconds }`. A range is `[low, high]` as pitch names and is looked up by track name first, then by role, on top of the defaults (`melody` and `countermelody` C3–C6, `bass` E1–C4):

```ts
import { recommended } from "@r_masseater/fumx-rules";

export const songChecks = recommended({
  ranges: { vox: ["A3", "E5"], bass: ["E1", "G3"] },
  maxLeap: 9,
});
```

Options of other rules go in `rules` as a tuple: `"harmony/crowded-low-mids": ["error", { max: 4 }]`. An option that the rule does not have, a value of the wrong type or a range from high to low fails the run and names the rule.

### Change rules in layers

Layers apply in order: each entry of `extends`, then the key's own `rules`. A later `"error"` without options keeps the options an earlier layer set; a later tuple replaces them. `overrides` turns rules off for some files:

```ts
export default defineConfig({
  fumx: {
    extends: [recommended()],
    rules: { "harmony/chord-above-melody": "off" },
    overrides: [{ files: ["sketches/**"], rules: { "pop/out-of-key": "off" } }],
  },
});
```

### Allow a passage that breaks a rule on purpose

Turn that one rule off for that one song, and leave the song as it is:

```ts
overrides: [{ files: ["songs/borrowed.fumx"], rules: { "pop/out-of-key": "off" } }],
```

No comment in a song silences a finding. Parse errors (`fumx/parse`) cannot be turned off; fix the song instead.

## Common Mistakes

### HIGH: turning a rule off everywhere for one song

`rules: { "pop/out-of-key": "off" }` for one borrowed note also hides wrong notes in every other song, and `ignores: ["songs/borrowed.fumx"]` hides every other finding of that song. Name the song and the rule in `overrides`.

### HIGH: naming a rule that no plugin has

`rules: { "pop/out-of-keys": "off" }`, or a rule of a plugin that is not in `extends`, makes the whole run fail before any song is read. Check the exact ids in [the rules](references/presets.md).

### HIGH: an `ignores` or `overrides` entry that matches no file

`ignores: ["drafts/**"]` in a repository without a song in `drafts/` fails the run, as does an `overrides` entry whose `files` match nothing. Remove the entry, or fix its glob. Globs that come through `extends` are not judged.

### HIGH: writing `"warn"`

A finding either fails the check or is not a rule, so `rules` takes only `"error"`, `"off"` and `["error", options]`. `"warn"` fails the decoding of the key.

### MEDIUM: expecting findings from tracks without a role or muted tracks

Zero findings on a song whose tracks lack `role`, or whose part is `mute`, does not mean the song passes; add the roles and unmute while linting.

## Completion

Run `vp exec fumx` in the directory of the `vite.config.ts`. The task is done when the command loads the key without a failure, every remaining finding is either fixed in the song or turned off for its song in `overrides`, and the exit code is 0.

## 出典

- [the linter](../../src/linter.ts)
- [the check of one song](../../src/lint.ts)
- [lint tests](../../src/lint.boundary.test.ts)

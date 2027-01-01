---
name: lint-songs
description: Use when setting up or tuning the music linter of @r_masseater/fumx for .fumx songs, such as checking a song for notes outside the key, parts outside a singer's range, melody leaps, semitone clashes, parallel fifths or chord changes Bach avoids, choosing and configuring the rules of @r_masseater/fumx-rules under the fumx key in vite.config.ts, turning a rule off or changing its options, excluding drafts, running fumx, reading its findings, and silencing a finding that is intended with a fumx-ignore comment. Not for writing a new rule in TypeScript.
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

### Silence an intended finding in the song

Write the directive in a `//` or `/* */` comment, name the rules separated by commas, and give the reason after `--`:

```fumx
bar {
  vox:  F5 1/4, Ab4 1/4, G4 1/2  // fumx-ignore pop/out-of-key -- borrowed from the parallel minor
}
```

- `fumx-ignore` covers the findings on the comment's own line, the last one of a `/* */` over several lines.
- `fumx-ignore-next-line` covers the findings on the line after the comment.
- `fumx-ignore-file` covers the whole file, wherever the comment is.
- `fumx-disable` and `fumx-enable` cover the lines between them.

Without rule names a directive silences every rule. Parse errors (`fumx/parse`) cannot be silenced; fix the song instead.

## Common Mistakes

### HIGH: `fumx-ignore` on the line above the note

Wrong:

```fumx
  // fumx-ignore pop/out-of-key
  vox: F5 1/4, Ab4 1/4, G4 1/2
```

`fumx-ignore` covers only its own line, so the finding stays. Put it at the end of the note's line, or write `fumx-ignore-next-line` above it.

### HIGH: a directive without rule names on a line with other findings

`// fumx-ignore` with no names also hides every other finding on that line, such as a `pop/part-range` finding for another note in the same line. Name the rule.

### HIGH: separating rule names with spaces, or the reason without `--`

`fumx-ignore pop/out-of-key pop/part-range` reads as one unknown name and silences nothing; write `pop/out-of-key, pop/part-range`. The reason starts at a `--` with a space on each side.

### HIGH: naming a rule that no plugin has

`rules: { "pop/out-of-keys": "off" }`, or a rule of a plugin that is not in `extends`, makes the whole run fail before any song is read. Check the exact ids in [the rules](references/presets.md).

### HIGH: an `ignores` or `overrides` entry that matches no file

`ignores: ["drafts/**"]` in a repository without a song in `drafts/` fails the run, as does an `overrides` entry whose `files` match nothing. Remove the entry, or fix its glob. Globs that come through `extends` are not judged.

### HIGH: writing `"warn"`

A finding either fails the check or is not a rule, so `rules` takes only `"error"`, `"off"` and `["error", options]`. `"warn"` fails the decoding of the key.

### MEDIUM: expecting findings from tracks without a role or muted tracks

Zero findings on a song whose tracks lack `role`, or whose part is `mute`, does not mean the song passes; add the roles and unmute while linting.

## Completion

Run `vp exec fumx` in the directory of the `vite.config.ts`. The task is done when the command loads the key without a failure, every remaining finding is either fixed in the song or silenced with a named rule and a reason, and the exit code is 0.

## 出典

- [the linter](../../src/linter.ts)
- [the check of one song](../../src/lint.ts)
- [suppression comments](../../src/suppressions.ts)
- [lint tests](../../src/lint.boundary.test.ts)
- [suppression tests](../../src/suppressions.boundary.test.ts)

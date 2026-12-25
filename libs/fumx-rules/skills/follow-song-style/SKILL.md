---
name: follow-song-style
description: Use when the .fumx songs of a project should keep the chord habits of a style, such as a set of songs that always moves from the tonic to the subdominant, avoids a cadence it is leaving, or would take a deceptive turn, with styleRules of @r_masseater/fumx-rules, or when chord changes should be compared with the 370 Bach chorales with bach(). Covers writing the habits as keep, fix and suggest, the plugin name, finding the habits of existing songs with find-habits, and reading the findings. Not for choosing the pop or harmony rules.
---

# follow-song-style

`styleRules` turns the habits of a style into three rules: `keep`, `fix` and `suggest`. Each habit says which chord change it is about and what the style is aiming at, and the rule reports when a song breaks it. `bach()` does the same against a table made from the Bach chorales.

## 前提

- <skill:@r_masseater/fumx#lint-songs>

## Setup

```ts
import { fumx } from "@r_masseater/fumx";
import { recommended, styleRules } from "@r_masseater/fumx-rules";
import { defineConfig } from "@r_masseater/vpa";

export default defineConfig({
  fumx: {
    extends: [
      recommended(),
      styleRules({
        plugin: "dusk",
        rules: {
          name: "dusk",
          habits: [
            {
              habit: { type: "chord", context: "I", next: "IV" },
              kind: "keep",
              aim: "softer turns",
            },
            {
              habit: { type: "chord", context: "IV", next: "V" },
              kind: "fix",
              aim: "fewer cadences",
            },
            {
              habit: { type: "chord", context: "V", next: "VIm" },
              kind: "suggest",
              aim: "deceptive turns",
              reason: "the set ends on the sixth",
            },
          ],
        },
      }),
    ],
  },
  run: { tasks: { fumx: fumx().task } },
});
```

`plugin` is the name the rules take: `dusk/keep`, `dusk/fix` and `dusk/suggest`. Run `vp exec fumx`.

## Core Patterns

### The three kinds

- `keep`: reports a place where the style goes from the context chord to another chord than the habit says, so the song drops the habit.
- `fix`: reports every place where the song makes the change the style is moving away from.
- `suggest`: reports a place where the context chord is followed by another chord, as a change that would fit.

A finding reads `dusk/fix IV → V is a habit dusk is fixing [fewer cadences]`: the text in brackets is the `aim`, followed by the `reason` when there is one.

### Find the habits of existing songs

`vp run find-habits -- songs/*.fumx --against bach` lists the chord changes that the songs share and the baseline rarely makes. The baseline is `bach`, or a Chordonomicon genre table that `vp run build-genre-tables` wrote. Pass `.als` files to read a Live Set. Copy the changes worth keeping into `habits`.

### Compare with Bach

`bach()` reports a change that the chorales rarely make and names what Bach goes to instead. Options of `bach/rare-transition` are `share` (the least share that counts as usual, default 0.03) and `seen` (how often the preceding chords must occur before the change is judged, default 8).

## Common Mistakes

### HIGH: giving a habit being fixed the kind `suggest`

`suggest` only says what would fit; it never reports the change itself. A habit the style is leaving needs `fix`.

### HIGH: writing the chords as names instead of degrees

`context` and `next` are degrees in the key the song is read in, such as `I`, `IV`, `VIm`. `C` or `Am` never matches.

### MEDIUM: no `role` on the chord tracks

Chords are read from the `harmony` and `bass` tracks. A song whose pitched tracks have no role gets no finding.

## Completion

- `vp exec fumx` prints the habits' findings with the plugin name you chose, at the bars where the song breaks them.
- A song that keeps every habit prints nothing from `dusk/*`.

## 出典

- [the habit rules](../../src/check-habits/habit-rule.ts)
- [the schema of the habits](../../src/style-rules.ts)
- [the style tests](../../src/presets-style.boundary.test.ts)
- [the task check](../../tests/skills/follow-song-style/task.md)

---
name: write-lint-rules
description: Use when a .fumx song needs a check of its own that the rules of @r_masseater/fumx-rules do not provide, such as keeping a part below a pitch, limiting note density or enforcing a house style, by writing a lint rule in TypeScript with defineRule and definePlugin, reading the notes it sees with their positions and roles, taking options, registering the plugin under the fumx key in vite.config.ts, and testing the rule against song text. Not for choosing or configuring the official rules.
---

# write-lint-rules

A rule is a plain object with `meta.description` and a synchronous `check(context)` that calls `context.report` once per finding. Rules live in a plugin, the plugin is registered under a name in `plugins` of the `fumx` key, the rule's id is `<plugin name>/<rule key>`, and a rule runs only when `rules` turns it on.

## 前提

- <skill:@r_masseater/fumx#lint-songs>
- [rule types](../../src/types.ts)
- [the check of one song](../../src/lint.ts)
- [the notes a rule sees](../../src/analyze-song/sounding.ts)
- [the compiled note](../../src/song/events.ts)
- [lint tests](../../src/lint.boundary.test.ts)

## Setup

```ts
// lint/bass-ceiling.ts
import { definePlugin, defineRule } from "@r_masseater/fumx";
import { Option, Predicate } from "effect";

const C3 = 48;

const bassCeiling = defineRule({
  meta: { description: "The bass stays at or below a pitch" },
  check: (context) => {
    const { max = C3 } = context.options;
    if (!Predicate.isNumber(max)) {
      throw new Error("max must be a number");
    }
    for (const sounding of context.soundings) {
      const isBass = Option.exists(sounding.role, (role) => role === "bass");
      if (isBass && sounding.midi > max) {
        context.report({
          line: sounding.line,
          column: sounding.column,
          message: `${sounding.spelling} in ${sounding.track} is above the bass ceiling`,
          detail: "Move it down an octave",
        });
      }
    }
  },
});

export const local = definePlugin({ rules: { "bass-ceiling": bassCeiling } });
```

```ts
import { fumx } from "@r_masseater/fumx";
import { recommended } from "@r_masseater/fumx-rules";
// vite.config.ts
import { defineConfig } from "@r_masseater/vpa";

import { local } from "./lint/bass-ceiling.ts";

export default defineConfig({
  fumx: {
    extends: [recommended()],
    plugins: { local },
    rules: { "local/bass-ceiling": ["error", { max: 50 }] },
  },
  run: { tasks: { fumx: fumx().task } },
});
```

`vp exec fumx` then prints findings such as `song.fumx:12:9 local/bass-ceiling E3 in low is above the bass ceiling [Move it down an octave]`.

## Core Patterns

### Read notes from `context.soundings`

Each sounding is one note of an unmuted track, with:

- `line` and `column`: where the note is written in the file, ready for `report`.
- `track`, `role` (an `Option` of `melody`, `countermelody`, `harmony`, `bass`, `drums`, `texture`), `bar` (from 1).
- `midi`, `spelling` as written (`Ab4`), `pitchClass` (`Ab`).
- `start` and `end` in ticks from the start of the song; `end` already shortens the note by its `gate`.

Match parts by role, not by track name, so the rule works however the song names its tracks. `role` is an `Option`, so test it with `Option.exists(sounding.role, …)`; comparing it to a string with `===` is a type error.

### Use the whole song when notes are not enough

`context.song` holds the compiled song: `bars` (with `meter`, `tempo`, `start`, `length`, `section`), `tracks`, `notes`, `hits`, `controls` and more. Times are integer ticks, `ticksPerWhole()` (from `@r_masseater/fumx/song`) to a whole note. The same entry gives `keyIn(song)({ fromBar, toBar })`, `chordsOf(song)` and `overlapOf(a)(b)` for rules about keys, chords and simultaneous notes. `firstIndexIn(song.bars)((bar) => bar.start > tick)` finds a place in a list that is in time order without a look at every item, and gives the length of the list when nothing matches.

When reporting from `context.song.notes`, report at `note.sourceLine` and `note.sourceColumn`. `note.line` is the index of the line inside its bar, not a line of the file.

### Take options

`context.options` is the second element of the rule's tuple in `rules`, typed as `Record<string, unknown>`. `"error"` alone passes `{}`, so give each option a default, as above. Throw when a value has the wrong type or a key is not one of the rule's options: the run then fails and names the rule, instead of checking the song with the default.

### Write the rule in Rust

A rule can be Rust instead. The `fumx-core` crate of [masseater/fumx](https://github.com/masseater/fumx) re-exports `Rule`, `Context`, `Finding`, `Refused` and `plugin!` of vpa-lintframe and declares the song as `Read`: its title, tracks with their roles and mixer, bars and notes with their source positions. Put a crate next to a module, and export `nativePlugin(import.meta.url)` from the module. Take the tag of the installed version of `@r_masseater/fumx`; the npm package does not hold the crate.

```toml
[lib]
crate-type = ["cdylib"]

[dependencies]
fumx-core = { git = "https://github.com/masseater/fumx", tag = "fumx-v<version>" }
serde_json = "1"

[lints.rust]
unsafe_code = "deny"
```

```rust
use fumx_core::{Context, Finding, Read, Refused, Role, Rule, plugin};

pub struct BassCeiling;

impl Rule for BassCeiling {
    type Read = Read;
    const NAME: &'static str = "bass-ceiling";
    const DESCRIPTION: &'static str = "The bass stays at or below C3";
    const READS_OTHER_FILES: bool = true;

    fn check(&self, context: &mut Context<'_, Self::Read>) -> Result<(), Refused> {
        let found: Vec<Finding> = context
            .read()
            .notes
            .iter()
            .filter(|note| context.read().role_of(&note.track) == Some(Role::Bass) && note.midi > 48)
            .map(|note| Finding {
                file: context.files()[0].path.clone(),
                line: Some(note.source_line),
                column: Some(note.source_column),
                message: format!("{} is above the bass ceiling", note.spelling),
                ..Finding::default()
            })
            .collect();
        for finding in found {
            context.report(finding);
        }
        Ok(())
    }
}

plugin!(BassCeiling);
```

```ts
import { nativePlugin } from "@r_masseater/fumx";

export const rust = nativePlugin(import.meta.url);
```

The plugin goes into `plugins` and its rules into `rules` like a TypeScript one: `"rust/bass-ceiling": "error"`. The crate builds from a git dependency on vpa-lintframe at the tag of the installed version, so a version of `@r_masseater/vpa-lintframe` that differs from that tag fails with `作り直す`. A Rust rule sees the song but not `soundings`. `READS_OTHER_FILES` has to be `true`, and `plugin!` does not compile without it, because a song can import other songs: findings kept from an earlier run would be wrong once an imported file changes. Return `Err(Refused::new(reason))` for options the rule cannot use: the run then fails and names the rule.

### Test the rule against song text

```ts
import { layer as services } from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { format, lintText } from "@r_masseater/fumx";
import { Array as Arr, Effect } from "effect";

import { local } from "./bass-ceiling.ts";

const song = `song "test"
instrument bass sample "bass.flac" root C2
track low instrument bass role bass
bar meter 4/4 tempo 120bpm {
  low: C2 1/2, D3 1/2
}
`;

it.effect("reports a bass note above C3", () =>
  Effect.gen(function* reportsHighBass() {
    const found = yield* lintText({
      path: "/song.fumx",
      text: song,
      settings: { plugins: { local }, rules: { "local/bass-ceiling": "error" } },
    });

    expect(Arr.map(found, format)).toStrictEqual([
      "/song.fumx:5:16 local/bass-ceiling D3 in low is above the bass ceiling [Move it down an octave]",
    ]);
  }).pipe(Effect.provide(services)),
);
```

`lintText` returns the findings sorted by line and column; a song that does not read gives `fumx/parse` errors instead of running the rules. `overrides` match the path without its first `/`; `ignores` do not apply, because the text is given.

## Common Mistakes

### HIGH: reporting at `note.line`

Wrong:

```ts
for (const note of context.song.notes) {
  if (note.midi > 48) {
    context.report({ line: note.line, message: "too high" });
  }
}
```

`note.line` counts the lines inside a bar from 0, so the finding points at the top of the file and a `fumx-ignore` on the note's line does not match it. Use `context.soundings` (`line`, `column`) or `note.sourceLine` and `note.sourceColumn`. Iterating `song.notes` also includes muted tracks, which `soundings` leave out.

### HIGH: registering the plugin without turning the rule on

`plugins: { local }` with no `"local/bass-ceiling"` entry in `rules` runs nothing, and a key that enables no rule at all fails with `有効なルールが 0 個`. Set `"error"` in `rules`.

### HIGH: a rule that throws

An exception in `check` fails the whole run with `local/bass-ceiling failed: Error: …` and no findings are printed. Guard values of the song that may be missing (`Option`, empty arrays) instead of throwing; throw only for wrong options.

### MEDIUM: a mistyped rule id

A key in `rules` whose plugin is not in `plugins`, or whose rule is not in that plugin, fails the run before any song is read. The id is `<key in plugins>/<key in the plugin's rules>`.

## Completion

The rule is done when a `lintText` test shows the expected `path:line:column id message` for a song that breaks the rule and nothing for one that keeps it, and `vp exec fumx` loads the key without a failure and prints the rule's findings at the notes' own lines.

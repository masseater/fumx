# @r_masseater/fumx-rules

This workspace holds the official lint rules for `.fumx` songs and the functions that turn them into `fumx` settings (`recommended()`, `pop()`, `harmony()`, `classical()`, `progressions()`, `bach()`, `styleRules()`). It uses only what `@r_masseater/fumx` exports, the same as a rule that a repository writes itself, and it enables no rule by itself: a rule runs once a function is in `extends`. The function names the plugin it registers.

Add a new style of writing music as a new function and plugin under `src/check-<style>/`, not as options on an existing one. Every rule is `"error"` and its `detail` says how to fix the finding. Before changing a threshold, run the rules on real songs and compare the counts. `harmony` is one set of theory, not a category such as voicing, because the owner sees voicing as one item of music theory.

`bach` reads a precomputed table of chord transitions. Regenerate it with `vp run build-style-tables`, which downloads the corpus; commit only the table, never the scores. `vp run find-habits -- <songs...> --against <baseline>` lists the chord changes that songs of one style (`.fumx` or `.als`) share and the baseline (`bach` or a Chordonomicon genre table) rarely makes; it is a development tool and is not published. `vp run build-genre-tables` writes the Chordonomicon genre tables to `$XDG_CACHE_HOME/fumx/chordonomicon/`. Chordonomicon is CC BY-NC, so never commit the corpus or the tables and never ship them with a function.

`@r_masseater/fumx-rules/habits` finds the habits of songs and holds the schemas of a style, without Node.js, for apps such as fushi. The rules stay in the main entry, which loads the linter.

Rules over the song's notes read `context.soundings`.

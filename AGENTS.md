# Song format toolchain

Follow `mstyle`, a skill in the `mstyle` plugin of [masseater/agent-plugins](github:masseater/agent-plugins) that says which skills to load in each situation. The project settings of Claude Code enable that plugin and `mstyle-principles`, and `vp install` puts the other skills in `.agents/skills/`.

Each workspace has its own AGENTS.md describing it and the rules that apply only there. Read it before changing that workspace.

This repository holds the toolchain for a text song format: the reader, the analysis, the Vite plugin, the language server, the converters from MIDI and Ableton Live Sets, the linter that holds no rules, and the official lint rules in their own package. It uses [masseater/vpa](github:masseater/vpa) through npm only.

## Tech stack

The base stack is TypeScript 7, Effect, Vite+ and Rust for rules written in Rust.

## Commands

- `vp run verify` runs every check in this repository except the tests. The pre-push hook and the stop hook run it.
- `vp run ci` runs verify and every test. The `verify` workflow runs it on each push to main; tests do not run before a push.
- To run one test, run `vp test run <file>` in that package's directory.
- After a change, run `vp run @r_masseater/fumx#test` and `vp run @r_masseater/fumx-rules#test`, one at a time. A package whose inputs did not change takes its result from the cache. `vp run -r test` fails because the two packages depend on each other.
- Leave versions alone in a pull request. On each push to main, the `release` workflow runs `msch publish dispatch`, which starts the `publish` workflow for every workspace whose version is not out yet and whose dependencies are out with no change since their release, and `msch publish propose`, which opens or updates the release pull request that raises the versions of the workspaces changed since their last release, by Conventional Commits. To publish one workspace by hand, dispatch `publish` on main with its directory under `libs/`.

## Rules

- Build every check of the repository into msch. Do not create checks anywhere else.
- Do not write the owner's email address in this repository.
- A directory under `libs/` is named after its npm package, so `libs/<name>` is `@r_masseater/<name>`.
- The linter holds no rules. The official rules sit in the rules package and use only what the linter exports, the same as the rules a repository writes itself.
- An npm package never ships a Rust crate, because a crate outside this workspace cannot inherit its lints. Another repository depends on the crate by the git tag of the version it uses.

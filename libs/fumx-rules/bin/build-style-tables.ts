import { start } from "@r_masseater/node-repo/command";

import manifest from "#package.json" with { type: "json" };

start(manifest, import("#/build-style-tables-command.ts"));

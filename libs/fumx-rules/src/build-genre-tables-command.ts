import { Command } from "effect/cli";

import { writeGenreTables } from "./build-style-table/index.ts";

/**
 * @hime5 fumx-rules.build-genre-tables-command.command
 * @internal
 */
export const command = Command.make("build-genre-tables", {}, () => writeGenreTables());

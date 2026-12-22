import { Command } from "effect/cli";

import { writeStyleTables } from "./build-style-table/index.ts";

/** @hime5 fumx-rules.build-style-tables-command.output */
const OUTPUT = new URL("./check-style/data", import.meta.url).pathname;

/**
 * @hime5 fumx-rules.build-style-tables-command.command
 * @internal
 */
export const command = Command.make("build-style-tables", {}, () => writeStyleTables(OUTPUT));

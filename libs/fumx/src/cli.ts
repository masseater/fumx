import type { defineTool } from "@r_masseater/vpa";
import { Command } from "effect/cli";

import { convertCommand } from "./convert-command.ts";
import { languageServerCommand } from "./language-server.ts";
import { reportCommand } from "./song-report-command.ts";

type ToolCli = NonNullable<Parameters<typeof defineTool>[0]["cli"]>;

/**
 * @hime5 fumx.cli.own-commands
 * @stability experimental
 */
export const withOwnCommands: ToolCli = (root, commands) =>
  root.pipe(
    Command.withSubcommands([...commands, reportCommand, convertCommand, languageServerCommand]),
  );

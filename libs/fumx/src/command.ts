import { commandOf } from "@r_masseater/vpa/run";

import { fumx } from "./fumx.ts";

/**
 * @hime5 fumx.command.command
 * @internal
 */
export const command: ReturnType<typeof commandOf> = commandOf(fumx());

import { defineTool } from "@r_masseater/vpa";

import manifest from "#package.json" with { type: "json" };

import { withOwnCommands } from "./cli.ts";
import { linter } from "./linter.ts";
import type { DefineRule, FumxSettings, Plugin } from "./types.ts";

/** @hime5 fumx.fumx.tool */
const FUMX: ReturnType<typeof defineTool<"fumx", FumxSettings, unknown>> = defineTool({
  key: "fumx",
  manifest,
  module: import.meta.url,
  settings: linter.settings,
  takes: "pathspecs",
  fixes: false,
  check: linter.check,
  rules: linter.rules,
  cli: withOwnCommands,
});

/** @stability experimental */
export const fumx = (): typeof FUMX => FUMX;

export const defineRule: DefineRule = (rule) =>
  linter.defineRule({ ...rule, meta: { ...rule.meta, readsOtherFiles: true } });

export const definePlugin: (plugin: Plugin) => Plugin = linter.definePlugin;

export const nativePlugin: typeof linter.nativePlugin = linter.nativePlugin;

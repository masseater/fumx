import { defineTool } from "@r_masseater/vpa";

import manifest from "#package.json" with { type: "json" };

import { withOwnCommands } from "./cli.ts";
import { linter } from "./linter.ts";
import type { Rule } from "./types.ts";

/** @hime5 fumx.fumx.tool */
export const fumx = defineTool({
  key: "fumx",
  manifest,
  module: import.meta.url,
  settings: linter.settings,
  check: linter.check,
  cli: withOwnCommands,
});

export const defineRule = <Given extends Rule>(rule: Given): Given =>
  linter.defineRule({ ...rule, meta: { ...rule.meta, readsOtherFiles: true } });

export const { definePlugin, nativePlugin } = linter;

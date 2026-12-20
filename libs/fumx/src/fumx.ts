import { defineTool } from "@r_masseater/vpa";

import manifest from "#package.json" with { type: "json" };

import { linter } from "./linter.ts";
import type { Rule } from "./types.ts";

/** @hime5 fumx.fumx.tool */
export const fumx = defineTool({
  key: "fumx",
  manifest,
  module: import.meta.url,
  settings: linter.settings,
  check: linter.check,
});

/** @hime5 fumx.fumx.define-rule */
export const defineRule = <Given extends Rule>(rule: Given): Given =>
  linter.defineRule({ ...rule, meta: { ...rule.meta, readsOtherFiles: true } });

/** @hime5 fumx.fumx.define-plugin */
export const definePlugin: typeof linter.definePlugin = (plugin) => linter.definePlugin(plugin);

/** @hime5 fumx.fumx.native-plugin */
export const nativePlugin: typeof linter.nativePlugin = (plugin) => linter.nativePlugin(plugin);

import { defineLinter } from "@r_masseater/vpa-lintframe";
import type { LintSettings } from "@r_masseater/vpa-lintframe";
import { Schema } from "effect";

import { lint } from "./lint.ts";
import type { Own, Rule } from "./types.ts";

/** @hime5 fumx.linter.own-schema */
const OwnSchema = Schema.Struct({});

/**
 * @hime5 fumx.linter.linter
 * @stability experimental
 */
export const linter = defineLinter<Rule, typeof OwnSchema.fields>({
  files: ["**/*.fumx"],
  scope: "file",
  settings: OwnSchema,
  lint,
});

declare module "vite" {
  interface UserConfig {
    readonly fumx?: LintSettings<Rule, Own>;
  }
}

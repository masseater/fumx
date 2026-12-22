import { defineLinter } from "@r_masseater/vpa-lintframe";

import { lint } from "./lint.ts";
import { OwnSchema } from "./own-schema.ts";
import type { FumxSettings, Rule } from "./types.ts";

type Frame = ReturnType<typeof defineLinter<Rule, typeof OwnSchema.fields>>;

/**
 * @hime5 fumx.linter.linter
 * @internal
 */
export const linter: Frame = defineLinter({
  files: ["**/*.fumx"],
  scope: "file",
  settings: OwnSchema,
  lint,
});

declare module "vite" {
  interface UserConfig {
    readonly fumx?: FumxSettings;
  }
}

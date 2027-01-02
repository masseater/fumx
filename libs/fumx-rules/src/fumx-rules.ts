import { harmony } from "#/check-harmony/index.ts";
import { pop } from "#/check-pop/index.ts";
import type { PopOptions } from "#/check-pop/index.ts";
import type { FumxSettings } from "#/settings-types.ts";

export const recommended = (options: PopOptions = {}): FumxSettings => ({
  extends: [pop(options), harmony()],
});

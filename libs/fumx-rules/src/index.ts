import { harmony } from "#/check-harmony/index.ts";
import { pop } from "#/check-pop/index.ts";
import type { PopOptions } from "#/check-pop/index.ts";
import type { FumxSettings } from "#/song-types.ts";

export { classical } from "#/check-classical/index.ts";
export { pop } from "#/check-pop/index.ts";
export { progressions } from "#/check-progressions/index.ts";
export { bach } from "#/check-style/index.ts";
export { styleRules } from "#/check-habits/index.ts";
export { harmony } from "#/check-harmony/index.ts";

export const recommended = (options: PopOptions = {}): FumxSettings => ({
  extends: [pop(options), harmony()],
});

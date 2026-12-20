import { definePlugin } from "@r_masseater/fumx";
import type { FumxSettings, LintPlugin as Plugin, RuleEntry } from "@r_masseater/fumx";
import { Option, pipe } from "effect";

import { breath } from "./breath.ts";
import { melodyLeap } from "./melody-leap.ts";
import { outOfKey } from "./out-of-key.ts";
import { partRange } from "./part-range.ts";
import type { Ranges } from "./part-range.ts";

/** @hime5 fumx-rules.check-pop.pop-options */
export interface PopOptions {
  readonly ranges?: Ranges;
  readonly maxLeap?: number;
  readonly breathSeconds?: number;
}

/** @hime5 fumx-rules.check-pop.plugin */
export const popPlugin: Plugin = definePlugin({
  rules: {
    "out-of-key": outOfKey,
    "part-range": partRange,
    "melody-leap": melodyLeap,
    breath,
  },
});

const enabledWith =
  (key: string) =>
  (value: unknown): RuleEntry =>
    pipe(
      Option.fromNullishOr(value),
      Option.match({
        onNone: (): RuleEntry => "error",
        onSome: (given): RuleEntry => ["error", { [key]: given }],
      }),
    );

export const pop = (options: PopOptions = {}): FumxSettings => ({
  plugins: { pop: popPlugin },
  rules: {
    "pop/out-of-key": "error",
    "pop/part-range": enabledWith("ranges")(options.ranges),
    "pop/melody-leap": enabledWith("max")(options.maxLeap),
    "pop/breath": enabledWith("seconds")(options.breathSeconds),
  },
});

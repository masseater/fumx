import type { RuleOptions } from "@r_masseater/fumx";
import { Option, Predicate, pipe } from "effect";

/** @hime5 fumx-rules.number-option.number-option */
export interface NumberOption {
  readonly key: string;
  readonly fallback: number;
}

export const numberOption =
  ({ key, fallback }: NumberOption) =>
  (options: RuleOptions): number =>
    pipe(
      Option.fromNullishOr(options[key]),
      Option.filter(Predicate.isNumber),
      Option.getOrElse(() => fallback),
    );

import { Array as Arr, Option, Predicate, Record as Rec, Schema, pipe } from "effect";

import type { RuleOptions } from "#/song-types.ts";

const taggedError = Schema.TaggedError;

export class InvalidOptions extends taggedError<
  InvalidOptions,
  { readonly brand: unique symbol }
>()("InvalidOptions", { message: Schema.String }, { identifier: "InvalidOptions" }) {}

export const refuseUnknown =
  (known: readonly string[]) =>
  (options: RuleOptions): void => {
    const unknown = pipe(
      Rec.keys(options),
      Arr.findFirst((key) => !Arr.contains(known, key)),
    );
    if (Option.isSome(unknown)) {
      throw InvalidOptions.make({
        message: `${unknown.value} is not an option of this rule; it takes ${Arr.join(known, ", ")}`,
      });
    }
  };

/** @hime5 fumx-rules.rule-options.number-defaults */
type NumberDefaults = Readonly<Record<string, number>>;

const numberAt =
  (options: RuleOptions) =>
  (fallback: number, key: string): number => {
    const given = options[key] ?? fallback;
    if (!Predicate.isNumber(given)) {
      throw InvalidOptions.make({ message: `${key} must be a number` });
    }
    return given;
  };

export const numberOptions =
  <Defaults extends NumberDefaults>(defaults: Defaults) =>
  (options: RuleOptions): Readonly<Record<keyof Defaults & string, number>> => {
    refuseUnknown(Rec.keys(defaults))(options);
    return pipe(defaults, Rec.map(numberAt(options)));
  };

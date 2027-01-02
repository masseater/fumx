import { Array as Arr, Option, Order, String as Str, pipe } from "effect";

import type { From } from "#/from.ts";

/** @hime5 fumx.midi-text.character-start */
const CHARACTER_START = 0;

/** @hime5 fumx.midi-text.first-control */
const FIRST_CONTROL = 128;

/** @hime5 fumx.midi-text.last-control */
const LAST_CONTROL = 159;

const isControl = Order.isBetween(Order.Number)({ minimum: FIRST_CONTROL, maximum: LAST_CONTROL });

const decodedAs =
  (encoding: "utf8" | "shift_jis"): From<Uint8Array, Option.Option<string>> =>
  (bytes) =>
    Option.liftThrowable(() => new TextDecoder(encoding, { fatal: true }).decode(bytes))();

export const textOf: From<string, string> = (latin) => {
  const codes = pipe(
    Arr.fromIterable(latin),
    Arr.map(Str.codePointAt(CHARACTER_START)),
    Arr.getSomes,
  );
  const bytes = Uint8Array.from(codes);
  return pipe(
    decodedAs("utf8")(bytes),
    Option.orElse(() =>
      pipe(
        decodedAs("shift_jis")(bytes),
        Option.filter(() => pipe(codes, Arr.some(isControl))),
      ),
    ),
    Option.getOrElse(() => latin),
    Str.replaceAll("\0", ""),
  );
};

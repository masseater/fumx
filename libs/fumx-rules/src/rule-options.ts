import { Effect, Schema } from "effect";

type NumberOption = Schema.withDecodingDefaultKey<typeof Schema.Finite>;

export const numberOr = (fallback: number): NumberOption =>
  Schema.Finite.pipe(Schema.withDecodingDefaultKey(Effect.succeed(fallback)));

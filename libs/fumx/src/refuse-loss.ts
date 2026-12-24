import { Effect, FileSystem, pipe, Schema } from "effect";

const taggedError = Schema.TaggedError;

class Occupied extends taggedError<Occupied, { readonly brand: unique symbol }>()(
  "Occupied",
  { message: Schema.String },
  { identifier: "Occupied" },
) {}

/** @internal */
export const refuseLoss = Effect.fn(function* refuseLoss(target: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  if (!(yield* fileSystem.exists(target))) {
    return;
  }
  yield* pipe(
    fileSystem.readFileString(target),
    Effect.filterOrFail(
      (written) => written === text,
      () =>
        Occupied.make({
          message: `${target} already exists with other content; pass --force to replace it, or --out to write elsewhere`,
        }),
    ),
  );
});

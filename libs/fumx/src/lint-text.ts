import { withoutPrefix } from "@r_masseater/quinvaro";
import { toolFailed } from "@r_masseater/vpa";
import type { installAll, defineTool } from "@r_masseater/vpa";
import { Array as Arr, Effect, Order, pipe } from "effect";

import { readSong } from "#/read-song/index.ts";

import { diagnosticsOf } from "./lint.ts";
import { linter } from "./linter.ts";
import type { Diagnostic, FumxSettings } from "./types.ts";

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

/** @hime5 fumx.lint-text.root */
const ROOT = "/";

/** @hime5 fumx.lint-text.start */
const START = 0;

/**
 * @hime5 fumx.lint-text.text-input
 * @stability experimental
 */
export interface TextInput {
  readonly path: string;
  readonly text: string;
  readonly settings: FumxSettings;
  readonly read?: (path: string) => Effect.Effect<string, ToolError>;
}

const notFound = (target: string): Effect.Effect<string, ToolError> =>
  Effect.fail(toolFailed("fumx")(`could not read ${target}`));

const byPosition = Order.combine(
  Order.mapInput(Order.Number, (diagnostic: Diagnostic) => diagnostic.line),
  Order.mapInput(Order.Number, (diagnostic: Diagnostic) => diagnostic.column ?? START),
);

/** @stability experimental */
export const lintText = (
  input: TextInput,
): Effect.Effect<readonly Diagnostic[], ToolError, ToolServices> =>
  Effect.gen(function* lintOne() {
    const rules = yield* linter.resolve({
      root: ROOT,
      settings: input.settings,
      file: withoutPrefix(ROOT)(input.path),
    });
    const source = yield* readSong({
      path: input.path,
      read: (target) => {
        if (target === input.path) {
          return Effect.succeed(input.text);
        }
        return (input.read ?? notFound)(target);
      },
    });
    const found = yield* diagnosticsOf({
      root: ROOT,
      file: input.path,
      path: input.path,
      text: input.text,
      source,
      rules,
    });
    return pipe(found, Arr.sortBy(byPosition));
  });

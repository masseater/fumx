import { Option, pipe } from "effect";
import type { AstNode } from "langium";

import type { From } from "#/from.ts";

/** @hime5 fumx.source.opening-place */
const OPENING_PLACE = 1;

/** @hime5 fumx.source.unknown */
const UNKNOWN = 0;

/** @hime5 fumx.source.source-position */
export interface SourcePosition {
  readonly sourceLine: number;
  readonly sourceColumn: number;
}

export const sourceOf: From<AstNode, SourcePosition> = (node) =>
  pipe(
    Option.fromNullishOr(node.$cstNode),
    Option.match({
      onNone: () => ({ sourceLine: UNKNOWN, sourceColumn: UNKNOWN }),
      onSome: ({ range: { start } }) => ({
        sourceLine: start.line + OPENING_PLACE,
        sourceColumn: start.character + OPENING_PLACE,
      }),
    }),
  );

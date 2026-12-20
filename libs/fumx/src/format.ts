import { Option, pipe } from "effect";

import type { Diagnostic } from "./types.ts";

export const format = (diagnostic: Diagnostic): string => {
  const column = pipe(
    Option.fromUndefinedOr(diagnostic.column),
    Option.match({ onNone: () => "", onSome: (value) => `:${String(value)}` }),
  );
  const detail = pipe(
    Option.fromUndefinedOr(diagnostic.detail),
    Option.match({ onNone: () => "", onSome: (value) => ` [${value}]` }),
  );
  return `${diagnostic.path}:${String(diagnostic.line)}${column} ${diagnostic.rule} ${diagnostic.message}${detail}`;
};

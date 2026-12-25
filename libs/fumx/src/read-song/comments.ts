import { Array as Arr, Option, pipe } from "effect";
import { isLeafCstNode } from "langium";
import type { AstNode, CstNode, LeafCstNode } from "langium";

import { tokensIn } from "./nodes.ts";
import type { From } from "./problem.ts";

/** @hime5 fumx.comments.comment-token-kinds */
const KINDS = ["SL_COMMENT", "ML_COMMENT"];

/** @hime5 fumx.comments.first */
const FIRST = 1;

/** @hime5 fumx.comments.source-comment */
export interface SourceComment {
  readonly line: number;
  readonly column: number;
  readonly text: string;
}

const isComment = (node: CstNode): node is LeafCstNode =>
  node.hidden && isLeafCstNode(node) && Arr.contains(KINDS, node.tokenType.name);

export const commentsOf: From<AstNode, readonly SourceComment[]> = (root) =>
  pipe(
    Option.fromNullishOr(root.$cstNode),
    Option.map(tokensIn),
    Option.getOrElse((): readonly CstNode[] => []),
    Arr.filter(isComment),
    Arr.map((leaf) => ({
      line: leaf.range.start.line + FIRST,
      column: leaf.range.start.character + FIRST,
      text: leaf.text,
    })),
  );

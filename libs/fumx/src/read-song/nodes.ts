import { Array as Arr, Function as Func, Predicate } from "effect";
import { AstUtils, isCompositeCstNode } from "langium";
import type { AstNode, CstNode } from "langium";

import type { From } from "./problem.ts";

export const nodesIn = Func.memoize((root: AstNode): readonly AstNode[] => {
  const nodes: AstNode[] = [];
  const waiting = [root];
  let node = waiting.pop();
  while (Predicate.isNotUndefined(node)) {
    nodes.push(node);
    AstUtils.pushChildrenInDocumentOrder(waiting, node);
    node = waiting.pop();
  }
  return nodes;
});

export const tokensIn: From<CstNode, readonly CstNode[]> = (root) => {
  const tokens: CstNode[] = [];
  const waiting = [root];
  let token = waiting.pop();
  while (Predicate.isNotUndefined(token)) {
    tokens.push(token);
    if (isCompositeCstNode(token)) {
      for (const part of Arr.reverse(token.content)) {
        waiting.push(part);
      }
    }
    token = waiting.pop();
  }
  return tokens;
};

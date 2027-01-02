import { Function as Func, Predicate } from "effect";
import { AstUtils } from "langium";
import type { AstNode } from "langium";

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

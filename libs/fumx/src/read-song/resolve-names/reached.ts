import { Array as Arr, Option, pipe } from "effect";
import { AstUtils } from "langium";
import type { AstNode, LangiumDocument } from "langium";

import { nodesIn } from "#/read-song/nodes.ts";
import type { From } from "#/read-song/problem.ts";
import { isCall, isRef, isSong } from "#generated/langium/ast.ts";
import type { Song as SongNode } from "#generated/langium/ast.ts";

import { importedTargetsOf } from "./scope.ts";

/** @hime5 fumx.reached.documents */
type Documents = readonly LangiumDocument[];

const importedBy: From<LangiumDocument, Documents> = (document) => {
  const root = document.parseResult.value;
  if (!isSong(root)) {
    return [];
  }
  return pipe(
    importedTargetsOf(root),
    Arr.map((target) => AstUtils.getDocument(target)),
  );
};

const closureOf: From<Documents, Documents> = (found) => {
  const imported = pipe(
    found,
    Arr.flatMap((document) => importedBy(document)),
  );
  const grown = Arr.fromIterable(new Set([...found, ...imported]));
  if (grown.length === found.length) {
    return found;
  }
  return closureOf(grown);
};

const reachedFrom: From<SongNode, Documents> = (song) => closureOf([AstUtils.getDocument(song)]);

const isMisread = ({ parseResult }: LangiumDocument): boolean =>
  Arr.isReadonlyArrayNonEmpty(parseResult.lexerErrors) ||
  Arr.isReadonlyArrayNonEmpty(parseResult.parserErrors);

const isUnresolved: From<AstNode, boolean> = (node) => {
  if (isRef(node)) {
    return Option.isNone(Option.fromNullishOr(node.target.ref));
  }
  return isCall(node) && Option.isNone(Option.fromNullishOr(node.callee.ref));
};

export const reachesMisread: From<SongNode, boolean> = (song) =>
  pipe(reachedFrom(song), Arr.some(isMisread));

export const reachesUnresolved: From<SongNode, boolean> = (song) =>
  pipe(
    reachedFrom(song),
    Arr.some(({ parseResult }) => pipe(nodesIn(parseResult.value), Arr.some(isUnresolved))),
  );

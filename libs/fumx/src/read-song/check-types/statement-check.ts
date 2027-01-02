import { Array as Arr, Option, Record as Rec, pipe } from "effect";
import { AstUtils } from "langium";
import type { AstNode } from "langium";

import { problemAt } from "#/read-song/problem.ts";
import type { From, Problem } from "#/read-song/problem.ts";
import { fits, listOf, scalar, typeName, typeOfRef } from "#/read-song/script-values/index.ts";
import {
  isAssign,
  isComputed,
  isEach,
  isExpression,
  isFn,
  isFor,
  isIf,
  isLet,
  isRepeat,
  isRest,
  isReturn,
  isSounding,
  isTypeRef,
  isVelocity,
  isWhile,
} from "#generated/langium/ast.ts";
import type { Fn } from "#generated/langium/ast.ts";

import { mismatchOf, returnTypeOf } from "./check-context.ts";
import type { Context, Expected } from "./check-context.ts";

/** @hime5 fumx.statement-check.number-type */
const NUMBER_TYPE = scalar("number");

/** @hime5 fumx.statement-check.bool-type */
const BOOL_TYPE = scalar("bool");

/** @hime5 fumx.statement-check.pitch */
const PITCH = scalar("pitch");

/** @hime5 fumx.statement-check.site */
export interface Site {
  readonly context: Context;
  readonly node: AstNode;
}

const enclosingOf: From<AstNode, Option.Option<Fn>> = (node) =>
  Option.fromNullishOr(AstUtils.getContainerOfType(node, isFn));

const slotExpectedOf: From<Site, readonly Expected[]> = ({ context, node }) => {
  if ((isSounding(node) || isRest(node)) && isExpression(node.computedDuration)) {
    return [
      {
        node,
        property: "computedDuration",
        wanted: scalar("duration"),
        actual: context.typeOf(node.computedDuration),
      },
    ];
  }
  if (isVelocity(node) && isExpression(node.computed)) {
    return [
      { node, property: "computed", wanted: NUMBER_TYPE, actual: context.typeOf(node.computed) },
    ];
  }
  return [];
};

const controlExpectedOf: From<Site, readonly Expected[]> = ({ context, node }) => {
  const { typeOf } = context;
  if (isIf(node) || isWhile(node)) {
    return [{ node, property: "condition", wanted: BOOL_TYPE, actual: typeOf(node.condition) }];
  }
  if (isRepeat(node)) {
    return [{ node, property: "count", wanted: NUMBER_TYPE, actual: typeOf(node.count) }];
  }
  if (isLet(node) && isTypeRef(node.type)) {
    return [{ node, property: "value", wanted: typeOfRef(node.type), actual: typeOf(node.value) }];
  }
  return [];
};

const assignExpectedOf: From<Site, readonly Expected[]> = ({ context, node }) => {
  const { typeOf, bindingType } = context;
  if (isAssign(node)) {
    return pipe(
      Option.fromNullishOr(node.target.ref),
      Option.map((target) => ({
        node,
        property: "value",
        wanted: bindingType(target),
        actual: typeOf(node.value),
      })),
      Option.toArray,
    );
  }
  return [];
};

const returnExpectedOf: From<Site, readonly Expected[]> = ({ context, node }) => {
  const { typeOf } = context;
  if (isReturn(node)) {
    const actual = pipe(
      Option.fromNullishOr(node.value),
      Option.match({ onNone: () => scalar("none"), onSome: (value) => typeOf(value) }),
    );
    return pipe(
      enclosingOf(node),
      Option.map((fn) => ({ node, property: "value", wanted: returnTypeOf(fn), actual })),
      Option.toArray,
    );
  }
  return [];
};

const loopProblemsOf: From<Site, readonly Problem[]> = ({ context, node }) => {
  if (isFor(node) || isEach(node)) {
    const items = context.typeOf(node.items);
    if (items.kind !== "list" && items.kind !== "unknown") {
      return [problemAt(node)("items")(`${typeName(items)} は順に回せません`)];
    }
  }
  return [];
};

const shapeProblemsOf: From<Site, readonly Problem[]> = ({ context, node }) => {
  if (isReturn(node) && Option.isNone(enclosingOf(node))) {
    return [problemAt(node)("$type")("return は fn の中に書きます")];
  }
  if (isComputed(node)) {
    const value = context.typeOf(node.value);
    if (!fits(PITCH)(value) && !fits(listOf(PITCH))(value)) {
      return [
        problemAt(node)("value")(`音高か音高のリストが要るところに ${typeName(value)} があります`),
      ];
    }
  }
  return [];
};

/** @hime5 fumx.statement-check.check */
type Check = From<Site, readonly Problem[]>;

const mismatchesIn: From<From<Site, readonly Expected[]>, Check> = (expectedOf) => (site) =>
  pipe(
    expectedOf(site),
    Arr.flatMap((expected) => Option.toArray(mismatchOf(expected))),
  );

/** @hime5 fumx.statement-check.checks-by-node-type */
const CHECKS: Readonly<Record<string, readonly Check[]>> = {
  Assign: [mismatchesIn(assignExpectedOf)],
  Computed: [shapeProblemsOf],
  Each: [loopProblemsOf],
  For: [loopProblemsOf],
  If: [mismatchesIn(controlExpectedOf)],
  Let: [mismatchesIn(controlExpectedOf)],
  Repeat: [mismatchesIn(controlExpectedOf)],
  Rest: [mismatchesIn(slotExpectedOf)],
  Return: [mismatchesIn(returnExpectedOf), shapeProblemsOf],
  Sounding: [mismatchesIn(slotExpectedOf)],
  Velocity: [mismatchesIn(slotExpectedOf)],
  While: [mismatchesIn(controlExpectedOf)],
};

export const statementProblemsOf: Check = (site) =>
  pipe(
    Rec.get(CHECKS, site.node.$type),
    Option.match({
      onNone: () => [],
      onSome: (checks) =>
        pipe(
          checks,
          Arr.flatMap((check) => check(site)),
        ),
    }),
  );

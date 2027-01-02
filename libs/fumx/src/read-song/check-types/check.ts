import { Array as Arr, Match, Option, pipe } from "effect";
import type { AstNode } from "langium";

import { problemAt } from "#/read-song/problem.ts";
import type { From, Problem } from "#/read-song/problem.ts";
import {
  MEASURES,
  UNKNOWN,
  elementOf,
  listOf,
  literalValue,
  ruleOf,
  scalar,
  typeName,
  typeOfRef,
  typeOfValue,
} from "#/read-song/script-values/index.ts";
import type { Type } from "#/read-song/script-values/index.ts";
import { isBinding, isExpression, isParam } from "#generated/langium/ast.ts";
import type {
  Binary,
  Binding,
  Builtin,
  Call,
  Expression,
  Index,
  ListLiteral,
  Unary,
} from "#generated/langium/ast.ts";

import { mismatchOf, returnTypeOf } from "./check-context.ts";
import type { Context, Expected } from "./check-context.ts";
import { statementProblemsOf } from "./statement-check.ts";

/** @hime5 fumx.check.number-type */
const NUMBER_TYPE = scalar("number");

/** @hime5 fumx.check.bool-type */
const BOOL_TYPE = scalar("bool");

/** @hime5 fumx.check.list-argument */
const LIST_ARGUMENT = 0;

/** @hime5 fumx.check.one-argument */
const ONE_ARGUMENT = 1;

/** @hime5 fumx.check.item-argument */
const ITEM_ARGUMENT = 1;

/** @hime5 fumx.check.two-arguments */
const TWO_ARGUMENTS = 2;

/** @hime5 fumx.check.args-of-builtins */
const ARGS: Readonly<
  Record<Builtin["name"], { readonly counts: readonly number[]; readonly takes: string }>
> = {
  range: { counts: [ONE_ARGUMENT, TWO_ARGUMENTS], takes: "数を 1 つか 2 つ" },
  push: { counts: [TWO_ARGUMENTS], takes: "リストと足す値を" },
  len: { counts: [ONE_ARGUMENT], takes: "リストか文字列を 1 つ" },
  floor: { counts: [ONE_ARGUMENT], takes: "数を 1 つ" },
  random: { counts: [TWO_ARGUMENTS], takes: "下限と上限の数を" },
};

const expectIn: From<Context, From<Expected, void>> = (context) => (expected) => {
  Option.map(mismatchOf(expected), context.report);
};

const argsOf: From<Context, From<Builtin, readonly Type[]>> = (context) => (node) =>
  pipe(
    node.args,
    Arr.map((arg) => context.typeOf(arg)),
  );

const numbersIn: From<Context, From<Builtin, void>> = (context) => (node) => {
  for (const actual of argsOf(context)(node)) {
    expectIn(context)({ node, property: "args", wanted: NUMBER_TYPE, actual });
  }
};

const misused: From<Context, From<Builtin, Type>> = (context) => (node) =>
  context.report(problemAt(node)("name")(`${node.name} には${ARGS[node.name].takes}渡します`));

/** @hime5 fumx.check.pushed */
interface Pushed {
  readonly node: Builtin;
  readonly list: Type;
  readonly item: Type;
}

const pushedType: From<Context, From<Pushed, Type>> =
  (context) =>
  ({ node, list, item }) => {
    if (list.kind === "unknown") {
      return UNKNOWN;
    }
    if (list.kind !== "list") {
      return misused(context)(node);
    }
    expectIn(context)({ node, property: "args", wanted: list.element, actual: item });
    if (list.element.kind === "unknown") {
      return listOf(item);
    }
    return list;
  };

const pushType: From<Context, From<Builtin, Type>> = (context) => (node) => {
  const args = argsOf(context)(node);
  return Option.match(
    Option.all({ list: Arr.get(args, LIST_ARGUMENT), item: Arr.get(args, ITEM_ARGUMENT) }),
    {
      onNone: () => misused(context)(node),
      onSome: ({ list, item }) => pushedType(context)({ node, list, item }),
    },
  );
};

const lengthType: From<Context, From<Builtin, Type>> = (context) => (node) => {
  const measurable = pipe(
    argsOf(context)(node),
    Arr.every((type) => Arr.contains(["list", "string", "unknown"], type.kind)),
  );
  if (!measurable) {
    return misused(context)(node);
  }
  return NUMBER_TYPE;
};

const suppliedType: From<Context, From<Builtin, Type>> = (context) => (node) =>
  Match.value(node.name).pipe(
    Match.when("range", () => {
      numbersIn(context)(node);
      return listOf(NUMBER_TYPE);
    }),
    Match.when("push", () => pushType(context)(node)),
    Match.when("len", () => lengthType(context)(node)),
    Match.orElse(() => {
      numbersIn(context)(node);
      return NUMBER_TYPE;
    }),
  );

const builtinType: From<Context, From<Builtin, Type>> = (context) => (node) => {
  if (!Arr.contains(ARGS[node.name].counts, node.args.length)) {
    return misused(context)(node);
  }
  return suppliedType(context)(node);
};

const callType: From<Context, From<Call, Type>> = (context) => (node) =>
  pipe(
    Option.fromNullishOr(node.callee.ref),
    Option.match({
      onNone: () => UNKNOWN,
      onSome: (fn) => {
        if (fn.params.length !== node.args.length) {
          return context.report(
            problemAt(node)("args")(`${fn.name} は引数を ${String(fn.params.length)} 個とります`),
          );
        }
        for (const [param, arg] of Arr.zip(fn.params, node.args)) {
          expectIn(context)({
            node: arg,
            property: "$type",
            wanted: typeOfRef(param.type),
            actual: context.typeOf(arg),
          });
        }
        return returnTypeOf(fn);
      },
    }),
  );

const listType: From<Context, From<ListLiteral, Type>> = (context) => (node) => {
  const items = pipe(
    node.items,
    Arr.map((item) => context.typeOf(item)),
  );
  const first = pipe(
    Arr.head(items),
    Option.getOrElse(() => UNKNOWN),
  );
  for (const [item, actual] of Arr.zip(node.items, items)) {
    expectIn(context)({ node: item, property: "$type", wanted: first, actual });
  }
  return listOf(first);
};

const unaryType: From<Context, From<Unary, Type>> = (context) => (node) => {
  const operand = context.typeOf(node.operand);
  if (node.operator === "not") {
    expectIn(context)({ node, property: "operand", wanted: BOOL_TYPE, actual: operand });
    return BOOL_TYPE;
  }
  if (operand.kind !== "unknown" && !Arr.contains(["number", ...MEASURES], operand.kind)) {
    return context.report(problemAt(node)("operator")(`${typeName(operand)} に - は使えません`));
  }
  return operand;
};

const indexType: From<Context, From<Index, Type>> = (context) => (node) => {
  expectIn(context)({
    node,
    property: "index",
    wanted: NUMBER_TYPE,
    actual: context.typeOf(node.index),
  });
  const list = context.typeOf(node.list);
  if (list.kind === "unknown") {
    return UNKNOWN;
  }
  return Option.match(elementOf(list), {
    onNone: () => context.report(problemAt(node)("list")(`${typeName(list)} は番号で引けません`)),
    onSome: (element) => element,
  });
};

const binaryType: From<Context, From<Binary, Type>> = (context) => (node) => {
  const left = context.typeOf(node.left);
  const right = context.typeOf(node.right);
  if (left.kind === "unknown" || right.kind === "unknown") {
    return UNKNOWN;
  }
  return Option.match(ruleOf({ operator: node.operator, left, right }), {
    onNone: () =>
      context.report(
        problemAt(node)("operator")(
          `${typeName(left)} と ${typeName(right)} に ${node.operator} は使えません`,
        ),
      ),
    onSome: (rule) => rule.result,
  });
};

const computeType: From<Context, From<Expression, Type>> = (context) => (node) =>
  Match.value(node).pipe(
    Match.discriminatorsExhaustive("$type")({
      Literal: (literal) =>
        Option.match(literalValue(literal), {
          onNone: () => context.report(problemAt(literal)("$type")("この値は読めません")),
          onSome: (value) => typeOfValue(value),
        }),
      ListLiteral: listType(context),
      Builtin: builtinType(context),
      Call: callType(context),
      Ref: (ref) =>
        pipe(
          Option.fromNullishOr(ref.target.ref),
          Option.match({
            onNone: () => UNKNOWN,
            onSome: (binding) => context.bindingType(binding),
          }),
        ),
      Group: (group) => context.typeOf(group.inner),
      Unary: unaryType(context),
      Index: indexType(context),
      Binary: binaryType(context),
    }),
  );

const declaredType: From<Context, From<Binding, Type>> = (context) => {
  const element: From<Expression, Type> = (items) =>
    pipe(
      elementOf(context.typeOf(items)),
      Option.getOrElse(() => UNKNOWN),
    );
  return (binding) =>
    Match.value(binding).pipe(
      Match.discriminatorsExhaustive("$type")({
        Param: (param) => typeOfRef(param.type),
        Let: (node) =>
          pipe(
            Option.fromNullishOr(node.type),
            Option.match({
              onNone: () => context.typeOf(node.value),
              onSome: (type) => typeOfRef(type),
            }),
          ),
        For: (node) => element(node.items),
        Each: (node) => element(node.items),
      }),
    );
};

export const checkerFor: From<Problem[], Context> = (problems) => {
  const memo = new Map<AstNode, Type>();
  const visiting = new Set<AstNode>();
  const context: Context = {
    report: (problem) => {
      problems.push(problem);
      return UNKNOWN;
    },
    typeOf: (node) => memo.getOrInsertComputed(node, () => computeType(context)(node)),
    bindingType: (binding) => {
      if (visiting.has(binding)) {
        return UNKNOWN;
      }
      visiting.add(binding);
      const type = declaredType(context)(binding);
      visiting.delete(binding);
      return type;
    },
  };
  return context;
};

export const typeProblemsOf: From<readonly AstNode[], readonly Problem[]> = (nodes) => {
  const problems: Problem[] = [];
  const context = checkerFor(problems);
  for (const node of nodes) {
    if (isExpression(node)) {
      context.typeOf(node);
    }
    if (isBinding(node) && !isParam(node)) {
      context.bindingType(node);
    }
    problems.push(...statementProblemsOf({ context, node }));
  }
  return problems;
};

import { Array as Arr, Function as Func, Match, Option, pipe } from "effect";
import { AstUtils } from "langium";
import type { AstNode } from "langium";

import type { Compiled, From } from "#/read-song/problem.ts";
import {
  NOTHING,
  boolValue,
  literalValue,
  ruleOf,
  typeOfValue,
} from "#/read-song/script-values/index.ts";
import type { ScriptValue } from "#/read-song/script-values/index.ts";
import type {
  Binary,
  Binding,
  Call,
  Expression,
  Index,
  Literal,
  Song as SongNode,
  Statement,
  Unary,
} from "#generated/langium/ast.ts";

import { expandBar } from "./expand.ts";
import type { Env } from "./expand.ts";
import {
  DEPTH_LIMIT,
  builtinIn,
  chargeIn,
  failIn,
  freshState,
  isTopLevel,
  lengthOf,
  numberOf,
  heldValue,
  tickIn,
} from "./runtime.ts";
import type { PlayedBar, Scope } from "./runtime.ts";
import { KEEP_GOING, ran } from "./statements.ts";
import type { Machine, Signal } from "./statements.ts";

/** @hime5 fumx.evaluate.one-call */
const ONE_CALL = 1;

const lookupIn: From<Machine, From<Binding, ScriptValue>> = (machine) => (binding) => {
  const { state } = machine.scope;
  return pipe(
    heldValue(machine.scope)(binding),
    Option.getOrElse(() => {
      if (!isTopLevel(binding)) {
        return failIn(state)({ node: binding, message: `${binding.name} はまだ値がありません` });
      }
      if (state.resolving.has(binding)) {
        return failIn(state)({
          node: binding,
          message: `${binding.name} の値を決めるのに ${binding.name} の値が要ります`,
        });
      }
      state.resolving.add(binding);
      const value = machine.at([]).value(binding.value);
      state.resolving.delete(binding);
      state.globals.set(binding, value);
      return value;
    }),
  );
};

const siteOf: From<Machine, From<AstNode, Option.Option<AstNode>>> = (machine) => (node) => {
  const { site } = machine.scope.state;
  if (AstUtils.findRootNode(node) === machine.scope.home) {
    return Option.some(node);
  }
  return site;
};

type Called = Parameters<Machine["call"]>[0];

const signalOf: From<Machine, From<Called, Signal>> =
  (machine) =>
  ([fn, args, node]) => {
    const { state } = machine.scope;
    const { site } = state;
    state.depth += ONE_CALL;
    state.site = siteOf(machine)(node);
    const frame = new Map<AstNode, ScriptValue>(Arr.zip(fn.params, args));
    const signal = machine.at([frame]).run(fn.body);
    state.depth -= ONE_CALL;
    state.site = site;
    return signal;
  };

const callIn: From<Machine, From<Called, ScriptValue>> =
  (machine) =>
  ([fn, args, node]) => {
    const { state } = machine.scope;
    if (state.depth >= DEPTH_LIMIT) {
      return failIn(state)({
        node,
        message: `呼び出しの深さが上限（${String(DEPTH_LIMIT)}）を超えました`,
      });
    }
    const signal = signalOf(machine)([fn, args, node]);
    if (signal.kind === "return") {
      return signal.value;
    }
    return NOTHING;
  };

const argsIn: From<Machine, From<readonly Expression[], readonly ScriptValue[]>> =
  (machine) => (nodes) =>
    pipe(
      nodes,
      Arr.map((node) => machine.value(node)),
    );

const indexIn: From<Machine, From<Index, ScriptValue>> = (machine) => (node) => {
  const list = machine.value(node.list);
  const index = numberOf(machine.value(node.index));
  const found = pipe(
    Option.liftPredicate(index, (position) => Number.isInteger(position)),
    Option.flatMap((position) => {
      if (list.kind !== "list") {
        return Option.none();
      }
      return Arr.get(list.items, position);
    }),
  );
  return Option.getOrElse(found, () =>
    failIn(machine.scope.state)({ node, message: "リストの範囲の外を引きました" }),
  );
};

const unaryIn: From<Machine, From<Unary, ScriptValue>> = (machine) => (node) => {
  const operand = machine.value(node.operand);
  if (operand.kind === "bool") {
    return boolValue(!operand.value);
  }
  if ("value" in operand && typeof operand.value === "number") {
    return { ...operand, value: -operand.value };
  }
  return failIn(machine.scope.state)({ node, message: "- は数にだけ使えます" });
};

/** @hime5 fumx.evaluate.operands */
interface Operands {
  readonly node: Binary;
  readonly left: ScriptValue;
  readonly right: ScriptValue;
}

const combinedIn: From<Machine, From<Operands, ScriptValue>> =
  (machine) =>
  ({ node, left, right }) => {
    const { state } = machine.scope;
    if (!chargeIn(state)({ node, length: lengthOf(left) + lengthOf(right) })) {
      return NOTHING;
    }
    const fail: From<string, ScriptValue> = (message) => failIn(state)({ node, message });
    const rule = ruleOf({
      operator: node.operator,
      left: typeOfValue(left),
      right: typeOfValue(right),
    });
    return Option.match(rule, {
      onNone: () => fail(`${left.kind} と ${right.kind} に ${node.operator} は使えません`),
      onSome: ({ apply }) => {
        const outcome = apply({ left, right });
        if (outcome.ok) {
          return outcome.value;
        }
        return fail(outcome.message);
      },
    });
  };

const isSettled = (operator: Binary["operator"], left: ScriptValue): boolean =>
  left.kind === "bool" &&
  ((operator === "and" && !left.value) || (operator === "or" && left.value));

const binaryIn: From<Machine, From<Binary, ScriptValue>> = (machine) => (node) => {
  const left = machine.value(node.left);
  if (isSettled(node.operator, left)) {
    return left;
  }
  return combinedIn(machine)({ node, left, right: machine.value(node.right) });
};

const refIn: From<Machine, From<Option.Option<Binding>, ScriptValue>> = (machine) => (target) =>
  Option.match(target, { onNone: () => NOTHING, onSome: (binding) => lookupIn(machine)(binding) });

const callValueIn: From<Machine, From<Call, ScriptValue>> = (machine) => (call) => {
  const args = argsIn(machine)(call.args);
  return Option.match(Option.fromNullishOr(call.callee.ref), {
    onNone: () => NOTHING,
    onSome: (fn) => machine.call([fn, args, call]),
  });
};

const literalIn: From<Machine, From<Literal, ScriptValue>> = (machine) => (node) =>
  Option.getOrElse(literalValue(node), () =>
    failIn(machine.scope.state)({ node, message: "この値は読めません" }),
  );

const computed: From<Expression, From<Machine, ScriptValue>> = Match.type<Expression>().pipe(
  Match.withReturnType<From<Machine, ScriptValue>>(),
  Match.discriminatorsExhaustive("$type")({
    Literal: Func.flip(literalIn),
    ListLiteral: (list) => (machine) => ({ kind: "list", items: argsIn(machine)(list.items) }),
    Group: (group) => (machine) => machine.value(group.inner),
    Ref: (ref) => (machine) => refIn(machine)(Option.fromNullishOr(ref.target.ref)),
    Call: Func.flip(callValueIn),
    Builtin: (builtin) => (machine) =>
      builtinIn(machine.scope.state)([builtin, argsIn(machine)(builtin.args)]),
    Index: Func.flip(indexIn),
    Unary: Func.flip(unaryIn),
    Binary: Func.flip(binaryIn),
  }),
);

const valueIn: From<Machine, From<Expression, ScriptValue>> = (machine) => (node) => {
  if (!tickIn(machine.scope.state)(node)) {
    return NOTHING;
  }
  return computed(node)(machine);
};

const envOf: From<Machine, Env> = (machine) => ({
  value: machine.value,
  with: ([binding, value]) =>
    envOf(machine.inner(new Map<AstNode, ScriptValue>([[binding, value]]))),
  tick: tickIn(machine.scope.state),
  fail: ({ node, message }): void => {
    failIn(machine.scope.state)({ node, message });
  },
});

const runIn: From<Machine, From<readonly Statement[], Signal>> = (machine) => (statements) => {
  for (const node of statements) {
    if (!tickIn(machine.scope.state)(node)) {
      return KEEP_GOING;
    }
    const signal = ran(node)(machine);
    if (signal.kind === "return") {
      return signal;
    }
  }
  return KEEP_GOING;
};

const machineOf: From<Scope, Machine> = (scope) => {
  const machine: Machine = {
    scope,
    value: (node) => valueIn(machine)(node),
    call: (call) => callIn(machine)(call),
    expand: (bar) => expandBar(envOf(machine))(bar),
    inner: (frame) => machineOf({ ...scope, frames: [...scope.frames, frame] }),
    at: (frames) => machineOf({ ...scope, frames }),
    run: (statements) => runIn(machine)(statements),
  };
  return machine;
};

export const runSong: From<SongNode, Compiled<readonly PlayedBar[]>> = (song) => {
  const state = freshState();
  machineOf({ state, home: song, frames: [] }).run(song.body);
  return { value: state.bars, problems: state.problems };
};

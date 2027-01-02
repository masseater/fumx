import { Array as Arr, Function as Func, Match, Option, pipe } from "effect";
import { AstUtils } from "langium";
import type { AstNode } from "langium";

import type { From } from "#/read-song/problem.ts";
import { NOTHING } from "#/read-song/script-values/index.ts";
import type { ScriptValue } from "#/read-song/script-values/index.ts";
import type {
  Assign,
  Bar,
  Binding,
  CallStatement,
  Expression,
  Fn,
  For,
  If,
  Let,
  Repeat,
  Return,
  Statement,
  While,
} from "#generated/langium/ast.ts";

import { declareIn, failIn, heldValue, holderOf, isTopLevel, numberOf, tickIn } from "./runtime.ts";
import type { Frames, Scope } from "./runtime.ts";

/** @hime5 fumx.statements.no-passes */
const NO_PASSES = 0;

/** @hime5 fumx.statements.one-pass */
const ONE_PASS = 1;

/** @hime5 fumx.statements.signal */
export type Signal =
  | { readonly kind: "next" }
  | { readonly kind: "return"; readonly value: ScriptValue };

/** @hime5 fumx.statements.machine */
export interface Machine {
  readonly scope: Scope;
  readonly value: From<Expression, ScriptValue>;
  readonly call: From<readonly [Fn, readonly ScriptValue[], AstNode], ScriptValue>;
  readonly expand: From<Bar, Bar>;
  readonly inner: From<Map<AstNode, ScriptValue>, Machine>;
  readonly at: From<Frames, Machine>;
  readonly run: From<readonly Statement[], Signal>;
}

/** @hime5 fumx.statements.keep-going */
export const KEEP_GOING: Signal = { kind: "next" };

/** @hime5 fumx.statements.frame */
type Frame = Map<AstNode, ScriptValue>;

/** @hime5 fumx.statements.loop */
type Loop = For | Repeat | While;

const passIn: From<Machine, From<readonly [Loop, Frame], Option.Option<Signal>>> =
  (machine) =>
  ([loop, frame]) => {
    if (!tickIn(machine.scope.state)(loop)) {
      return Option.some(KEEP_GOING);
    }
    const signal = machine.inner(frame).run(loop.body);
    if (signal.kind === "return" || machine.scope.state.halted) {
      return Option.some(signal);
    }
    return Option.none();
  };

const holdsIn: From<Machine, From<Expression, boolean>> = (machine) => (condition) => {
  const holds = machine.value(condition);
  return !machine.scope.state.halted && holds.kind === "bool" && holds.value;
};

const whileIn: From<Machine, From<While, Signal>> = (machine) => (loop) => {
  while (holdsIn(machine)(loop.condition)) {
    const stopped = passIn(machine)([loop, new Map()]);
    if (Option.isSome(stopped)) {
      return stopped.value;
    }
  }
  return KEEP_GOING;
};

const ifIn: From<Machine, From<If, Signal>> = (machine) => (node) => {
  if (holdsIn(machine)(node.condition)) {
    return machine.inner(new Map()).run(node.then);
  }
  return Option.match(Option.fromNullishOr(node.otherwise), {
    onNone: () => machine.inner(new Map()).run(node.else),
    onSome: (otherwise) => ifIn(machine)(otherwise),
  });
};

const assignIn: From<Machine, From<readonly [Binding, ScriptValue], void>> =
  (machine) =>
  ([binding, value]) => {
    Option.match(holderOf(machine.scope)(binding), {
      onNone: () => {
        if (isTopLevel(binding)) {
          machine.scope.state.globals.set(binding, value);
          return;
        }
        failIn(machine.scope.state)({ node: binding, message: "この名前には代入できません" });
      },
      onSome: (holder) => {
        holder.set(binding, value);
      },
    });
  };

const countedIn: From<Machine, From<Expression, Option.Option<number>>> = (machine) => (node) => {
  const count = numberOf(machine.value(node));
  if (Number.isInteger(count) && count >= NO_PASSES) {
    return Option.some(count);
  }
  failIn(machine.scope.state)({ node, message: "repeat には 0 以上の整数を渡します" });
  return Option.none();
};

const forIn: From<Machine, From<For, Signal>> = (machine) => (loop) => {
  const items = machine.value(loop.items);
  if (items.kind !== "list") {
    failIn(machine.scope.state)({ node: loop, message: "for にはリストを渡します" });
    return KEEP_GOING;
  }
  for (const item of items.items) {
    const stopped = passIn(machine)([loop, new Map([[loop, item]])]);
    if (Option.isSome(stopped)) {
      return stopped.value;
    }
  }
  return KEEP_GOING;
};

const repeatIn: From<Machine, From<Repeat, Signal>> = (machine) => (repeat) => {
  const count = Option.getOrElse(countedIn(machine)(repeat.count), () => NO_PASSES);
  for (let pass = NO_PASSES; pass < count; pass += ONE_PASS) {
    const stopped = passIn(machine)([repeat, new Map()]);
    if (Option.isSome(stopped)) {
      return stopped.value;
    }
  }
  return KEEP_GOING;
};

const letIn: From<Machine, From<Let, Signal>> = (machine) => (binding) => {
  if (!isTopLevel(binding) || Option.isNone(heldValue(machine.scope)(binding))) {
    declareIn(machine.scope)([binding, machine.value(binding.value)]);
  }
  return KEEP_GOING;
};

const barIn: From<Machine, From<Bar, Signal>> = (machine) => (bar) => {
  const { state, home } = machine.scope;
  const site = pipe(
    state.site,
    Option.filter(() => AstUtils.findRootNode(bar) !== home),
  );
  state.bars.push({ bar: machine.expand(bar), site });
  return KEEP_GOING;
};

const assignmentIn: From<Machine, From<Assign, Signal>> = (machine) => (assign) => {
  Option.match(Option.fromNullishOr(assign.target.ref), {
    onNone: () => NOTHING,
    onSome: (target) => {
      assignIn(machine)([target, machine.value(assign.value)]);
    },
  });
  return KEEP_GOING;
};

const callStatementIn: From<Machine, From<CallStatement, Signal>> = (machine) => (call) => {
  const args = pipe(
    call.args,
    Arr.map((arg) => machine.value(arg)),
  );
  Option.match(Option.fromNullishOr(call.callee.ref), {
    onNone: () => NOTHING,
    onSome: (fn) => machine.call([fn, args, call]),
  });
  return KEEP_GOING;
};

const returnIn: From<Machine, From<Return, Signal>> = (machine) => (back) => ({
  kind: "return",
  value: Option.match(Option.fromNullishOr(back.value), {
    onNone: () => NOTHING,
    onSome: (value) => machine.value(value),
  }),
});

export const ran: From<Statement, From<Machine, Signal>> = Match.type<Statement>().pipe(
  Match.withReturnType<From<Machine, Signal>>(),
  Match.discriminatorsExhaustive("$type")({
    Bar: Func.flip(barIn),
    Fn: () => () => KEEP_GOING,
    Let: Func.flip(letIn),
    Assign: Func.flip(assignmentIn),
    CallStatement: Func.flip(callStatementIn),
    Return: Func.flip(returnIn),
    If: Func.flip(ifIn),
    For: Func.flip(forIn),
    Repeat: Func.flip(repeatIn),
    While: Func.flip(whileIn),
  }),
);

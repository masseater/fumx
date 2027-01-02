import { Array as Arr, Match, Option, pipe } from "effect";
import type { Predicate } from "effect";
import type { AstNode } from "langium";

import { problemAt } from "#/read-song/problem.ts";
import type { From, Problem } from "#/read-song/problem.ts";
import { NOTHING, numberValue } from "#/read-song/script-values/index.ts";
import type { ScriptValue } from "#/read-song/script-values/index.ts";
import { isLet, isSong } from "#generated/langium/ast.ts";
import type { Bar, Binding, Builtin, Let } from "#generated/langium/ast.ts";

/** @hime5 fumx.runtime.step-limit */
export const STEP_LIMIT = 1_000_000;

/** @hime5 fumx.runtime.length-limit */
const LENGTH_LIMIT = 100_000;

/** @hime5 fumx.runtime.items-per-step */
const ITEMS_PER_STEP = 100;

/** @hime5 fumx.runtime.depth-limit */
export const DEPTH_LIMIT = 256;

/** @hime5 fumx.runtime.seed */
const SEED = 20_260_916;

/** @hime5 fumx.runtime.multiplier */
const MULTIPLIER = 48_271;

/** @hime5 fumx.runtime.modulus */
const MODULUS = 2_147_483_647;

/** @hime5 fumx.runtime.nothing-used */
const NOTHING_USED = 0;

/** @hime5 fumx.runtime.range-start */
const RANGE_START = 0;

/** @hime5 fumx.runtime.no-items */
const NO_ITEMS = 0;

/** @hime5 fumx.runtime.first-argument */
const FIRST_ARGUMENT = 0;

/** @hime5 fumx.runtime.one-step */
const ONE_STEP = 1;

/** @hime5 fumx.runtime.second-argument */
const SECOND_ARGUMENT = 1;

/** @hime5 fumx.runtime.lowest-seed */
const LOWEST_SEED = 1;

/** @hime5 fumx.runtime.lone-argument */
const LONE_ARGUMENT = 1;

/** @hime5 fumx.runtime.played-bar */
export interface PlayedBar {
  readonly bar: Bar;
  readonly site: Option.Option<AstNode>;
}

/** @hime5 fumx.runtime.state */
export interface State {
  steps: number;
  depth: number;
  halted: boolean;
  seed: number;
  readonly problems: Problem[];
  readonly bars: PlayedBar[];
  readonly globals: Map<AstNode, ScriptValue>;
  readonly resolving: Set<AstNode>;
  site: Option.Option<AstNode>;
}

/** @hime5 fumx.runtime.frames */
export type Frames = readonly Map<AstNode, ScriptValue>[];

/** @hime5 fumx.runtime.scope */
export interface Scope {
  readonly state: State;
  readonly home: AstNode;
  readonly frames: Frames;
}

/** @hime5 fumx.runtime.fault */
export interface Fault {
  readonly node: AstNode;
  readonly message: string;
}

/** @hime5 fumx.runtime.charge */
interface Charge {
  readonly node: AstNode;
  readonly length: number;
}

export const freshState = (): State => ({
  steps: NOTHING_USED,
  depth: NOTHING_USED,
  halted: false,
  seed: SEED,
  problems: [],
  bars: [],
  globals: new Map(),
  resolving: new Set(),
  site: Option.none(),
});

export const failIn: From<State, From<Fault, ScriptValue>> =
  (state) =>
  ({ node, message }) => {
    if (!state.halted) {
      state.problems.push(problemAt(node)("$type")(message));
    }
    state.halted = true;
    return NOTHING;
  };

export const chargeIn: From<State, From<Charge, boolean>> =
  (state) =>
  ({ node, length }) => {
    state.steps += ONE_STEP + Math.floor(length / ITEMS_PER_STEP);
    if (length > LENGTH_LIMIT) {
      failIn(state)({
        node,
        message: `リストや文字列が長すぎます。長さの上限は ${String(LENGTH_LIMIT)} です`,
      });
    }
    if (state.steps > STEP_LIMIT) {
      failIn(state)({
        node,
        message: `評価が手数の上限（${String(STEP_LIMIT)}）を超えました。止まらない繰り返しか再帰がないか確かめてください`,
      });
    }
    return !state.halted;
  };

export const tickIn: From<State, From<AstNode, boolean>> = (state) => (node) =>
  chargeIn(state)({ node, length: NO_ITEMS });

const nextRandom: From<State, number> = (state) => {
  state.seed = (state.seed * MULTIPLIER) % MODULUS;
  return (state.seed - LOWEST_SEED) / (MODULUS - LOWEST_SEED);
};

export const isTopLevel: Predicate.Refinement<AstNode, Let> = (node): node is Let =>
  isLet(node) && isSong(node.$container);

const frameHolding: From<Frames, From<Binding, Option.Option<Map<AstNode, ScriptValue>>>> =
  (frames) => (binding) =>
    pipe(
      frames,
      Arr.findLast((frame) => frame.has(binding)),
    );

export const holderOf: From<Scope, From<Binding, Option.Option<Map<AstNode, ScriptValue>>>> =
  (scope) => (binding) =>
    pipe(
      frameHolding(scope.frames)(binding),
      Option.orElse(() =>
        Option.liftPredicate(scope.state.globals, (globals) => globals.has(binding)),
      ),
    );

export const heldValue: From<Scope, From<Binding, Option.Option<ScriptValue>>> =
  (scope) => (binding) =>
    pipe(
      holderOf(scope)(binding),
      Option.flatMap((holder) => Option.fromNullishOr(holder.get(binding))),
    );

export const declareIn: From<Scope, From<readonly [Binding, ScriptValue], void>> =
  (scope) =>
  ([binding, value]) => {
    Option.getOrElse(Arr.last(scope.frames), () => scope.state.globals).set(binding, value);
  };

export const countUp: From<readonly [number, number], readonly number[]> = ([from, to]) => {
  const items: number[] = [];
  for (let current = from; current < to; current += ONE_STEP) {
    items.push(current);
  }
  return items;
};

export const numberOf: From<ScriptValue, number> = (value) => {
  if (value.kind === "number") {
    return value.value;
  }
  return Number.NaN;
};

const at: From<readonly ScriptValue[], From<number, ScriptValue>> = (args) => (index) =>
  pipe(
    Arr.get(args, index),
    Option.getOrElse(() => NOTHING),
  );

const boundsOf: From<readonly ScriptValue[], readonly [number, number]> = (args) => {
  const first = numberOf(at(args)(FIRST_ARGUMENT));
  if (args.length === LONE_ARGUMENT) {
    return [RANGE_START, first];
  }
  return [first, numberOf(at(args)(SECOND_ARGUMENT))];
};

const rangeOf: From<State, From<readonly [Builtin, readonly ScriptValue[]], ScriptValue>> =
  (state) =>
  ([node, args]) => {
    const bounds = boundsOf(args);
    const whole = pipe(
      bounds,
      Arr.every((bound) => Number.isInteger(bound)),
    );
    if (!whole) {
      return failIn(state)({ node, message: "range には整数を渡します" });
    }
    const [from, to] = bounds;
    if (!chargeIn(state)({ node, length: to - from })) {
      return NOTHING;
    }
    return {
      kind: "list",
      items: pipe(
        countUp(bounds),
        Arr.map((item) => numberValue(item)),
      ),
    };
  };

export const lengthOf: From<ScriptValue, number> = (value) => {
  if (value.kind === "list") {
    return value.items.length;
  }
  if (value.kind === "string") {
    return value.value.length;
  }
  return NO_ITEMS;
};

const pushedIn: From<State, From<readonly [Builtin, readonly ScriptValue[]], ScriptValue>> =
  (state) =>
  ([node, args]) => {
    const list = at(args)(FIRST_ARGUMENT);
    if (list.kind !== "list" || !chargeIn(state)({ node, length: list.items.length })) {
      return list;
    }
    return { kind: "list", items: Arr.append(list.items, at(args)(SECOND_ARGUMENT)) };
  };

export const builtinIn: From<
  State,
  From<readonly [Builtin, readonly ScriptValue[]], ScriptValue>
> =
  (state) =>
  ([node, args]) =>
    Match.value(node.name).pipe(
      Match.when("range", () => rangeOf(state)([node, args])),
      Match.when("len", () => numberValue(lengthOf(at(args)(FIRST_ARGUMENT)))),
      Match.when("push", () => pushedIn(state)([node, args])),
      Match.when("floor", () => {
        const amount = numberOf(at(args)(FIRST_ARGUMENT));
        return numberValue(Math.floor(amount));
      }),
      Match.orElse(() => {
        const low = numberOf(at(args)(FIRST_ARGUMENT));
        const high = numberOf(at(args)(SECOND_ARGUMENT));
        return numberValue(low + nextRandom(state) * (high - low));
      }),
    );

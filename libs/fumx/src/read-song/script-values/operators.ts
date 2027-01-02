import { Array as Arr, Match, Option, pipe } from "effect";

import type { From } from "#/read-song/problem.ts";
import type { Binary } from "#generated/langium/ast.ts";

import { MEASURE, MEASURES } from "./measures.ts";
import { fits, scalar } from "./types.ts";
import type { Scalar, Type } from "./types.ts";
import { sameValue } from "./value-text.ts";
import { boolValue, numberValue } from "./values.ts";
import type { ScriptValue } from "./values.ts";

/** @hime5 fumx.operators.cents */
const CENTS = 100;

/** @hime5 fumx.operators.no-ticks */
const NO_TICKS = 0;

export type Operator = Binary["operator"];

/** @hime5 fumx.operators.outcome */
export type Outcome =
  | { readonly ok: true; readonly value: ScriptValue }
  | { readonly ok: false; readonly message: string };

/** @hime5 fumx.operators.operand-pair */
export interface OperandPair {
  readonly left: ScriptValue;
  readonly right: ScriptValue;
}

/** @hime5 fumx.operators.rule */
export interface Rule {
  readonly result: Type;
  readonly apply: From<OperandPair, Outcome>;
}

/** @hime5 fumx.operators.operands */
export interface Operands {
  readonly operator: Operator;
  readonly left: Type;
  readonly right: Type;
}

const ok: From<ScriptValue, Outcome> = (value) => ({ ok: true, value });

const amountOf: From<ScriptValue, number> = Match.type<ScriptValue>().pipe(
  Match.discriminators("kind")({
    duration: (duration) => duration.ticks,
    pitch: (pitch) => pitch.midi + pitch.cents / CENTS,
  }),
  Match.when({ value: Match.number }, (amount) => amount.value),
  Match.orElse(() => Number.NaN),
);

/** @hime5 fumx.operators.arithmetic */
const ARITHMETIC: Readonly<Record<string, From<readonly [number, number], number>>> = {
  "+": ([left, right]) => left + right,
  "-": ([left, right]) => left - right,
  "*": ([left, right]) => left * right,
  "/": ([left, right]) => left / right,
  mod: ([left, right]) => left % right,
};

/** @hime5 fumx.operators.compare */
const COMPARE: Readonly<Record<string, From<readonly [number, number], boolean>>> = {
  "<": ([left, right]) => left < right,
  "<=": ([left, right]) => left <= right,
  ">": ([left, right]) => left > right,
  ">=": ([left, right]) => left >= right,
};

const durationMade: From<number, Outcome> = (ticks) => {
  if (!Number.isInteger(ticks) || ticks <= NO_TICKS) {
    return { ok: false, message: "音価が正の長さになりません" };
  }
  return ok({ kind: "duration", ticks });
};

const pitchMade: From<number, Outcome> = (amount) => {
  const midi = Math.round(amount);
  return ok({ kind: "pitch", midi, cents: Math.round((amount - midi) * CENTS) });
};

const makerOf: From<Scalar, From<number, Outcome>> = Match.type<Scalar>().pipe(
  Match.withReturnType<From<number, Outcome>>(),
  Match.when("duration", () => durationMade),
  Match.when("pitch", () => pitchMade),
  Match.when(
    (name): name is (typeof MEASURES)[number] => Arr.contains(MEASURES, name),
    (measure) => (amount) => ok({ kind: measure, value: amount }),
  ),
  Match.orElse(() => (amount) => ok(numberValue(amount))),
);

const made: From<Scalar, From<number, Outcome>> = (kind) => (amount) => {
  if (!Number.isFinite(amount)) {
    return { ok: false, message: "計算の結果が数になりません" };
  }
  return makerOf(kind)(amount);
};

const numeric: From<Operator, From<Scalar, From<OperandPair, Outcome>>> =
  (operator) =>
  (kind) =>
  ({ left, right }) =>
    pipe(
      Option.fromNullishOr(ARITHMETIC[operator]),
      Option.match({
        onNone: () => ({ ok: false, message: `${operator} は数に使えません` }),
        onSome: (compute) => made(kind)(compute([amountOf(left), amountOf(right)])),
      }),
    );

/** @hime5 fumx.operators.countable */
const COUNTABLE: readonly string[] = ["number", ...MEASURES, "duration"];

/** @hime5 fumx.operators.ordered */
const ORDERED: readonly string[] = [...COUNTABLE, "pitch"];

const scalarOf: From<Type, Option.Option<Scalar>> = (type) => {
  if (type.kind === "list" || type.kind === "unknown") {
    return Option.none();
  }
  return Option.some(type.kind);
};

const boolRule = (holds: From<OperandPair, boolean>): Rule => ({
  result: scalar("bool"),
  apply: (pair) => ok(boolValue(holds(pair))),
});

const ruled: From<Scalar, From<Operator, Rule>> = (kind) => (operator) => ({
  result: scalar(kind),
  apply: numeric(operator)(kind),
});

const additiveRule: From<Operands, Option.Option<Rule>> = ({ operator, left, right }) => {
  if (operator !== "+" && operator !== "-") {
    return Option.none();
  }
  if (left.kind === "pitch" && right.kind === MEASURE.semitones) {
    return Option.some(ruled("pitch")(operator));
  }
  if (operator === "-" && left.kind === "pitch" && right.kind === "pitch") {
    return Option.some(ruled(MEASURE.semitones)(operator));
  }
  return pipe(
    scalarOf(left),
    Option.filter((kind) => kind === right.kind && Arr.contains(COUNTABLE, kind)),
    Option.map((kind) => ruled(kind)(operator)),
  );
};

const scalingRule: From<Operands, Option.Option<Rule>> = ({ operator, left, right }) => {
  if (operator === "*" && left.kind === "number") {
    return pipe(
      scalarOf(right),
      Option.filter((kind) => Arr.contains(COUNTABLE, kind)),
      Option.map((kind) => ruled(kind)(operator)),
    );
  }
  if (operator !== "*" && operator !== "/" && operator !== "mod") {
    return Option.none();
  }
  const counted = pipe(
    scalarOf(left),
    Option.filter((kind) => Arr.contains(COUNTABLE, kind)),
  );
  if (right.kind === "number") {
    return pipe(
      counted,
      Option.map((kind) => ruled(kind)(operator)),
    );
  }
  return pipe(
    counted,
    Option.filter((kind) => operator === "/" && kind === right.kind),
    Option.map(() => ruled("number")(operator)),
  );
};

const joinedValue: From<OperandPair, Outcome> = ({ left, right }) => {
  if (left.kind === "string" && right.kind === "string") {
    return ok({ kind: "string", value: `${left.value}${right.value}` });
  }
  if (left.kind === "list" && right.kind === "list") {
    return ok({ kind: "list", items: Arr.appendAll(left.items, right.items) });
  }
  return { ok: false, message: "つなげられない値です" };
};

const joinRule: From<Operands, Option.Option<Rule>> = ({ operator, left, right }) => {
  const joinable =
    (left.kind === "string" && right.kind === "string") ||
    (left.kind === "list" && right.kind === "list" && fits(left)(right));
  if (operator !== "+" || !joinable) {
    return Option.none();
  }
  return Option.some({ result: left, apply: joinedValue });
};

const equalityRule: From<Operands, Option.Option<Rule>> = ({ operator, left, right }) => {
  if ((operator !== "==" && operator !== "!=") || !fits(left)(right)) {
    return Option.none();
  }
  const wanted = operator === "==";
  return Option.some(
    boolRule(({ left: first, right: second }) => sameValue(first)(second) === wanted),
  );
};

const orderRule: From<Operands, Option.Option<Rule>> = ({ operator, left, right }) =>
  pipe(
    Option.fromNullishOr(COMPARE[operator]),
    Option.filter(() => left.kind === right.kind && Arr.contains(ORDERED, left.kind)),
    Option.map((compare) =>
      boolRule(({ left: first, right: second }) => compare([amountOf(first), amountOf(second)])),
    ),
  );

const truthOf: From<ScriptValue, boolean> = (value) => value.kind === "bool" && value.value;

const logicRule: From<Operands, Option.Option<Rule>> = ({ operator, left, right }) => {
  if ((operator !== "and" && operator !== "or") || left.kind !== "bool" || right.kind !== "bool") {
    return Option.none();
  }
  const both = operator === "and";
  return Option.some(
    boolRule(({ left: first, right: second }) => {
      if (both) {
        return truthOf(first) && truthOf(second);
      }
      return truthOf(first) || truthOf(second);
    }),
  );
};

/** @hime5 fumx.operators.rules-by-operator */
const RULES: Readonly<Record<Operator, readonly From<Operands, Option.Option<Rule>>[]>> = {
  "+": [additiveRule, joinRule],
  "-": [additiveRule],
  "*": [scalingRule],
  "/": [scalingRule],
  mod: [scalingRule],
  "==": [equalityRule],
  "!=": [equalityRule],
  "<": [orderRule],
  "<=": [orderRule],
  ">": [orderRule],
  ">=": [orderRule],
  and: [logicRule],
  or: [logicRule],
};

export const ruleOf: From<Operands, Option.Option<Rule>> = (operands) =>
  pipe(
    RULES[operands.operator],
    Arr.findFirst((rule) => rule(operands)),
  );

export const elementOf: From<Type, Option.Option<Type>> = (type) => {
  if (type.kind === "list") {
    return Option.some(type.element);
  }
  return Option.none();
};

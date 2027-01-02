import { groupsOf } from "@r_masseater/quinvaro";
import {
  Array as Arr,
  Number as Num,
  Option,
  Predicate,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import type { AstNode } from "langium";

import { problemAt } from "#/read-song/problem.ts";
import type { From, Problem } from "#/read-song/problem.ts";
import { ratioOf } from "#/read-song/units.ts";
import { ticksOf } from "#/ticks.ts";

/** @hime5 fumx.limits.lowest-allowed */
const LOWEST_ALLOWED = 0;

/** @hime5 fumx.limits.full-percent */
const FULL = 100;

/** @hime5 fumx.limits.limit */
interface Limit {
  readonly holds: From<number, boolean>;
  readonly rule: string;
}

/** @hime5 fumx.limits.positive */
const POSITIVE: Limit = {
  holds: (amount) => amount > LOWEST_ALLOWED,
  rule: "0 より大きい値を書きます",
};

/** @hime5 fumx.limits.not-negative */
const NOT_NEGATIVE: Limit = {
  holds: (amount) => amount >= LOWEST_ALLOWED,
  rule: "0 以上の値を書きます",
};

/** @hime5 fumx.limits.counted */
const COUNTED: Limit = {
  holds: (amount) => Number.isInteger(amount) && amount > LOWEST_ALLOWED,
  rule: "1 以上の整数を書きます",
};

/** @hime5 fumx.limits.whole */
const WHOLE: Limit = { holds: (amount) => Number.isInteger(amount), rule: "整数を書きます" };

/** @hime5 fumx.limits.share */
const SHARE: Limit = {
  holds: Num.between({ minimum: LOWEST_ALLOWED, maximum: FULL }),
  rule: "0% から 100% で書きます",
};

/** @hime5 fumx.limits.side */
const SIDE: Limit = {
  holds: (amount) => Math.abs(amount) <= FULL,
  rule: "-100% から 100% で書きます",
};

/** @hime5 fumx.limits.limits-by-node-type */
const LIMITS: Readonly<Record<string, Readonly<Record<string, Limit>>>> = {
  Attack: { time: NOT_NEGATIVE },
  BendPoint: { at: NOT_NEGATIVE },
  Bus: { pan: SIDE },
  Automation: { span: POSITIVE },
  Chorus: { depth: NOT_NEGATIVE, rate: POSITIVE, mix: SHARE, base: NOT_NEGATIVE },
  Comp: { ratio: POSITIVE, attack: NOT_NEGATIVE, release: NOT_NEGATIVE },
  ControlHold: { duration: POSITIVE },
  Decay: { time: NOT_NEGATIVE },
  Delay: {
    beats: POSITIVE,
    time: POSITIVE,
    feedback: NOT_NEGATIVE,
    lowpass: POSITIVE,
    highpass: POSITIVE,
    pingpong: SHARE,
  },
  Duck: { hold: NOT_NEGATIVE, release: NOT_NEGATIVE },
  DuckDepth: { amount: SHARE },
  Every: { slice: POSITIVE, count: COUNTED },
  Fade: { time: NOT_NEGATIVE },
  Groove: { grid: POSITIVE, amount: SHARE },
  Highpass: { frequency: POSITIVE, resonance: POSITIVE },
  Length: { time: NOT_NEGATIVE },
  Limit: { lookahead: NOT_NEGATIVE, release: NOT_NEGATIVE },
  Lowpass: { frequency: POSITIVE, target: POSITIVE, resonance: POSITIVE },
  Master: { tail: NOT_NEGATIVE },
  Meter: { signature: POSITIVE, groups: COUNTED },
  Offset: { time: NOT_NEGATIVE },
  Pan: { amount: SIDE },
  Phaser: { rate: POSITIVE, low: POSITIVE, high: POSITIVE, feedback: SHARE, mix: SHARE },
  Rate: { amount: POSITIVE },
  Release: { time: NOT_NEGATIVE },
  Reverb: { predelay: NOT_NEGATIVE, mix: SHARE },
  Reverse: { from: NOT_NEGATIVE },
  Sample: { count: COUNTED },
  Send: { amount: NOT_NEGATIVE },
  Slice: { index: WHOLE },
  Tempo: { bpm: POSITIVE, target: POSITIVE, span: POSITIVE },
  TempoStep: { bpm: POSITIVE, target: POSITIVE, duration: POSITIVE },
  Track: { pan: SIDE },
  Tremolo: { rate: POSITIVE, depth: SHARE },
  Width: { amount: NOT_NEGATIVE, monoBelow: POSITIVE },
};

/** @hime5 fumx.limits.leading-number */
const LEADING_NUMBER = /^x?(?<amount>[+-]?\d+(?:\.\d+)?)/u;

const ratioAmountOf: From<string, Option.Option<number>> = (text) =>
  pipe(
    ratioOf(text),
    Option.map(({ left, right }) => Math.min(left, right)),
  );

const leadingNumberOf: From<string, Option.Option<number>> = (text) =>
  pipe(
    groupsOf(LEADING_NUMBER)(text),
    Option.flatMap(({ amount }) => Option.fromNullishOr(amount)),
    Option.map(Number),
  );

const amountOf: From<string, number> = (text) => {
  if (Str.includes("/")(text)) {
    return Option.getOrElse(ticksOf(text), () => Number.NaN);
  }
  return pipe(
    ratioAmountOf(text),
    Option.orElse(() => leadingNumberOf(text)),
    Option.getOrElse(() => Number.NaN),
  );
};

const brokenIn: From<Limit, From<unknown, boolean>> = (limit) => (value) => {
  if (Predicate.isNumber(value)) {
    return !limit.holds(value);
  }
  if (!Predicate.isString(value)) {
    return false;
  }
  const amount = amountOf(value);
  return !Number.isNaN(amount) && !limit.holds(amount);
};

const valuesAt: From<AstNode, From<string, readonly unknown[]>> = (node) => (property) => {
  if (!Predicate.hasProperty(node, property)) {
    return [];
  }
  return Arr.ensure(node[property]);
};

const problemsAt: From<AstNode, readonly Problem[]> = (node) =>
  pipe(
    Rec.get(LIMITS, node.$type),
    Option.match({ onNone: () => [], onSome: (limits) => Rec.toEntries(limits) }),
    Arr.flatMap(([property, limit]) =>
      pipe(
        valuesAt(node)(property),
        Arr.filter(brokenIn(limit)),
        Arr.map((value) =>
          problemAt(node)(property)(`${String(value)} は使えません。${limit.rule}`),
        ),
      ),
    ),
  );

export const limitProblemsOf: From<readonly AstNode[], readonly Problem[]> = (nodes) =>
  pipe(
    nodes,
    Arr.filter((node) => Rec.has(LIMITS, node.$type)),
    Arr.flatMap(problemsAt),
  );

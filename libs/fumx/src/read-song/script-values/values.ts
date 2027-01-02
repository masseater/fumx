import { Array as Arr, Option, Predicate, pipe } from "effect";

import type { From } from "#/read-song/problem.ts";
import {
  decibelsOf,
  hertzOf,
  millisecondsOf,
  percentOf,
  pitchOf,
  semitonesOf,
} from "#/read-song/units.ts";
import { ticksOf } from "#/ticks.ts";
import type { Literal } from "#generated/langium/ast.ts";

import { MEASURE } from "./measures.ts";
import type { MEASURES } from "./measures.ts";

export type Measure = (typeof MEASURES)[number];

/** @hime5 fumx.values.script-value */
export type ScriptValue =
  | { readonly kind: "number"; readonly value: number }
  | { readonly [Kind in Measure]: { readonly kind: Kind; readonly value: number } }[Measure]
  | { readonly kind: "pitch"; readonly midi: number; readonly cents: number }
  | { readonly kind: "duration"; readonly ticks: number }
  | { readonly kind: "string"; readonly value: string }
  | { readonly kind: "bool"; readonly value: boolean }
  | { readonly kind: "list"; readonly items: readonly ScriptValue[] }
  | { readonly kind: "none" };

/** @hime5 fumx.values.nothing */
export const NOTHING: ScriptValue = { kind: "none" };

export const numberValue: From<number, ScriptValue> = (value) => ({ kind: "number", value });

export const boolValue: From<boolean, ScriptValue> = (value) => ({ kind: "bool", value });

const measured: From<Measure, From<number, ScriptValue>> = (kind) => (value) => ({ kind, value });

const pitchValue: From<string, Option.Option<ScriptValue>> = (text) =>
  pipe(
    pitchOf(text),
    Option.map(({ midi, cents }) => ({ kind: "pitch", midi, cents })),
  );

const durationValue: From<string, Option.Option<ScriptValue>> = (text) =>
  pipe(
    ticksOf(text),
    Option.map((ticks) => ({ kind: "duration", ticks })),
  );

/** @hime5 fumx.values.reader */
type Reader = readonly [
  From<Literal, Option.Option<string>>,
  From<string, Option.Option<ScriptValue>>,
];

/** @hime5 fumx.values.literal-readers */
const READERS: readonly Reader[] = [
  [(literal): Option.Option<string> => Option.fromNullishOr(literal.pitch), pitchValue],
  [(literal): Option.Option<string> => Option.fromNullishOr(literal.duration), durationValue],
  [
    (literal): Option.Option<string> => Option.fromNullishOr(literal.decibels),
    (text): Option.Option<ScriptValue> => Option.some(measured(MEASURE.decibels)(decibelsOf(text))),
  ],
  [
    (literal): Option.Option<string> => Option.fromNullishOr(literal.percent),
    (text): Option.Option<ScriptValue> => Option.some(measured(MEASURE.percent)(percentOf(text))),
  ],
  [
    (literal): Option.Option<string> => Option.fromNullishOr(literal.hertz),
    (text): Option.Option<ScriptValue> => Option.some(measured(MEASURE.hertz)(hertzOf(text))),
  ],
  [
    (literal): Option.Option<string> => Option.fromNullishOr(literal.time),
    (text): Option.Option<ScriptValue> => Option.some(measured(MEASURE.time)(millisecondsOf(text))),
  ],
  [
    (literal): Option.Option<string> => Option.fromNullishOr(literal.semitones),
    (text): Option.Option<ScriptValue> =>
      Option.some(measured(MEASURE.semitones)(semitonesOf(text))),
  ],
  [
    (literal): Option.Option<string> => Option.fromNullishOr(literal.text),
    (text): Option.Option<ScriptValue> => Option.some({ kind: "string", value: text }),
  ],
];

const readWith: From<Literal, From<Reader, Option.Option<ScriptValue>>> =
  (literal) =>
  ([field, read]) =>
    Option.flatMap(field(literal), (text) => read(text));

export const literalValue: From<Literal, Option.Option<ScriptValue>> = (literal) => {
  if (Predicate.isNumber(literal.number)) {
    return Option.some(numberValue(literal.number));
  }
  if (Predicate.isString(literal.truth)) {
    return Option.some(boolValue(literal.truth === "true"));
  }
  return pipe(
    READERS,
    Arr.findFirst((reader) => readWith(literal)(reader)),
  );
};

import { Array as Arr, Number as Num, Option, String as Str, pipe } from "effect";
import type { AstNode } from "langium";

import { argumentsOf, playParamOf } from "#/read-song/declare-parts/index.ts";
import { problemAt } from "#/read-song/problem.ts";
import type { From, Problem } from "#/read-song/problem.ts";
import { millisecondsOf, secondsOf, semitonesOf, shareOf } from "#/read-song/units.ts";
import type { Edit, Lyric, PlayParam } from "#/song/index.ts";
import { ticksOf } from "#/ticks.ts";
import { isPlayParam } from "#generated/langium/ast.ts";
import type { Attribute, Bend } from "#generated/langium/ast.ts";

import type { NoteFields } from "./items.ts";

const countOf = (text: string): number => Number(Str.slice(Str.length("x"))(text));

/** @hime5 fumx.attributes.attributes */
export type Attributes = readonly Attribute[];

/** @hime5 fumx.attributes.full */
const FULL = 1;

/** @hime5 fumx.attributes.lowest-allowed */
const LOWEST_ALLOWED = 0;

type AttributeOf<Type extends Attribute["$type"]> = Extract<Attribute, { readonly $type: Type }>;

const firstOf =
  <Type extends Attribute["$type"]>(
    type: Type,
  ): From<Attributes, Option.Option<AttributeOf<Type>>> =>
  (attributes) =>
    Arr.findFirst(
      attributes,
      (attribute): attribute is AttributeOf<Type> => attribute.$type === type,
    );

export const velocityOf: From<Attributes, number> = (attributes) =>
  Option.match(firstOf("Velocity")(attributes), {
    onNone: () => FULL,
    onSome: (velocity) => velocity.value ?? FULL,
  });

const nudgeIn =
  (read: From<string, number>): From<Attributes, number> =>
  (attributes) =>
    Option.match(firstOf("Nudge")(attributes), {
      onNone: () => LOWEST_ALLOWED,
      onSome: (nudge) => read(nudge.time),
    });

export const nudgeOf = nudgeIn(millisecondsOf);

export const nudgeSecondsOf = nudgeIn(secondsOf);

export const argsOf: From<Attributes, NoteFields["args"]> = (attributes) =>
  pipe(
    attributes,
    Arr.filter((attribute) => attribute.$type === "With"),
    Arr.flatMap((given) => argumentsOf(given.arguments)),
  );

export const paramsOf: From<Attributes, readonly PlayParam[]> = (attributes) =>
  pipe(attributes, Arr.filter(isPlayParam), Arr.map(playParamOf));

/** @hime5 fumx.attributes.note-only */
const NOTE_ONLY: readonly Attribute["$type"][] = [
  "Tie",
  "ReleaseVelocity",
  "Lyric",
  "Bend",
  "GateLength",
  "Articulation",
];

/** @hime5 fumx.attributes.edit-only */
const EDIT_ONLY: readonly Attribute["$type"][] = ["Every", "Fade"];

/** @hime5 fumx.attributes.note-only-on-hits */
const ON_HITS: readonly Attribute["$type"][] = ["Tie", "ReleaseVelocity", "Bend"];

const isNoteOnly: From<Attribute, boolean> = ({ $type }) => Arr.contains(NOTE_ONLY, $type);

const isEditOnly: From<Attribute, boolean> = ({ $type }) => Arr.contains(EDIT_ONLY, $type);

const isAbove = (low: number, value: number): boolean => value > low && value <= FULL;

const isWithin = (low: number, value: number): boolean =>
  Num.between(value, { minimum: low, maximum: FULL });

const isTimed: From<Bend, boolean> = (bend) => {
  const times = pipe(
    bend.points,
    Arr.map((point) => millisecondsOf(point.at)),
  );
  return pipe(
    Arr.zip(times, Arr.drop(times, FULL)),
    Arr.every(([before, after]) => before < after),
  );
};

const rangeProblemOf: From<Attribute, Option.Option<Problem>> = (attribute) => {
  if (
    attribute.$type === "Velocity" &&
    Option.exists(
      Option.fromUndefinedOr(attribute.value),
      (value) => !isAbove(LOWEST_ALLOWED, value),
    )
  ) {
    return Option.some(problemAt(attribute)("value")("vel は 0 より大きく 1 以下で書きます"));
  }
  if (attribute.$type === "ReleaseVelocity" && !isWithin(LOWEST_ALLOWED, attribute.value)) {
    return Option.some(problemAt(attribute)("value")("off は 0 から 1 で書きます"));
  }
  if (attribute.$type === "GateLength" && !isAbove(LOWEST_ALLOWED, shareOf(attribute.amount))) {
    return Option.some(problemAt(attribute)("amount")("gate は 0% より大きく 100% 以下で書きます"));
  }
  if (attribute.$type === "Bend" && !isTimed(attribute)) {
    return Option.some(problemAt(attribute)("points")("bend の点は時刻の早い順に書きます"));
  }
  return Option.none();
};

const misplacedOf =
  (allowed: From<Attribute, boolean>, what: string): From<Attributes, readonly Problem[]> =>
  (attributes) => [
    ...pipe(
      attributes,
      Arr.filter((attribute) => !allowed(attribute)),
      Arr.map((attribute) => problemAt(attribute)("$type")(`${what}にはこの指定を書けません`)),
    ),
    ...pipe(attributes, Arr.map(rangeProblemOf), Arr.getSomes),
  ];

export const misplacedOnNote = misplacedOf((attribute) => !isEditOnly(attribute), "音符");

export const misplacedOnSound = misplacedOf(
  (attribute) => !isNoteOnly(attribute) && !isEditOnly(attribute),
  "この音",
);

export const misplacedOnHit = misplacedOf(
  (attribute) =>
    Arr.contains(ON_HITS, attribute.$type) || (!isNoteOnly(attribute) && !isEditOnly(attribute)),
  "この音",
);

export const releaseVelocityOf: From<Attributes, Option.Option<number>> = (attributes) =>
  pipe(
    firstOf("ReleaseVelocity")(attributes),
    Option.map((node) => node.value),
  );

export const tieOf: From<Attributes, Option.Option<AstNode>> = (attributes) =>
  firstOf("Tie")(attributes);

export const misplacedOnEdit = misplacedOf(
  (attribute) => isEditOnly(attribute) || attribute.$type === "Nudge",
  "編集",
);

const lyricOf: From<Attributes, Option.Option<Lyric>> = (attributes) =>
  pipe(
    firstOf("Lyric")(attributes),
    Option.map((node): Lyric => {
      if (node.melisma) {
        return { kind: "melisma" };
      }
      return { kind: "syllable", text: node.text ?? "" };
    }),
  );

const gateOf: From<Attributes, number> = (attributes) =>
  Option.match(firstOf("GateLength")(attributes), {
    onNone: () => FULL,
    onSome: (gate) => shareOf(gate.amount),
  });

export const bendOf: From<Attributes, NoteFields["bend"]> = (attributes) =>
  Option.match(firstOf("Bend")(attributes), {
    onNone: () => [],
    onSome: (bend) =>
      pipe(
        bend.points,
        Arr.map((point) => ({
          milliseconds: millisecondsOf(point.at),
          seconds: secondsOf(point.at),
          semitones: semitonesOf(point.amount),
        })),
      ),
  });

export const noteFieldsOf: From<Attributes, NoteFields> = (attributes) => ({
  velocity: velocityOf(attributes),
  releaseVelocity: releaseVelocityOf(attributes),
  gate: gateOf(attributes),
  articulation: pipe(
    firstOf("Articulation")(attributes),
    Option.map((node) => node.kind),
  ),
  lyric: lyricOf(attributes),
  bend: bendOf(attributes),
  params: paramsOf(attributes),
  args: argsOf(attributes),
  tie: tieOf(attributes),
});

export const everyOf: From<Attributes, Edit["every"]> = (attributes) =>
  pipe(
    firstOf("Every")(attributes),
    Option.flatMap((every) =>
      pipe(
        ticksOf(every.slice),
        Option.map((ticks) => ({
          ticks,
          count: pipe(Option.fromNullishOr(every.count), Option.map(countOf)),
        })),
      ),
    ),
  );

export const fadeOf: From<Attributes, Edit["fadeMilliseconds"]> = (attributes) =>
  pipe(
    firstOf("Fade")(attributes),
    Option.map((fade) => millisecondsOf(fade.time)),
  );

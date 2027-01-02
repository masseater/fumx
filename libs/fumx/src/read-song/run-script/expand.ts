import { Array as Arr, Match, Option, pipe } from "effect";
import type { Predicate } from "effect";
import type { AstNode } from "langium";

import type { From } from "#/read-song/problem.ts";
import { pitchText } from "#/read-song/script-values/index.ts";
import type { ScriptValue } from "#/read-song/script-values/index.ts";
import { fractionOf } from "#/ticks.ts";
import { isExpression } from "#generated/langium/ast.ts";
import type {
  Attribute,
  Bar,
  Binding,
  Chord,
  Each,
  Event,
  Expression,
  Head,
  Line,
  Note,
  Rest,
  Sounding,
  Velocity,
} from "#generated/langium/ast.ts";

/** @hime5 fumx.expand.failure */
export interface Failure {
  readonly node: Expression;
  readonly message: string;
}

/** @hime5 fumx.expand.env */
export interface Env {
  readonly value: From<Expression, ScriptValue>;
  readonly with: From<readonly [Binding, ScriptValue], Env>;
  readonly tick: From<AstNode, boolean>;
  readonly fail: From<Failure, void>;
}

/** @hime5 fumx.expand.unreadable */
const UNREADABLE = "?";

const noteFrom: From<Head, From<ScriptValue, Note>> = (head) => (value) => {
  if (value.kind === "pitch") {
    return { ...head, $type: "Note", pitch: pitchText(value) };
  }
  return { ...head, $type: "Note", pitch: UNREADABLE };
};

const headOf: From<Env, From<Head, Head>> = (env) => (head) => {
  if (head.$type !== "Computed") {
    return head;
  }
  const value = env.value(head.value);
  if (value.kind === "list") {
    const chord: Chord = {
      ...head,
      $type: "Chord",
      notes: pipe(
        value.items,
        Arr.map((item) => noteFrom(head)(item)),
      ),
    };
    return chord;
  }
  return noteFrom(head)(value);
};

const durationOf: From<Env, From<Expression, Option.Option<string>>> = (env) => (node) => {
  const value = env.value(node);
  if (value.kind === "duration") {
    return Option.some(fractionOf(value.ticks));
  }
  env.fail({ node, message: "音価になりません" });
  return Option.none();
};

const withDuration =
  <Timed extends Sounding | Rest>(env: Env) =>
  (timed: Timed): Timed =>
    pipe(
      Option.fromNullishOr(timed.computedDuration),
      Option.flatMap(durationOf(env)),
      Option.match({
        onNone: () => timed,
        onSome: (duration) => ({ ...timed, duration }),
      }),
    );

/** @hime5 fumx.read-song.expand.computed-velocity */
type ComputedVelocity = Velocity & Required<Pick<Velocity, "computed">>;

const isComputed: Predicate.Refinement<Attribute, ComputedVelocity> = (
  attribute,
): attribute is ComputedVelocity =>
  attribute.$type === "Velocity" && isExpression(attribute.computed);

const attributeOf: From<Env, From<Attribute, Attribute>> = (env) => (attribute) => {
  if (!isComputed(attribute)) {
    return attribute;
  }
  const value = env.value(attribute.computed);
  if (value.kind !== "number") {
    return attribute;
  }
  return { ...attribute, value: value.value };
};

const isWritten: From<Sounding, boolean> = ({ head, attributes }) =>
  head.$type !== "Computed" && !pipe(attributes, Arr.some(isComputed));

const soundingOf: From<Env, From<Sounding, readonly Event[]>> = (env) => (sounding) => {
  if (isWritten(sounding)) {
    return [withDuration<Sounding>(env)(sounding)];
  }
  const attributes = pipe(sounding.attributes, Arr.map(attributeOf(env)));
  const head = headOf(env)(sounding.head);
  return [withDuration<Sounding>(env)({ ...sounding, head, attributes })];
};

const passesOf: From<Env, From<Each, readonly Env[]>> = (env) => (each) => {
  const items = env.value(each.items);
  if (items.kind !== "list") {
    env.fail({ node: each.items, message: "each にはリストを渡します" });
    return [];
  }
  return pipe(
    items.items,
    Arr.map((item) => env.with([each, item])),
  );
};

/** @hime5 fumx.expand.nesting */
interface Nesting {
  readonly env: Env;
  readonly inside: From<Env, From<readonly Event[], Event[]>>;
}

const eventOf = Match.type<Event>().pipe(
  Match.withReturnType<From<Nesting, readonly Event[]>>(),
  Match.discriminatorsExhaustive("$type")({
    Sounding:
      (sounding) =>
      ({ env }): readonly Event[] =>
        soundingOf(env)(sounding),
    Rest:
      (rest) =>
      ({ env }): readonly Event[] => [withDuration<Rest>(env)(rest)],
    Tuplet:
      (tuplet) =>
      ({ env, inside }): readonly Event[] => [{ ...tuplet, events: inside(env)(tuplet.events) }],
    Each:
      (each) =>
      ({ env, inside }): readonly Event[] =>
        pipe(
          passesOf(env)(each),
          Arr.flatMap((inner) => inside(inner)(each.events)),
        ),
  }),
);

const eventsOf: From<Env, From<readonly Event[], Event[]>> = (env) => (events) =>
  pipe(
    events,
    Arr.filter((event) => env.tick(event)),
    Arr.flatMap((event) => eventOf(event)({ env, inside: eventsOf })),
  );

const lineOf: From<Env, From<Line, Line>> = (env) => (line) => {
  if (line.$type !== "VoiceLine") {
    return line;
  }
  return { ...line, events: eventsOf(env)(line.events) };
};

export const expandBar: From<Env, From<Bar, Bar>> = (env) => (bar) => ({
  ...bar,
  lines: pipe(
    bar.lines,
    Arr.map((line) => lineOf(env)(line)),
  ),
});

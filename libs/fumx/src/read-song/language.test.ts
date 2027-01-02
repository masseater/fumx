import { differs, oracleProperty, pass } from "@tanstack/oracles";
import {
  Array as Arr,
  Effect,
  Number as Num,
  Option,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import { array, constantFrom, letrec, oneof, record, tuple } from "fast-check";
import type { Arbitrary } from "fast-check";

import { readSong } from "./read-song.ts";

/** @hime5 fumx.read-song.language-test.path */
const PATH = "/song.fumx";

/** @hime5 fumx.read-song.language-test.runs */
const RUNS = 100;

/** @hime5 fumx.read-song.language-test.no-value */
const NO_VALUE = 0;

/** @hime5 fumx.read-song.language-test.no-turns */
const NO_TURNS = 0;

/** @hime5 fumx.read-song.language-test.no-length */
const NO_LENGTH = 0;

/** @hime5 fumx.read-song.language-test.first-part */
const FIRST_PART = 0;

/** @hime5 fumx.read-song.language-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx.read-song.language-test.true-value */
const TRUE_VALUE = 1;

/** @hime5 fumx.read-song.language-test.second-part */
const SECOND_PART = 1;

/** @hime5 fumx.read-song.language-test.opening-bars */
const OPENING_BARS = 1;

/** @hime5 fumx.read-song.language-test.lone-step */
const LONE_STEP = 1;

/** @hime5 fumx.read-song.language-test.level-step */
const LEVEL_STEP = 1;

/** @hime5 fumx.read-song.language-test.count-step */
const COUNT_STEP = 1;

/** @hime5 fumx.read-song.language-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx.read-song.language-test.most */
const MOST = { depth: 3, steps: 3, literal: 9, few: 3 };

/** @hime5 fumx.read-song.language-test.middle */
const MIDDLE = 60;

/** @hime5 fumx.read-song.language-test.highest */
const HIGHEST = 127;

/** @hime5 fumx.read-song.language-test.beat */
const BEAT = 32_256_000;

/** @hime5 fumx.read-song.language-test.bound */
const BOUND = 97;

/** @hime5 fumx.read-song.language-test.squares */
const SQUARES = 5;

/** @hime5 fumx.read-song.language-test.over */
const OVER = 9;

/** @hime5 fumx.read-song.language-test.dozen */
const DOZEN = 12;

/** @hime5 fumx.read-song.language-test.prelude */
const PRELUDE = `song "test"
instrument piano sample "piano.flac" root C4
track keys instrument piano
fn tone(count: number): pitch {
  if count < -60 { return C-1 }
  if count > 67 { return G9 }
  return C4 + count * 1st
}
fn few(count: number): number {
  if count < 0 { return 0 } else if count > 3 { return 3 }
  return count
}
fn triangle(count: number): number {
  if count == 0 { return 0 }
  return count + triangle(count - 1)
}
fn root(limit: number): number {
  for turn in range(5) {
    if turn * turn > limit { return turn }
  }
  return 9
}
fn larger(left: number, right: number): number {
  if left > right { return left } else { return right }
}
fn play(count: number) {
  bar { keys: (tone(count)) 1/1 }
}
fn climb(count: number, start: number) {
  bar { keys: each step in range(few(count)) { (tone(start + step)) 1/4 }, rest (1/4 * (4 - few(count))) }
}
let one = 1
let two = 2
let ready = false
bar meter 4/4 tempo 120bpm { }
`;

/** @hime5 fumx.read-song.language-test.node */
interface Node {
  readonly kind: string;
  readonly parts: readonly Node[];
  readonly count: number;
  readonly name: string;
}

/** @hime5 fumx.read-song.language-test.form */
interface Form {
  readonly level: number;
  readonly needs: readonly number[];
  readonly shown: (parts: readonly string[]) => string;
  readonly made: (parts: readonly number[]) => number;
}

/** @hime5 fumx.read-song.language-test.step */
interface Step {
  readonly kind: string;
  readonly name: string;
  readonly value: Node;
  readonly test: Node;
  readonly body: readonly Step[];
  readonly other: readonly Step[];
}

/** @hime5 fumx.read-song.language-test.played */
interface Played {
  readonly bar: number;
  readonly offset: number;
  readonly midi: number;
}

/** @hime5 fumx.read-song.language-test.state */
interface State {
  readonly values: Readonly<Record<string, number>>;
  readonly turns: readonly number[];
  readonly bars: number;
  readonly played: readonly Played[];
}

/** @hime5 fumx.read-song.language-test.scope */
interface Scope {
  readonly turns: readonly string[];
  readonly indent: string;
}

/** @hime5 fumx.read-song.language-test.levels */
const LEVELS = { or: 1, and: 2, compare: 3, add: 4, scale: 5, prefix: 6, postfix: 7, whole: 8 };

/** @hime5 fumx.read-song.language-test.any */
const ANY = NO_VALUE;

const partsOf = <Part>(parts: readonly Part[], other: Part): readonly [Part, Part, Part, Part] => [
  Option.getOrElse(Arr.head(parts), () => other),
  Option.getOrElse(Arr.get(parts, SECOND_PART), () => other),
  Option.getOrElse(Arr.get(parts, SECOND_PART + SECOND_PART), () => other),
  Option.getOrElse(Arr.get(parts, MOST.few), () => other),
];

/** @hime5 fumx.read-song.language-test.pairing */
type Pairing = (left: number, right: number) => number;

const infix = (word: string, level: number, made: Pairing): Form => ({
  level,
  needs: [level, level + LEVEL_STEP],
  shown: Arr.join(` ${word} `),
  made: (parts): number => {
    const [left, right] = partsOf(parts, FIRST_PART);
    return made(left, right);
  },
});

const compared = (word: string, holds: (left: number, right: number) => boolean): Form => ({
  ...infix(word, LEVELS.compare, (left, right) => Number(holds(left, right))),
  needs: [LEVELS.add, LEVELS.add],
});

const prefixed = (word: string, made: (value: number) => number): Form => ({
  level: LEVELS.prefix,
  needs: [LEVELS.prefix],
  shown: ([inner = ""]): string => `${word}${inner}`,
  made: (parts): number => {
    const [value] = partsOf(parts, FIRST_PART);
    return made(value);
  },
});

const called = (name: string, made: Pairing): Form => ({
  level: LEVELS.whole,
  needs: [ANY, ANY],
  shown: (parts): string => `${name}(${Arr.join(parts, ", ")})`,
  made: (parts): number => {
    const [left, right] = partsOf(parts, FIRST_PART);
    return made(left, right);
  },
});

const few = (count: number): number => Num.clamp(count, { minimum: NO_VALUE, maximum: MOST.few });

const NUMBERS: Readonly<Record<string, Form>> = {
  sum: infix("+", LEVELS.add, (left, right) => left + right),
  difference: infix("-", LEVELS.add, (left, right) => left - right),
  negative: prefixed("-", (value) => -value),
  picked: {
    level: LEVELS.postfix,
    needs: [ANY, ANY, ANY, ANY],
    shown: (parts) => {
      const [first, second, third, place] = partsOf(parts, "");
      return `[${first}, ${second}, ${third}][few(${place}) mod 3]`;
    },
    made: (parts) => {
      const [first, second, third, place] = partsOf(parts, FIRST_PART);
      const [picked] = partsOf([first, second, third, first].slice(few(place)), FIRST_PART);
      return picked;
    },
  },
  larger: called("larger", (left, right) => Math.max(left, right)),
  triangle: {
    ...called(
      "triangle",
      (count) => (few(count) * (few(count) + COUNT_STEP)) / (COUNT_STEP + COUNT_STEP),
    ),
    needs: [ANY],
    shown: ([count = ""]) => `triangle(few(${count}))`,
  },
  root: {
    ...called("root", (limit) =>
      pipe(
        Arr.makeBy(SQUARES, (turn) => turn),
        Arr.findFirst((turn) => turn * turn > limit),
        Option.getOrElse(() => OVER),
      ),
    ),
    needs: [ANY],
  },
  length: {
    ...called("len", few),
    needs: [ANY],
    shown: ([count = ""]) => `len(range(few(${count})))`,
  },
};

const SCALED: Readonly<Record<string, Form>> = {
  product: infix("*", LEVELS.scale, (left, right) => left * right),
  remainder: infix("mod", LEVELS.scale, (left, right) => left % right),
  floored: {
    ...called("floor", (left, right) => Math.floor(left / right)),
    needs: [LEVELS.scale, LEVELS.prefix],
    shown: (parts) => `floor(${Arr.join(parts, " / ")})`,
  },
};

const COMPARED: Readonly<Record<string, Form>> = {
  less: compared("<", (left, right) => left < right),
  most: compared("<=", (left, right) => left <= right),
  more: compared(">", (left, right) => left > right),
  least: compared(">=", (left, right) => left >= right),
  same: compared("==", (left, right) => left === right),
  other: compared("!=", (left, right) => left !== right),
};

const DIVIDES: Form = {
  level: LEVELS.and,
  needs: [LEVELS.add, LEVELS.prefix],
  shown: (parts) => {
    const [guarded, divisor] = partsOf(parts, "");
    return `${guarded} != 0 and 12 mod ${divisor} == 0`;
  },
  made: ([value = NO_VALUE]) => Number(value !== NO_VALUE && Math.abs(DOZEN % value) === NO_VALUE),
};

const TRUTHS: Readonly<Record<string, Form>> = {
  both: infix("and", LEVELS.and, (left, right) => left * right),
  either: infix("or", LEVELS.or, (left, right) => Math.max(left, right)),
  agree: compared("==", (left, right) => left === right),
  denied: prefixed("not ", (value) => TRUE_VALUE - value),
};

const FORMS: Readonly<Record<string, Form>> = {
  ...NUMBERS,
  ...SCALED,
  ...COMPARED,
  ...TRUTHS,
  divides: DIVIDES,
};

/** @hime5 fumx.read-song.language-test.literal */
const LITERAL = "literal";

/** @hime5 fumx.read-song.language-test.name */
const NAME = "name";

/** @hime5 fumx.read-song.language-test.turn */
const TURN = "turn";

/** @hime5 fumx.read-song.language-test.truth */
const TRUTH = "truth";

const turnOf = <Content>(turns: readonly Content[], node: Node): Option.Option<Content> =>
  Arr.get(turns, turns.length - COUNT_STEP - node.count);

const valueOf =
  (state: State) =>
  (node: Node): number => {
    if (node.kind === NAME) {
      return Option.getOrElse(Rec.get(state.values, node.name), () => NO_VALUE);
    }
    if (node.kind === TURN) {
      return Option.getOrElse(turnOf(state.turns, node), () => NO_VALUE);
    }
    const parts = pipe(node.parts, Arr.map(valueOf(state)));
    return pipe(
      Rec.get(FORMS, node.kind),
      Option.match({ onNone: () => node.count, onSome: ({ made }) => made(parts) }),
    );
  };

const leafText = (turns: readonly string[], node: Node): string => {
  if (node.kind === NAME) {
    return node.name;
  }
  if (node.kind === TRUTH) {
    return String(node.count === TRUE_VALUE);
  }
  if (node.kind === TURN) {
    return Option.getOrElse(turnOf(turns, node), () => String(NO_VALUE));
  }
  return String(node.count);
};

const shownIn =
  (turns: readonly string[]) =>
  (node: Node, need: number): string => {
    const form = Rec.get(FORMS, node.kind);
    if (Option.isNone(form)) {
      return leafText(turns, node);
    }
    const { level, needs, shown } = form.value;
    const parts = pipe(
      Arr.zip(node.parts, needs),
      Arr.map(([part, partNeed]) => shownIn(turns)(part, partNeed)),
    );
    const text = shown(parts);
    if (level < need) {
      return `(${text})`;
    }
    return text;
  };

const literal = (count: number): Node => ({ kind: LITERAL, parts: [], count, name: "" });

const bounded = (value: Node): Node => ({
  kind: "remainder",
  parts: [value, literal(BOUND)],
  count: NO_TURNS,
  name: "",
});

const toneOf = (count: number): number =>
  Num.clamp(MIDDLE + count, { minimum: NO_VALUE, maximum: HIGHEST });

const inBar = (state: State, counts: readonly number[]): State => ({
  ...state,
  bars: state.bars + COUNT_STEP,
  played: [
    ...state.played,
    ...pipe(
      counts,
      Arr.map((count, index) => ({
        bar: state.bars + COUNT_STEP,
        offset: index * BEAT,
        midi: toneOf(count),
      })),
    ),
  ],
});

const upTo = (count: number): readonly number[] =>
  pipe(
    Arr.makeBy(MOST.few, (turn) => turn),
    Arr.filter((turn) => turn < count),
  );

const folded = <Item>(
  items: readonly Item[],
  start: State,
  moved: (state: State, item: Item) => State,
): State => {
  const [end] = Arr.mapAccum(items, start, (state, item): [State, State] => {
    const after = moved(state, item);
    return [after, after];
  });
  return end;
};

/** @hime5 fumx.read-song.language-test.run */
type Run = (steps: readonly Step[], state: State) => State;

/** @hime5 fumx.read-song.language-test.ran */
type Ran = (state: State, step: Step, run: Run) => State;

const fewOf = (state: State, { value }: Step): number => few(valueOf(state)(value));

const turning =
  (turnsOf: (state: State, step: Step) => readonly number[]): Ran =>
  (start, step, run) =>
    folded(turnsOf(start, step), start, (state, turn) => ({
      ...run(step.body, { ...state, turns: [...start.turns, turn] }),
      turns: start.turns,
    }));

const RUN: Readonly<Record<string, Ran>> = {
  set: (state, { name, value }) => ({
    ...state,
    values: { ...state.values, [name]: valueOf(state)(bounded(value)) },
  }),
  decide: (state, { test }) => ({
    ...state,
    values: { ...state.values, ready: valueOf(state)(test) },
  }),
  play: (state, { value }) => inBar(state, [valueOf(state)(value)]),
  climb: (state, step) => {
    const start = valueOf(state)(step.test);
    const notes = pipe(
      upTo(fewOf(state, step)),
      Arr.map((turn) => start + turn),
    );
    return inBar(state, notes);
  },
  branch: (state, { test, body, other }, run) => {
    if (valueOf(state)(test) === TRUE_VALUE) {
      return run(body, state);
    }
    return run(other, state);
  },
  repeat: (start, step, run) =>
    folded(upTo(fewOf(start, step)), start, (state) => run(step.body, state)),
  count: turning((state, step) => upTo(fewOf(state, step))),
  each: turning((state, { value }) => {
    const { one = NO_VALUE, two = NO_VALUE } = state.values;
    return [valueOf(state)(value), one, two];
  }),
  drain: turning((state, step) => Arr.reverse(upTo(fewOf(state, step)))),
};

const ranOver: Run = (steps, start) =>
  folded(steps, start, (state, step) =>
    pipe(
      Rec.get(RUN, step.kind),
      Option.match({ onNone: () => state, onSome: (ran) => ran(state, step, ranOver) }),
    ),
  );

const START: State = {
  values: { one: 1, two: 2, ready: 0 },
  turns: [],
  bars: OPENING_BARS,
  played: [],
};

/** @hime5 fumx.read-song.language-test.lines */
type Lines = (steps: readonly Step[], scope: Scope) => readonly string[];

/** @hime5 fumx.read-song.language-test.wrote */
type Wrote = (step: Step, scope: Scope, lines: Lines) => readonly string[];

const inside = ({ turns, indent }: Scope): Scope => ({ turns, indent: `${indent}  ` });

const looped = ({ turns, indent }: Scope): readonly [string, Scope] => {
  const turn = `turn${String(turns.length)}`;
  return [turn, { turns: [...turns, turn], indent }];
};

const anyIn =
  ({ turns }: Scope) =>
  (node: Node): string =>
    shownIn(turns)(node, ANY);

const looping =
  (opening: (turn: string, value: string) => string): Wrote =>
  ({ value, body }, scope, lines) => {
    const [turn, inner] = looped(scope);
    return [
      `${scope.indent}${opening(turn, anyIn(scope)(value))} {`,
      ...lines(body, inside(inner)),
      `${scope.indent}}`,
    ];
  };

const elseLines: Wrote = ({ other }, scope, lines) => {
  const isChained = pipe(
    other,
    Arr.every(({ kind }) => kind === "branch"),
  );
  if (other.length === NO_LENGTH) {
    return [`${scope.indent}}`];
  }
  if (other.length === LONE_STEP && isChained) {
    const [opening = "", ...rest] = lines(other, scope);
    return [`${scope.indent}} else ${Str.trimStart(opening)}`, ...rest];
  }
  return [`${scope.indent}} else {`, ...lines(other, inside(scope)), `${scope.indent}}`];
};

const WRITE: Readonly<Record<string, Wrote>> = {
  set: ({ name, value }, scope) => {
    const shown = anyIn(scope)(bounded(value));
    return [`${scope.indent}${name} = ${shown}`];
  },
  decide: ({ test }, scope) => [`${scope.indent}ready = ${anyIn(scope)(test)}`],
  play: ({ value }, scope) => [`${scope.indent}play(${anyIn(scope)(value)})`],
  climb: ({ value, test }, scope) => {
    const shown = pipe([value, test], Arr.map(anyIn(scope)), Arr.join(", "));
    return [`${scope.indent}climb(${shown})`];
  },
  branch: (step, scope, lines) => [
    `${scope.indent}if ${anyIn(scope)(step.test)} {`,
    ...lines(step.body, inside(scope)),
    ...elseLines(step, scope, lines),
  ],
  repeat: ({ value, body }, scope, lines) => [
    `${scope.indent}repeat few(${anyIn(scope)(value)}) {`,
    ...lines(body, inside(scope)),
    `${scope.indent}}`,
  ],
  count: looping((turn, value) => `for ${turn} in range(few(${value}))`),
  each: looping((turn, value) => `for ${turn} in [${value}, one, two]`),
  drain: ({ value, body }, scope, lines) => {
    const [turn, inner] = looped(inside(scope));
    return [
      `${scope.indent}if true {`,
      `${inner.indent}let ${turn} = few(${anyIn(scope)(value)})`,
      `${inner.indent}while ${turn} > 0 {`,
      `${inside(inner).indent}${turn} = ${turn} - 1`,
      ...lines(body, inside(inner)),
      `${inner.indent}}`,
      `${scope.indent}}`,
    ];
  },
};

const linesOf: Lines = (steps, scope) =>
  pipe(
    steps,
    Arr.flatMap((step) =>
      pipe(
        Rec.get(WRITE, step.kind),
        Option.match({ onNone: () => [], onSome: (wrote) => wrote(step, scope, linesOf) }),
      ),
    ),
  );

const textOf = (steps: readonly Step[]): string =>
  `${PRELUDE}${Arr.join(linesOf(steps, { turns: [], indent: "" }), "\n")}\n`;

const NO_PARTS: readonly Node[] = [];

/** @hime5 fumx.read-song.language-test.counts */
const counts = constantFrom(...Arr.makeBy(OVER + COUNT_STEP, (count) => count));

const nodeOf = (kinds: readonly string[], parts: Arbitrary<readonly Node[]>): Arbitrary<Node> =>
  record({
    kind: constantFrom(...kinds),
    parts,
    count: constantFrom(NO_VALUE),
    name: constantFrom(""),
  });

const leafOf = (kind: string, count: Arbitrary<number>, name: Arbitrary<string>): Arbitrary<Node> =>
  record({ kind: constantFrom(kind), parts: constantFrom(NO_PARTS), count, name });

/** @hime5 fumx.read-song.language-test.literals */
const literals = leafOf(LITERAL, counts, constantFrom(""));

/** @hime5 fumx.read-song.language-test.divisors */
const divisors = leafOf(
  LITERAL,
  counts.filter((count) => count > NO_TURNS),
  constantFrom(""),
);

/** @hime5 fumx.read-song.language-test.number-leaf */
const numberLeaf = oneof(
  literals,
  leafOf(NAME, constantFrom(NO_VALUE), constantFrom("one", "two")),
  leafOf(TURN, constantFrom(NO_TURNS, COUNT_STEP), constantFrom("")),
);

/** @hime5 fumx.read-song.language-test.truth-leaf */
const truthLeaf = oneof(
  leafOf(TRUTH, constantFrom(NO_VALUE, TRUE_VALUE), constantFrom("")),
  leafOf(NAME, constantFrom(NO_VALUE), constantFrom("ready")),
);

const { number: numbers, truth: truths } = letrec<Record<"number" | "truth", Node>>((tie) => {
  const number: Arbitrary<Node> = tie("number");
  const truth: Arbitrary<Node> = tie("truth");
  const parts: Arbitrary<readonly Node[]> = tuple(number, number, number, number);
  const pair: Arbitrary<readonly Node[]> = tuple(truth, truth);
  const scaled: Arbitrary<readonly Node[]> = tuple(number, divisors);
  const twice = number.map((value): readonly Node[] => [value, value]);
  return {
    number: oneof(
      { maxDepth: MOST.depth },
      numberLeaf,
      nodeOf(Rec.keys(NUMBERS), parts),
      nodeOf(Rec.keys(SCALED), scaled),
    ),
    truth: oneof(
      { maxDepth: MOST.depth },
      truthLeaf,
      nodeOf(Rec.keys(COMPARED), parts),
      nodeOf(["divides"], twice),
      nodeOf(Rec.keys(TRUTHS), pair),
    ),
  };
});

const NO_STEPS: readonly Step[] = [];

const stepOf = (
  kinds: readonly string[],
  test: Arbitrary<Node>,
  body: Arbitrary<readonly Step[]>,
): Arbitrary<Step> =>
  record({
    kind: constantFrom(...kinds),
    name: constantFrom("one", "two"),
    value: numbers,
    test,
    body,
    other: body,
  });

/** @hime5 fumx.read-song.language-test.nothing */
const nothing = constantFrom(NO_STEPS);

/** @hime5 fumx.read-song.language-test.plain */
const plain = oneof(
  stepOf(["play", "set"], truths, nothing),
  stepOf(["climb"], numbers, nothing),
  stepOf(["decide"], truths, nothing),
);

/** @hime5 fumx.read-song.language-test.loops */
const LOOPS = ["repeat", "count", "each", "drain"];

const blocksOf = (body: Arbitrary<Step>): Arbitrary<Step> => {
  const steps = array(body, { maxLength: MOST.steps });
  return oneof(body, stepOf(["branch"], truths, steps), stepOf(LOOPS, truths, steps));
};

/** @hime5 fumx.read-song.language-test.programs */
const programs = array(blocksOf(blocksOf(plain)), {
  minLength: LONE_STEP,
  maxLength: MOST.steps + LONE_STEP,
});

const kindsIn = (steps: readonly Step[]): readonly string[] =>
  pipe(
    steps,
    Arr.flatMap(({ kind, body, other }) => [kind, ...kindsIn([...body, ...other])]),
  );

const isLoop = (kind: string): boolean => Arr.contains(LOOPS, kind);

const loopHolds =
  (isHeld: (kind: string) => boolean) =>
  (steps: readonly Step[]): boolean =>
    pipe(
      steps,
      Arr.some(({ kind, body, other }) => {
        const holds = isLoop(kind) && pipe(kindsIn(body), Arr.some(isHeld));
        return holds || loopHolds(isHeld)([...body, ...other]);
      }),
    );

const isWritten = (kind: string): boolean => kind === "play" || kind === "climb";

oracleProperty({
  id: "fumx.read-song.language",
  owns: ["src/read-song/read-song.ts#readSong"],
  law: {
    statement:
      "A program in a song writes the bars and notes that running its statements in order would write, with operators binding as tightly as the grammar says and a side of `and` or `or` left alone once the other decides",
    authority: "libs/fumx/src/read-song/fumx.langium",
    limits:
      "whole numbers, truth values and lists of numbers; at most two blocks inside each other",
  },
  histories: {
    arbitrary: programs,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: [
      "a branch",
      "a loop over a range",
      "a loop over a list",
      "a loop with a condition",
      "a loop in a loop",
      "a loop that writes bars",
      "a parenthesis that changes the order",
      "a division that is guarded",
    ],
  },
  model: (steps) => {
    const { bars, played } = ranOver(steps, START);
    return { bars, played };
  },
  reached: (steps, _trace, { bars }) => {
    const kinds = kindsIn(steps);
    const text = Str.replace(PRELUDE, "")(textOf(steps));
    return pipe(
      {
        "a branch": Arr.contains(kinds, "branch"),
        "a loop over a range": Arr.contains(kinds, "count"),
        "a loop over a list": Arr.contains(kinds, "each"),
        "a loop with a condition": Arr.contains(kinds, "drain"),
        "a loop in a loop": loopHolds(isLoop)(steps),
        "a loop that writes bars": loopHolds(isWritten)(steps) && bars > OPENING_BARS,
        "a parenthesis that changes the order": /(?:[=*<>+-]|not|mod|and|or) \(/u.test(text),
        "a division that is guarded": Str.includes("!= 0 and 12 mod")(text),
      },
      Rec.filter(Boolean),
      Rec.keys,
    );
  },
  driver: (steps, observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const text = textOf(steps);
        const source = yield* readSong({ path: PATH, read: () => Effect.succeed(text) });
        if (source.status === "invalid") {
          observe("song", { text, issues: source.issues });
          return;
        }
        const { bars, notes } = source.song;
        const played = pipe(
          notes,
          Arr.map(({ bar, offset, midi }) => ({ bar, offset, midi })),
        );
        observe("song", { bars: bars.length, played });
      }),
    ),
  check: (_steps, observations, expected) =>
    differs("song", "the program writes what running it in order writes", observations, [
      { checkpoint: "song", value: expected },
    ]) ?? pass,
});

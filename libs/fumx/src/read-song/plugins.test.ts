import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Effect, Option, Order, Record as Rec, String as Str, pipe } from "effect";
import { boolean, constantFrom, oneof, record, uniqueArray } from "fast-check";

import type { PluginUse, Song } from "#/song/index.ts";

import { readSong } from "./read-song.ts";

/** @hime5 fumx.read-song.plugins-test.path */
const PATH = "/song.fumx";

/** @hime5 fumx.read-song.plugins-test.runs */
const RUNS = 100;

/** @hime5 fumx.read-song.plugins-test.no-issues */
const NO_ISSUES = 0;

/** @hime5 fumx.read-song.plugins-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx.read-song.plugins-test.separator */
const SEPARATOR = 1;

/** @hime5 fumx.read-song.plugins-test.reported-issues */
const REPORTED_ISSUES = 1;

/** @hime5 fumx.read-song.plugins-test.first-column */
const FIRST_COLUMN = 1;

/** @hime5 fumx.read-song.plugins-test.closing-line */
const CLOSING_LINE = 1;

/** @hime5 fumx.read-song.plugins-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx.read-song.plugins-test.most */
const MOST = { params: 4 };

/** @hime5 fumx.read-song.plugins-test.module */
const MODULE = "./tool.ts";

/** @hime5 fumx.read-song.plugins-test.literal */
interface Literal {
  readonly type: string;
  readonly text: string;
  readonly value: Readonly<Record<string, unknown>>;
}

/** @hime5 fumx.read-song.plugins-test.param */
interface Param {
  readonly name: string;
  readonly literal: Literal;
  readonly hasDefault: boolean;
  readonly fallback: Literal;
}

/** @hime5 fumx.read-song.plugins-test.given */
interface Given {
  readonly name: string;
  readonly literal: Literal;
}

/** @hime5 fumx.read-song.plugins-test.history */
interface History {
  readonly params: readonly Param[];
  readonly given: readonly Given[];
  readonly place: string;
}

/** @hime5 fumx.read-song.plugins-test.drawn */
interface Drawn {
  readonly name: string;
  readonly literal: Literal;
  readonly other: Literal;
  readonly hasDefault: boolean;
  readonly isDefaultRight: boolean;
  readonly use: string;
}

/** @hime5 fumx.read-song.plugins-test.drawing */
interface Drawing {
  readonly params: readonly Drawn[];
  readonly hasStray: boolean;
  readonly isReversed: boolean;
  readonly place: string;
}

/** @hime5 fumx.read-song.plugins-test.issue */
interface Issue {
  readonly line: number;
  readonly column: number;
  readonly message: string;
}

const LITERALS: readonly Literal[] = [
  { type: "number", text: "2.5", value: { kind: "number", value: 2.5 } },
  { type: "number", text: "70", value: { kind: "number", value: 70 } },
  { type: "percent", text: "1.1%", value: { kind: "share", value: 0.011 } },
  { type: "percent", text: "-35%", value: { kind: "share", value: -0.35 } },
  { type: "decibels", text: "-3dB", value: { kind: "decibels", value: -3 } },
  { type: "hertz", text: "800Hz", value: { kind: "hertz", value: 800 } },
  { type: "hertz", text: "1.005kHz", value: { kind: "hertz", value: 1005 } },
  { type: "time", text: "0.4ms", value: { kind: "milliseconds", value: 0.4 } },
  { type: "semitones", text: "+2st", value: { kind: "semitones", value: 2 } },
  { type: "string", text: String.raw`"a \"b\""`, value: { kind: "text", value: 'a "b"' } },
  { type: "bool", text: "true", value: { kind: "flag", value: true } },
  { type: "bool", text: "false", value: { kind: "flag", value: false } },
  { type: "pitch", text: "Eb4-25c", value: { kind: "pitch", midi: 63, cents: -25 } },
  { type: "duration", text: "1/4", value: { kind: "ticks", value: 32_256_000 } },
];

/** @hime5 fumx.read-song.plugins-test.names */
const NAMES = ["depth", "time", "upward", "patch", "size"] as const;

/** @hime5 fumx.read-song.plugins-test.places */
const PLACES: Readonly<Record<string, string>> = {
  effect: "track pad audio fx [drive 2, USE]",
  instrument: "instrument lead plugin USE",
  voice: 'kit studio { kick "kick.flac" sung plugin USE }',
  mix: "master tail 10ms mix USE",
};

const lineOf = (place: string): string => Option.getOrElse(Rec.get(PLACES, place), () => "USE");

const declared = ({ name, literal, hasDefault, fallback }: Param): string => {
  if (hasDefault) {
    return `  ${name}: ${literal.type} = ${fallback.text}`;
  }
  return `  ${name}: ${literal.type}`;
};

const usageOf = (given: readonly Given[]): string =>
  Arr.join(
    [
      "tool",
      ...pipe(
        given,
        Arr.map(({ name, literal }) => `${name} ${literal.text}`),
      ),
    ],
    " ",
  );

const textOf = ({ params, given, place }: History): string =>
  Arr.join(
    [
      'song "test"',
      `plugin tool from "${MODULE}" {`,
      ...pipe(params, Arr.map(declared)),
      "}",
      Str.replace("USE", usageOf(given))(lineOf(place)),
      "",
    ],
    "\n",
  );

const refusal = (name: string, wanted: Literal, found: Literal): string =>
  `${name} には ${wanted.type} を渡します。${found.type} は渡せません`;

/** @hime5 fumx.read-song.plugins-test.first-param */
const FIRST_PARAM = 3;

const declaredIssues = (params: readonly Param[]): readonly Issue[] =>
  pipe(
    params,
    Arr.map((param, index) => ({ param, line: FIRST_PARAM + index })),
    Arr.filter(({ param }) => param.hasDefault && param.fallback.type !== param.literal.type),
    Arr.map(({ param, line }) => ({
      line,
      column: Str.length(declared(param)) - Str.length(param.fallback.text) + FIRST_COLUMN,
      message: refusal(param.name, param.literal, param.fallback),
    })),
  );

const paramNamed = (params: readonly Param[], name: string): Option.Option<Param> =>
  pipe(
    params,
    Arr.findFirst((param) => param.name === name),
  );

const isAmong = (given: readonly Given[], name: string): boolean =>
  pipe(
    given,
    Arr.some((one) => one.name === name),
  );

const columnOf = (used: string): number => {
  const [before] = Str.split(lineOf(used), "USE");
  return before.length + FIRST_COLUMN;
};

const givenIssues = ({ params, given, place }: History): readonly Issue[] => {
  const line = FIRST_PARAM + params.length + CLOSING_LINE;
  return pipe(
    given,
    Arr.flatMap((one, index) => {
      const before = Arr.take(given, index);
      const column = columnOf(place) + Str.length(usageOf(before)) + SEPARATOR;
      const param = paramNamed(params, one.name);
      if (Option.isNone(param) || isAmong(before, one.name)) {
        return [{ line, column, message: `tool の ${one.name} は無いか、2 回渡しています` }];
      }
      if (param.value.literal.type === one.literal.type) {
        return [];
      }
      return [
        {
          line,
          column: column + Str.length(one.name) + SEPARATOR,
          message: refusal(one.name, param.value.literal, one.literal),
        },
      ];
    }),
  );
};

const missingIssues = ({ params, given, place }: History): readonly Issue[] =>
  pipe(
    params,
    Arr.filter(({ name, hasDefault }) => !isAmong(given, name) && !hasDefault),
    Arr.map(({ name }) => ({
      line: FIRST_PARAM + params.length + CLOSING_LINE,
      column: columnOf(place),
      message: `${name} を渡します`,
    })),
  );

const byPlace = Order.combineAll([
  Order.mapInput(Order.Number, ({ line }: Issue) => line),
  Order.mapInput(Order.Number, ({ column }: Issue) => column),
  Order.mapInput(Order.String, ({ message }: Issue) => message),
]);

const issuesOf = (history: History): readonly Issue[] =>
  Arr.sort(
    [...declaredIssues(history.params), ...missingIssues(history), ...givenIssues(history)],
    byPlace,
  );

const argumentsOf = ({ params, given }: History): readonly object[] =>
  pipe(
    params,
    Arr.map(({ name, fallback }) => {
      const { literal } = pipe(
        given,
        Arr.findFirst((one) => one.name === name),
        Option.getOrElse(() => ({ literal: fallback })),
      );
      return { name, value: literal.value };
    }),
  );

const paramsOf = ({ params }: History): readonly object[] =>
  pipe(
    params,
    Arr.map(({ name, literal, hasDefault, fallback }) => ({
      name,
      type: literal.type,
      fallback: pipe(
        Option.liftPredicate(fallback.value, () => hasDefault),
        Option.toArray,
      ),
    })),
  );

const usesIn = ({ tracks, instruments, kits, mix }: Song): readonly PluginUse[] => [
  ...pipe(
    tracks,
    Arr.flatMap(({ fx }) => fx),
    Arr.filter((effect) => effect.kind === "plugin"),
  ),
  ...pipe(
    instruments,
    Arr.map(({ source }) => source),
    Arr.filter((source) => source.kind === "plugin"),
  ),
  ...pipe(
    kits,
    Arr.flatMap(({ voices }) => voices),
    Arr.flatMap(({ plugin }) => Option.toArray(plugin)),
  ),
  ...Option.toArray(mix),
];

const factsOf = (song: Song): object => ({
  plugins: pipe(
    song.plugins,
    Arr.map(({ name, module, params }) => ({
      name,
      module,
      params: pipe(
        params,
        Arr.map((param) => ({
          name: param.name,
          type: param.type,
          fallback: Option.toArray(param.default),
        })),
      ),
    })),
  ),
  uses: usesIn(song),
});

/** @hime5 fumx.read-song.plugins-test.literals */
const literals = constantFrom(...LITERALS);

/** @hime5 fumx.read-song.plugins-test.mostly */
const mostly = oneof({ arbitrary: constantFrom(true), weight: 6 }, constantFrom(false));

/** @hime5 fumx.read-song.plugins-test.seldom */
const seldom = oneof({ arbitrary: constantFrom(false), weight: 4 }, constantFrom(true));

/** @hime5 fumx.read-song.plugins-test.rarely */
const rarely = constantFrom("wrong", "twice");

/** @hime5 fumx.read-song.plugins-test.uses */
const uses = oneof({ arbitrary: constantFrom("given", "left out"), weight: 4 }, rarely);

/** @hime5 fumx.read-song.plugins-test.params */
const params = uniqueArray(
  record({
    name: constantFrom(...NAMES),
    literal: literals,
    other: literals,
    hasDefault: boolean(),
    isDefaultRight: mostly,
    use: uses,
  }),
  { maxLength: MOST.params, selector: ({ name }) => name },
);

const paramOf = ({ name, literal, other, hasDefault, isDefaultRight }: Drawn): Param => {
  const fallback = pipe(
    Option.liftPredicate(literal, () => isDefaultRight),
    Option.getOrElse(() => other),
  );
  return { name, literal, hasDefault, fallback };
};

const GIVEN: Readonly<Record<string, (drawn: Drawn) => readonly Given[]>> = {
  given: ({ name, literal }) => [{ name, literal }],
  wrong: ({ name, other }) => [{ name, literal: other }],
  twice: ({ name, literal, other }) => [
    { name, literal },
    { name, literal: other },
  ],
};

const drawnUp = ({ params: drawn, hasStray, isReversed, place: where }: Drawing): History => {
  const stray = pipe(
    LITERALS,
    Arr.take(REPORTED_ISSUES),
    Arr.filter(() => hasStray),
    Arr.map((literal) => ({ name: "stray", literal })),
  );
  const given = pipe(
    drawn,
    Arr.flatMap((one) =>
      pipe(
        Rec.get(GIVEN, one.use),
        Option.match({ onNone: () => [], onSome: (give) => give(one) }),
      ),
    ),
  );
  const ordered = pipe(
    Option.liftPredicate(Arr.reverse(given), () => isReversed),
    Option.getOrElse(() => given),
  );
  return { params: pipe(drawn, Arr.map(paramOf)), given: [...stray, ...ordered], place: where };
};

/** @hime5 fumx.read-song.plugins-test.place */
const place = constantFrom(...Rec.keys(PLACES));

oracleProperty({
  id: "fumx.read-song.plugins",
  owns: ["src/read-song/declare-parts/plugins.ts#pluginUseOf"],
  law: {
    statement:
      "A plugin gets each value it declares once, as given or by default, wherever a song uses it, and a value that is missing, unknown, given twice or of another type is reported at its place",
    authority: "libs/fumx/src/song/plugin.ts",
    limits: "one plugin used once, in the file that declares it",
  },
  histories: {
    arbitrary: record({ params, hasStray: seldom, isReversed: boolean(), place }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: [
      "a use that is read",
      "a value of another type",
      "a value left out",
      "a stray value",
    ],
  },
  resolve: drawnUp,
  model: (history): object => {
    const issues = issuesOf(history);
    if (issues.length > NO_ISSUES) {
      return { issues };
    }
    return {
      plugins: [{ name: "tool", module: MODULE, params: paramsOf(history) }],
      uses: [{ kind: "plugin", plugin: "tool", module: MODULE, arguments: argumentsOf(history) }],
    };
  },
  reached: (history) => {
    const text = pipe(
      issuesOf(history),
      Arr.map(({ message }) => message),
      Arr.join("\n"),
    );
    return pipe(
      {
        "a use that is read": Str.isEmpty(text),
        "a value of another type": Str.includes("は渡せません")(text),
        "a value left out": / を渡します$/mu.test(text),
        "a stray value": Str.includes("2 回渡しています")(text),
      },
      Rec.filter(Boolean),
      Rec.keys,
    );
  },
  driver: (history, observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const text = textOf(history);
        const source = yield* readSong({ path: PATH, read: () => Effect.succeed(text) });
        if (source.status === "valid") {
          observe("use", factsOf(source.song));
          return;
        }
        const issues = pipe(
          source.issues,
          Arr.map(({ line, column, message }) => ({ line, column, message })),
        );
        observe("use", { issues: Arr.sort(issues, byPlace) });
      }),
    ),
  check: (_history, observations, expected) =>
    differs("use", "a plugin gets each declared value once", observations, [
      { checkpoint: "use", value: expected },
    ]) ?? pass,
});

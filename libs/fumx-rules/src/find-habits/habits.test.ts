import { differs, oracleProperty, pass } from "@tanstack/oracles";
import {
  Array as Arr,
  Effect,
  Number as Num,
  Option,
  Order,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import { array, constantFrom, record } from "fast-check";

import { habitsOf } from "./habits.ts";
import type { Habit, HabitLimits, Place, StyleSong } from "./habits.ts";
import { styleSongFromText } from "./read.ts";

/** @hime5 fumx-rules.find-habits.habits-test.runs */
const RUNS = 500;

/** @hime5 fumx-rules.find-habits.habits-test.read-runs */
const READ_RUNS = 100;

/** @hime5 fumx-rules.find-habits.habits-test.song-start */
const SONG_START = 0;

/** @hime5 fumx-rules.find-habits.habits-test.no-habits */
const NO_HABITS = 0;

/** @hime5 fumx-rules.find-habits.habits-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx-rules.find-habits.habits-test.opening-bar */
const OPENING_BAR = 1;

/** @hime5 fumx-rules.find-habits.habits-test.lone-habit */
const LONE_HABIT = 1;

/** @hime5 fumx-rules.find-habits.habits-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx-rules.find-habits.habits-test.most */
const MOST = { songs: 4, chords: 9, bars: 4 };

/** @hime5 fumx-rules.find-habits.habits-test.column */
const COLUMN = 9;

/** @hime5 fumx-rules.find-habits.habits-test.tokens */
const TOKENS = ["I", "IV", "V", "VIm"] as const;

/** @hime5 fumx-rules.find-habits.habits-test.names */
const NAMES = ["one", "two", "three"] as const;

/** @hime5 fumx-rules.find-habits.habits-test.changes */
const CHANGES = [
  { context: "I", next: "IV", count: 18 },
  { context: "I", next: "V", count: 1 },
  { context: "I", next: "VIm", count: 1 },
  { context: "IV", next: "V", count: 10 },
  { context: "V", next: "I", count: 10 },
  { context: "V", next: "VIm", count: 2 },
  { context: "IV V", next: "I", count: 3 },
  { context: "IV V", next: "VIm", count: 1 },
  { context: "VIm I", next: "V", count: 9 },
];

/** @hime5 fumx-rules.find-habits.habits-test.contexts */
const CONTEXTS = ["IV V", "VIm I", "I", "IV", "V"] as const;

/** @hime5 fumx-rules.find-habits.habits-test.baseline */
const BASELINE = {
  name: "baseline",
  source: "made for this test",
  order: 2,
  transitions: pipe(
    CONTEXTS,
    Arr.map((context) => {
      const following = pipe(
        CHANGES,
        Arr.filter((change) => change.context === context),
        Arr.map(({ next, count }) => [next, count] as const),
      );
      return [context, Rec.fromEntries(following)] as const;
    }),
    Rec.fromEntries,
  ),
};

/** @hime5 fumx-rules.find-habits.habits-test.limits */
const LIMITS = {
  songs: { one: 1, two: 2 },
  share: { third: 0.3, most: 0.6 },
  baseline: { rare: 0.1, unusual: 0.3 },
  seen: { few: 4, some: 5, many: 20 },
};

/** @hime5 fumx-rules.find-habits.habits-test.songs-first */
const SONGS_FIRST = 1000;

/** @hime5 fumx-rules.find-habits.habits-test.written */
interface Written {
  readonly name: string;
  readonly tokens: readonly string[];
}

/** @hime5 fumx-rules.find-habits.habits-test.plan */
interface Plan {
  readonly songs: readonly Written[];
  readonly limits: HabitLimits;
}

/** @hime5 fumx-rules.find-habits.habits-test.spot */
interface Spot {
  readonly song: string;
  readonly bar: number;
  readonly before: string;
  readonly token: string;
}

/** @hime5 fumx-rules.find-habits.habits-test.judged */
interface Judged extends Spot {
  readonly context: string;
}

const placeOf = ({ song, bar }: Pick<Spot, "song" | "bar">): Place => ({
  song,
  bar,
  line: bar + COLUMN,
  column: COLUMN,
});

const styleSongOf = ({ name, tokens }: Written): StyleSong => ({
  name,
  steps: pipe(
    tokens,
    Arr.map((token, index) => {
      const { bar, line, column } = placeOf({ song: name, bar: index + OPENING_BAR });
      return { token, bar, line, column };
    }),
  ),
  mix: [],
});

const spotsIn = ({ name, tokens }: Written): readonly Spot[] =>
  pipe(
    tokens,
    Arr.map((token, index) => ({
      song: name,
      bar: index + OPENING_BAR,
      before: ` ${Arr.join(tokens.slice(SONG_START, index), " ")}`,
      token,
    })),
  );

const follows =
  (context: string) =>
  ({ before }: Spot): boolean =>
    Str.endsWith(` ${context}`)(before);

const timesOf = (context: string, isNext: (next: string) => boolean): number =>
  pipe(
    CHANGES,
    Arr.filter((change) => change.context === context && isNext(change.next)),
    Arr.map(({ count }) => count),
    Num.sumAll,
  );

const totalOf = (context: string): number => timesOf(context, () => true);

const judgedBy =
  (seen: number) =>
  (spot: Spot): readonly Judged[] =>
    pipe(
      CONTEXTS,
      Arr.findFirst((context) => follows(context)(spot) && totalOf(context) >= seen),
      Option.map((context) => ({ ...spot, context })),
      Option.toArray,
    );

const isSame = (one: Judged, other: Judged): boolean =>
  one.context === other.context && one.token === other.token;

const habitsIn = ({ songs, limits }: Plan): readonly Habit[] => {
  const spots = pipe(songs, Arr.flatMap(spotsIn));
  const judged = pipe(spots, Arr.flatMap(judgedBy(limits.seen)));
  return pipe(
    judged,
    Arr.dedupeWith(isSame),
    Arr.map((first) => {
      const same = pipe(
        judged,
        Arr.filter((spot) => isSame(spot, first)),
      );
      const after = pipe(spots, Arr.filter(follows(first.context)));
      const isNext = (next: string): boolean => next === first.token;
      return {
        context: first.context,
        next: first.token,
        songs: new Set(
          pipe(
            same,
            Arr.map(({ song }) => song),
          ),
        ).size,
        count: same.length,
        share: Arr.countBy(after, ({ token }) => isNext(token)) / after.length,
        baselineShare: timesOf(first.context, isNext) / totalOf(first.context),
        evidence: pipe(same, Arr.map(placeOf)),
      };
    }),
    Arr.filter(
      (habit) =>
        habit.baselineShare < limits.baseline &&
        habit.songs >= limits.songs &&
        habit.share >= limits.share,
    ),
    Arr.sortWith(
      ({ songs: shared, count }) => shared * SONGS_FIRST + count,
      Order.flip(Order.Number),
    ),
  );
};

const statesOf = (states: Readonly<Record<string, boolean>>): readonly string[] =>
  pipe(states, Rec.filter(Boolean), Rec.keys);

/** @hime5 fumx-rules.find-habits.habits-test.written-arbitrary */
const written = record({
  name: constantFrom(...NAMES),
  tokens: array(constantFrom(...TOKENS), { maxLength: MOST.chords }),
});

/** @hime5 fumx-rules.find-habits.habits-test.given-limits */
const givenLimits = record({
  songs: constantFrom(...Rec.values(LIMITS.songs)),
  share: constantFrom(...Rec.values(LIMITS.share)),
  baseline: constantFrom(...Rec.values(LIMITS.baseline)),
  seen: constantFrom(...Rec.values(LIMITS.seen)),
});

oracleProperty({
  id: "fumx-rules.habits.found",
  owns: ["src/find-habits/habits.ts#habitsOf"],
  law: {
    statement:
      "The habits of songs are the chord changes that enough of the songs share, that the songs usually make after that context and that the baseline rarely makes, with every place where they are heard, the most shared first",
    authority: "libs/fumx-rules/README.md#find-the-habits-of-a-style",
    limits: "a change is judged by the longest context that the baseline has seen often enough",
  },
  histories: {
    arbitrary: record({
      songs: array(written, { maxLength: MOST.songs }),
      limits: givenLimits,
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["a habit", "two habits", "a context of two chords", "no habit"],
    fixed: [
      {
        name: "a change that two songs share, three times in all",
        history: {
          songs: [
            { name: "one", tokens: ["I", "VIm", "IV", "V", "I"] },
            { name: "two", tokens: ["I", "VIm", "IV", "V", "I", "VIm"] },
          ],
          limits: {
            songs: LIMITS.songs.two,
            share: LIMITS.share.third,
            baseline: LIMITS.baseline.rare,
            seen: LIMITS.seen.some,
          },
        },
      },
      {
        name: "the habit of three songs before the habit of two",
        history: {
          songs: [
            { name: "one", tokens: ["I", "VIm", "V", "I", "V", "I"] },
            { name: "two", tokens: ["I", "VIm", "V", "I", "V", "I"] },
            { name: "three", tokens: ["I", "V", "I"] },
          ],
          limits: {
            songs: LIMITS.songs.two,
            share: LIMITS.share.third,
            baseline: LIMITS.baseline.rare,
            seen: LIMITS.seen.many,
          },
        },
      },
    ],
  },
  model: habitsIn,
  reached: (_plan, _trace, expected) =>
    statesOf({
      "a habit": expected.length > NO_HABITS,
      "two habits": expected.length > LONE_HABIT,
      "a context of two chords": pipe(
        expected,
        Arr.some(({ context }) => Str.includes(" ")(context)),
      ),
      "no habit": Arr.isReadonlyArrayEmpty(expected),
    }),
  driver: ({ songs, limits }, observe) => {
    const styleSongs = pipe(songs, Arr.map(styleSongOf));
    observe("habits", habitsOf({ songs: styleSongs, baseline: BASELINE, limits }));
  },
  check: (_plan, observations, expected) =>
    differs("habits", "the songs have these habits", observations, [
      { checkpoint: "habits", value: expected },
    ]) ?? pass,
});

/** @hime5 fumx-rules.find-habits.habits-test.tempos */
const TEMPOS = { silent: 0, plain: 120 };

/** @hime5 fumx-rules.find-habits.habits-test.first-bar */
const FIRST_BAR = 2;

/** @hime5 fumx-rules.find-habits.habits-test.tempo */
const tempo = constantFrom(...Rec.values(TEMPOS));

oracleProperty({
  id: "fumx-rules.habits.unreadable",
  owns: ["src/find-habits/read.ts#styleSongFromText"],
  law: {
    statement:
      "A song that fumx cannot read is refused with its name and the place and the reason of every fault",
    authority: "libs/fumx-rules/README.md#find-the-habits-of-a-style",
    limits: "the only fault is a tempo of zero",
  },
  histories: {
    arbitrary: record({
      name: constantFrom(...NAMES),
      tempos: array(tempo, { maxLength: MOST.bars }),
    }),
    runs: READ_RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["refused", "read"],
    fixed: [
      { name: "two faults", history: { name: "one", tempos: [TEMPOS.silent, TEMPOS.silent] } },
    ],
  },
  model: ({ name, tempos }) => {
    const faults = pipe(
      tempos,
      Arr.map((bpm, index) => ({ bpm, line: index + FIRST_BAR })),
      Arr.filter(({ bpm }) => bpm === TEMPOS.silent),
      Arr.map(({ line }) => `${String(line)}:21 0bpm は使えません。0 より大きい値を書きます`),
    );
    return Option.match(Arr.head(faults), {
      onNone: () => name,
      onSome: () => `${name} is not a song fumx can read: ${Arr.join(faults, ", ")}`,
    });
  },
  reached: ({ name }, _trace, expected) =>
    statesOf({ refused: expected !== name, read: expected === name }),
  driver: ({ name, tempos }, observe) => {
    const bars = pipe(
      tempos,
      Arr.map((bpm) => `bar meter 4/4 tempo ${String(bpm)}bpm {}`),
    );
    const text = Arr.join(['song "test"', ...bars], "\n");
    return Effect.runPromise(
      Effect.gen(function* observed() {
        const outcome = yield* Effect.match(styleSongFromText({ name, text }), {
          onFailure: ({ message }) => message,
          onSuccess: (song) => song.name,
        });
        observe("outcome", outcome);
      }),
    );
  },
  check: (_plan, observations, expected) =>
    differs("outcome", "the song is read or refused with this reason", observations, [
      { checkpoint: "outcome", value: expected },
    ]) ?? pass,
});

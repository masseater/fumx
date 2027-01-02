import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Order, Record as Rec, pipe } from "effect";
import { array, constantFrom, record } from "fast-check";

import { mixHabitsOf } from "./mix-habits.ts";

/** @hime5 fumx-rules.find-habits.mix-habits-test.runs */
const RUNS = 300;

/** @hime5 fumx-rules.find-habits.mix-habits-test.no-habits */
const NO_HABITS = 0;

/** @hime5 fumx-rules.find-habits.mix-habits-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx-rules.find-habits.mix-habits-test.lone-habit */
const LONE_HABIT = 1;

/** @hime5 fumx-rules.find-habits.mix-habits-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx-rules.find-habits.mix-habits-test.most */
const MOST = { songs: 4, facts: 6 };

/** @hime5 fumx-rules.find-habits.mix-habits-test.column */
const COLUMN = 9;

/** @hime5 fumx-rules.find-habits.mix-habits-test.names */
const NAMES = ["first", "second", "third"] as const;

/** @hime5 fumx-rules.find-habits.mix-habits-test.bars */
const BARS = { first: 1, second: 2, last: 8 };

/** @hime5 fumx-rules.find-habits.mix-habits-test.shared */
const SHARED = { any: 1, two: 2, all: 3 };

/** @hime5 fumx-rules.find-habits.mix-habits-test.songs-first */
const SONGS_FIRST = 1000;

/** @hime5 fumx-rules.find-habits.mix-habits-test.found */
const FOUND = [
  {
    key: "bass volume -3dB from loudest",
    habit: { type: "level", track: "bass", decibels: -3 },
  },
  { key: "lead pan 50%", habit: { type: "pan", track: "lead", pan: 0.5 } },
  { key: "lead pan -25%", habit: { type: "pan", track: "lead", pan: -0.25 } },
  {
    key: "kit send reverb 30%",
    habit: { type: "send", track: "kit", bus: "reverb", amount: 0.3 },
  },
  {
    key: "pad volume ↑ before section",
    habit: { type: "move", track: "pad", parameter: "volume", direction: "up", edge: "before" },
  },
  {
    key: "pad volume ↓ after section",
    habit: { type: "move", track: "pad", parameter: "volume", direction: "down", edge: "after" },
  },
] as const;

const [LEVEL, PAN, , SEND] = FOUND;

/** @hime5 fumx-rules.find-habits.mix-habits-test.setting */
const setting = record({
  fact: constantFrom(...FOUND),
  bar: constantFrom(...Rec.values(BARS)),
});

/** @hime5 fumx-rules.find-habits.mix-habits-test.enough */
const enough = constantFrom(...Rec.values(SHARED));

/** @hime5 fumx-rules.find-habits.mix-habits-test.mixed-song */
const mixedSong = record({
  name: constantFrom(...NAMES),
  facts: array(setting, { maxLength: MOST.facts }),
});

oracleProperty({
  id: "fumx-rules.mix-habits.found",
  owns: ["src/find-habits/mix-habits.ts#mixHabitsOf", "src/mix-habit.ts#mixKeyOf"],
  law: {
    statement:
      "The mix habits of songs are the settings and moves that enough of the songs share, with every place where they are set, the most shared first",
    authority: "libs/fumx-rules/README.md#find-the-habits-of-a-style",
    limits: "the settings and moves are the ones that the mix reader finds",
  },
  histories: {
    arbitrary: record({
      songs: array(mixedSong, { maxLength: MOST.songs }),
      minSongs: enough,
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["a habit", "two habits", "no habit"],
    fixed: [
      {
        name: "a pan of three songs before a level that two songs set three times",
        history: {
          songs: [
            {
              name: "first",
              facts: [
                { fact: LEVEL, bar: BARS.first },
                { fact: PAN, bar: BARS.second },
                { fact: SEND, bar: BARS.last },
              ],
            },
            {
              name: "second",
              facts: [
                { fact: LEVEL, bar: BARS.second },
                { fact: LEVEL, bar: BARS.last },
                { fact: PAN, bar: BARS.first },
              ],
            },
            { name: "third", facts: [{ fact: PAN, bar: BARS.last }] },
          ],
          minSongs: SHARED.two,
        },
      },
    ],
  },
  model: ({ songs, minSongs }) => {
    const seen = pipe(
      songs,
      Arr.flatMap(({ name, facts }) =>
        pipe(
          facts,
          Arr.map(({ fact, bar }) => ({
            fact,
            place: { song: name, bar, line: bar, column: COLUMN },
          })),
        ),
      ),
    );
    return pipe(
      seen,
      Arr.dedupeWith((one, other) => one.fact.key === other.fact.key),
      Arr.map(({ fact }) => {
        const evidence = pipe(
          seen,
          Arr.filter((one) => one.fact.key === fact.key),
          Arr.map(({ place }) => place),
        );
        const names = pipe(
          evidence,
          Arr.map(({ song }) => song),
        );
        return { ...fact, songs: new Set(names).size, count: evidence.length, evidence };
      }),
      Arr.filter((found) => found.songs >= minSongs),
      Arr.sortWith((found) => found.songs * SONGS_FIRST + found.count, Order.flip(Order.Number)),
    );
  },
  reached: (_plan, _trace, expected) =>
    pipe(
      {
        "a habit": expected.length > NO_HABITS,
        "two habits": expected.length > LONE_HABIT,
        "no habit": Arr.isReadonlyArrayEmpty(expected),
      },
      Rec.filter(Boolean),
      Rec.keys,
    ),
  driver: ({ songs, minSongs }, observe) => {
    const styleSongs = pipe(
      songs,
      Arr.map(({ name, facts }) => ({
        name,
        steps: [],
        mix: pipe(
          facts,
          Arr.map(({ fact, bar }) => ({
            habit: fact.habit,
            place: { bar, line: bar, column: COLUMN },
          })),
        ),
      })),
    );
    observe("habits", mixHabitsOf({ songs: styleSongs, minSongs }));
  },
  check: (_plan, observations, expected) =>
    differs("habits", "the songs share these settings and moves", observations, [
      { checkpoint: "habits", value: expected },
    ]) ?? pass,
});

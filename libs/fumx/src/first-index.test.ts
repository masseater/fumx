import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Effect, Order, Record as Rec, pipe } from "effect";
import { array, integer, record } from "fast-check";

import { firstIndexIn } from "./first-index.ts";

/** @hime5 fumx.first-index-test.runs */
const RUNS = 200;

/** @hime5 fumx.first-index-test.none */
const NONE = 0;

/** @hime5 fumx.first-index-test.one */
const ONE = 1;

/** @hime5 fumx.first-index-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [ONE];

/** @hime5 fumx.first-index-test.most */
const MOST = { ticks: 40, items: 24 };

/** @hime5 fumx.first-index-test.tick */
const tick = integer({ min: NONE, max: MOST.ticks });

oracleProperty({
  id: "fumx.first-index",
  owns: ["src/first-index.ts#firstIndexIn"],
  law: {
    statement:
      "In a list in order, the index is the one of the first value that reaches the asked one, and the length of the list when none does",
    authority: "libs/fumx/skills/write-lint-rules/SKILL.md",
    limits: "lists of up to 24 whole numbers, with equal ones among them",
  },
  histories: {
    arbitrary: record({ ticks: array(tick, { maxLength: MOST.items }), asked: tick }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["an empty list", "nothing reached", "all reached", "some reached"],
  },
  model: ({ ticks, asked }) => {
    const before = pipe(
      ticks,
      Arr.filter((found) => found < asked),
    );
    return before.length;
  },
  reached: ({ ticks }, _trace, index) =>
    pipe(
      {
        "an empty list": ticks.length === NONE,
        "nothing reached": index > NONE && index === ticks.length,
        "all reached": index === NONE && ticks.length > NONE,
        "some reached": index > NONE && index < ticks.length,
      },
      Rec.filter(Boolean),
      Rec.keys,
    ),
  driver: ({ ticks, asked }, observe) =>
    Effect.runPromise(
      Effect.sync(() => {
        const inOrder = Arr.sort(ticks, Order.Number);
        observe(
          "index",
          firstIndexIn(inOrder)((found) => found >= asked),
        );
      }),
    ),
  check: (_history, observations, expected) =>
    differs("index", "the first that reaches", observations, [
      { checkpoint: "index", value: expected },
    ]) ?? pass,
});

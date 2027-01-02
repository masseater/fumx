import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Effect, Option, Record as Rec, pipe } from "effect";
import { array, boolean, constantFrom, record } from "fast-check";
import type { Arbitrary } from "fast-check";

import { unreadElementsOf } from "./unread-elements.ts";

/** @hime5 fumx.convert-als.unwritten-test.runs */
const RUNS = 200;

/** @hime5 fumx.convert-als.unwritten-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx.convert-als.unwritten-test.own-name */
const OWN_NAME = 1;

/** @hime5 fumx.convert-als.unwritten-test.lone-node */
const LONE_NODE = 1;

/** @hime5 fumx.convert-als.unwritten-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx.convert-als.unwritten-test.most */
const MOST = { children: 4 };

/** @hime5 fumx.convert-als.unwritten-test.frozen */
const FROZEN = "FreezeSequencer";

/** @hime5 fumx.convert-als.unwritten-test.session */
const SESSION = "ClipSlotList";

/** @hime5 fumx.convert-als.unwritten-test.places */
const PLACES = ["Events", "MidiTrack", SESSION, FROZEN] as const;

/** @hime5 fumx.convert-als.unwritten-test.counted */
const COUNTED = ["AudioClip", "MidiClip", "ClipEnvelope", "PerNoteEventList"] as const;

/** @hime5 fumx.convert-als.unwritten-test.names */
const NAMES: Readonly<Record<string, string>> = {
  "arranged AudioClip": "audioClip",
  "arranged ClipEnvelope": "clipEnvelope",
  "arranged PerNoteEventList": "noteExpression",
  "session AudioClip": "sessionClip",
  "session MidiClip": "sessionClip",
};

/** @hime5 fumx.convert-als.unwritten-test.element */
interface Element {
  readonly name: string;
  readonly isListed: boolean;
  readonly children: readonly Element[];
}

/** @hime5 fumx.convert-als.unwritten-test.names-arbitrary */
const names = constantFrom(...PLACES, ...COUNTED);

const listOf = (children: Arbitrary<readonly Element[]>): Arbitrary<readonly Element[]> => {
  const element = record({ name: names, isListed: boolean(), children });
  return array(element, { maxLength: MOST.children });
};

/** @hime5 fumx.convert-als.unwritten-test.deepest */
const deepest = listOf(constantFrom<readonly Element[]>([]));

/** @hime5 fumx.convert-als.unwritten-test.deep */
const deep = listOf(deepest);

/** @hime5 fumx.convert-als.unwritten-test.elements */
const elements = listOf(listOf(deep));

const pathsIn =
  (above: readonly string[]) =>
  (children: readonly Element[]): readonly (readonly string[])[] =>
    pipe(
      children,
      Arr.flatMap((child) => {
        const path = [...above, child.name];
        return [path, ...pathsIn(path)(child.children)];
      }),
    );

const viewOf = (above: readonly string[]): string =>
  Option.match(
    Option.liftPredicate("session", () => Arr.contains(above, SESSION)),
    { onNone: () => "arranged", onSome: (view) => view },
  );

const countedIn = (path: readonly string[]): readonly string[] => {
  const above = Arr.dropRight(path, OWN_NAME);
  return pipe(
    Arr.takeRight(path, OWN_NAME),
    Arr.filter(() => !Arr.contains(path, FROZEN)),
    Arr.flatMap((name) => Option.toArray(Rec.get(NAMES, `${viewOf(above)} ${name}`))),
  );
};

const treeOf = (children: readonly Element[]): Readonly<Record<string, unknown>> =>
  pipe(
    children,
    Arr.groupBy(({ name }) => name),
    Rec.map((same) => {
      const nodes = pipe(
        same,
        Arr.map((child) => ({ Name: child.name, ...treeOf(child.children) })),
      );
      const [{ isListed }] = same;
      return pipe(
        Arr.head(nodes),
        Option.filter(() => nodes.length === LONE_NODE && !isListed),
        Option.getOrElse(() => nodes),
      );
    }),
  );

oracleProperty({
  id: "fumx.convert-als.unread",
  owns: ["src/convert-als/unread-elements.ts#unreadElementsOf"],
  law: {
    statement:
      "Every audio clip, clip envelope and list of note expression of the arrangement and every clip of the session view counts once, wherever it sits, and nothing in a frozen copy counts",
    authority: "libs/fumx/src/convert-als/unwritten.ts",
    limits: "elements without a name of their own in the count are left out of it",
  },
  histories: {
    arbitrary: elements,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["a frozen copy", "a clip of the session view", "a clip of the arrangement"],
  },
  model: (children) =>
    pipe(
      pathsIn([])(children),
      Arr.flatMap(countedIn),
      Arr.groupBy((name) => name),
      Rec.map((same) => same.length),
    ),
  reached: (children, _trace, counts) => {
    const paths = pathsIn([])(children);
    return pipe(
      {
        "a frozen copy": pipe(
          paths,
          Arr.some((path) => Arr.contains(Arr.dropRight(path, OWN_NAME), FROZEN)),
        ),
        "a clip of the session view": Rec.has(counts, "sessionClip"),
        "a clip of the arrangement": Rec.has(counts, "audioClip"),
      },
      Rec.filter(Boolean),
      Rec.keys,
    );
  },
  driver: (children, observe) =>
    Effect.runPromise(
      Effect.sync(() => {
        observe("counts", unreadElementsOf(treeOf(children)));
      }),
    ),
  check: (_children, observations, expected) =>
    differs("counts", "the elements that are not kept", observations, [
      { checkpoint: "counts", value: expected },
    ]) ?? pass,
});

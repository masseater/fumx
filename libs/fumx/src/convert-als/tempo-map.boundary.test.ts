import { NodeFileSystem, NodePath } from "@effect/platform-node-shared";
import { expect, layer } from "@effect/vitest";
import {
  Array as Arr,
  Effect,
  Exit,
  FileSystem,
  Layer,
  Number as Num,
  Option,
  Path,
  Schema,
  pipe,
} from "effect";

import type { From } from "#/from.ts";

import cases from "./fixtures/dawtool/cases.json" with { type: "json" };
import { readAlsDocument } from "./live-set.ts";
import type { LiveSet } from "./live-set.ts";
import { locatorsOf, tempoEnvelopeOf, tempoPointsOf, tempoSegmentsOf } from "./tempo-map.ts";
import type { TempoSegment } from "./tempo-map.ts";

/** @hime5 fumx.test.tempo-map.seconds-per-minute */
const SECONDS_PER_MINUTE = 60;

/** @hime5 fumx.test.tempo-map.segment-step */
const SEGMENT_STEP = 1;

/** @hime5 fumx.test.tempo-map.no-time */
const NO_TIME = 0;

const secondsIn =
  (segments: readonly TempoSegment[], beat: number) =>
  (segment: TempoSegment, index: number): number => {
    const nextBeat = pipe(
      Arr.get(segments, index + SEGMENT_STEP),
      Option.map((next) => next.beat),
      Option.getOrElse(() => Number.POSITIVE_INFINITY),
    );
    if (beat <= segment.beat) {
      return NO_TIME;
    }
    const end = Math.min(beat, nextBeat);
    return Option.match(segment.target, {
      onNone: () => (SECONDS_PER_MINUTE * (end - segment.beat)) / segment.bpm,
      onSome: (target) => {
        const slope = (target - segment.bpm) / (nextBeat - segment.beat);
        const reached = segment.bpm + slope * (end - segment.beat);
        return (SECONDS_PER_MINUTE / slope) * Math.log(reached / segment.bpm);
      },
    });
  };

const secondsAt =
  (segments: readonly TempoSegment[]): From<number, number> =>
  (beat) =>
    pipe(segments, Arr.map(secondsIn(segments, beat)), Num.sumAll);

/** @hime5 fumx.test.tempo-map.digits */
const DIGITS = 5;

/** @hime5 fumx.test.tempo-map.files */
const files = Layer.mergeAll(NodeFileSystem.layer, NodePath.layer);

/** @hime5 fumx.test.tempo-map.tempo-point-schema */
const TempoPointSchema = Schema.Tuple([Schema.Finite, Schema.Finite]);

/** @hime5 fumx.test.tempo-map.marker-schema */
const MarkerSchema = Schema.Tuple([Schema.Finite, Schema.String]);

/** @hime5 fumx.test.tempo-map.case-schema */
const CaseSchema = Schema.Struct({
  name: Schema.String,
  file: Schema.String,
  theoretical: Schema.Boolean,
  unreadable: Schema.Boolean,
  tempo: TempoPointSchema.pipe(Schema.Array, Schema.NullOr),
  markers: MarkerSchema.pipe(Schema.Array, Schema.NullOr),
});

type Case = typeof CaseSchema.Type;

const isCases = Schema.is(Schema.Array(CaseSchema));

/** @hime5 fumx.test.tempo-map.typed-cases */
const typedCases: readonly Case[] = pipe(
  Option.liftPredicate(cases, isCases),
  Option.getOrElse((): readonly Case[] => []),
);

const bytesOf = Effect.fn(function* bytesOf(file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const fixture = yield* path.fromFileUrl(new URL(`fixtures/dawtool/${file}`, import.meta.url));
  return yield* fileSystem.readFile(fixture);
});

const expectTempo = (liveSet: LiveSet, tempo: Case["tempo"]): void => {
  for (const expected of Option.toArray(Option.fromNullishOr(tempo))) {
    const envelope = tempoEnvelopeOf(liveSet);

    expect(
      pipe(
        envelope,
        Arr.map((point) => point.beat),
      ),
    ).toStrictEqual(
      pipe(
        expected,
        Arr.map(([beat]) => beat),
      ),
    );

    for (const [point, [, value]] of Arr.zip(envelope, expected)) {
      expect(point.value).toBeCloseTo(value, DIGITS);
    }
  }
};

const expectMarkers = (liveSet: LiveSet, test: Case): void => {
  for (const expected of Option.toArray(Option.fromNullishOr(test.markers))) {
    const locators = locatorsOf(liveSet);

    expect(
      pipe(
        locators,
        Arr.map((locator) => locator.name),
      ),
    ).toStrictEqual(
      pipe(
        expected,
        Arr.map(([, name]) => name),
      ),
    );

    if (test.theoretical) {
      const at = secondsAt(tempoSegmentsOf(tempoPointsOf(liveSet)));
      for (const [locator, [seconds]] of Arr.zip(locators, expected)) {
        expect(at(locator.beat)).toBeCloseTo(seconds, DIGITS);
      }
    }
  }
};

const readable: readonly Case[] = pipe(
  typedCases,
  Arr.filter((each) => !each.unreadable),
);

const unreadable: readonly Case[] = pipe(
  typedCases,
  Arr.filter((each) => each.unreadable),
);

layer(files)("dawtool Live Sets", (it) => {
  it("reads every case of the fixture list", () => {
    expect(isCases(cases)).toBe(true);
  });

  it.effect.each(unreadable)("$name rejects the file", ({ file }) =>
    Effect.gen(function* rejected() {
      const bytes = yield* bytesOf(file);
      const exit = yield* Effect.exit(readAlsDocument(bytes));

      expect(Exit.isFailure(exit)).toBe(true);
    }),
  );

  it.effect.each(readable)("$name reads the tempo and the markers", (test) =>
    Effect.gen(function* read() {
      const bytes = yield* bytesOf(test.file);
      const { document } = yield* readAlsDocument(bytes);
      expectTempo(document.Ableton.LiveSet, test.tempo);
      expectMarkers(document.Ableton.LiveSet, test);
    }),
  );
});

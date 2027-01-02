import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Effect, Number as Num, Option, Order, Record as Rec, pipe } from "effect";
import { array, boolean, constantFrom, integer, oneof, record } from "fast-check";
import type { Arbitrary } from "fast-check";

import { notesOfClip } from "./clips.ts";
import type { AlsClip } from "./live-set.ts";

/** @hime5 fumx.convert-als.clips-test.runs */
const RUNS = 200;

/** @hime5 fumx.convert-als.clips-test.no-length */
const NO_LENGTH = 0;

/** @hime5 fumx.convert-als.clips-test.no-notes */
const NO_NOTES = 0;

/** @hime5 fumx.convert-als.clips-test.clip-start */
const CLIP_START = 0;

/** @hime5 fumx.convert-als.clips-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx.convert-als.clips-test.shortest-note */
const SHORTEST_NOTE = 1;

/** @hime5 fumx.convert-als.clips-test.end-step */
const END_STEP = 1;

/** @hime5 fumx.convert-als.clips-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx.convert-als.clips-test.most */
const MOST = { notes: 8, rare: 8 };

/** @hime5 fumx.convert-als.clips-test.grid */
const GRID = 4;

/** @hime5 fumx.convert-als.clips-test.tenths */
const TENTHS = 10;

/** @hime5 fumx.convert-als.clips-test.rounds-up */
const ROUNDS_UP = 5;

/** @hime5 fumx.convert-als.clips-test.default-release */
const DEFAULT_RELEASE = 64;

/** @hime5 fumx.convert-als.clips-test.hour */
const HOUR = 120_000;

/** @hime5 fumx.convert-als.clips-test.pitches */
const PITCHES = Rec.values({ low: 36, middle: 60, third: 64, fifth: 67 });

/** @hime5 fumx.convert-als.clips-test.note */
interface Note {
  readonly at: number;
  readonly length: number;
  readonly midi: number;
  readonly velocity: number;
  readonly release: Option.Option<number>;
  readonly isEnabled: boolean;
}

/** @hime5 fumx.convert-als.clips-test.clip */
interface Clip {
  readonly start: number;
  readonly length: number;
  readonly loopStart: number;
  readonly loopLength: number;
  readonly marker: number;
  readonly isLooped: boolean;
  readonly isDisabled: boolean;
  readonly notes: readonly Note[];
}

/** @hime5 fumx.convert-als.clips-test.sounding */
interface Sounding {
  readonly beat: number;
  readonly length: number;
  readonly midi: number;
  readonly velocity: number;
  readonly release: number;
}

/** @hime5 fumx.convert-als.clips-test.tenths-arbitrary */
const tenths = oneof(integer({ min: 1, max: 1270 }), constantFrom(CLIP_START));

/** @hime5 fumx.convert-als.clips-test.mostly */
const mostly = oneof({ arbitrary: constantFrom(true), weight: MOST.rare }, constantFrom(false));

/** @hime5 fumx.convert-als.clips-test.seldom */
const seldom = oneof({ arbitrary: constantFrom(false), weight: MOST.rare }, constantFrom(true));

/** @hime5 fumx.convert-als.clips-test.releases */
const releases = oneof(
  tenths.map((value) => Option.some(value)),
  constantFrom(Option.none<number>()),
);

/** @hime5 fumx.convert-als.clips-test.notes */
const notes = array(
  record({
    at: integer({ min: -4, max: 20 }),
    length: integer({ min: 0, max: 8 }),
    midi: constantFrom(...PITCHES),
    velocity: tenths,
    release: releases,
    isEnabled: mostly,
  }),
  { maxLength: MOST.notes },
);

/** @hime5 fumx.convert-als.clips-test.lengths */
const lengths = oneof({ arbitrary: integer({ min: 0, max: 40 }), weight: 40 }, constantFrom(HOUR));

/** @hime5 fumx.convert-als.clips-test.loop-lengths */
const loopLengths = oneof(
  { arbitrary: integer({ min: 1, max: 12 }), weight: MOST.rare },
  constantFrom(NO_LENGTH),
);

const clips: Arbitrary<Clip> = record({
  start: integer({ min: 0, max: 16 }),
  length: lengths,
  loopStart: integer({ min: -4, max: 8 }),
  loopLength: loopLengths,
  marker: integer({ min: -16, max: 16 }),
  isLooped: boolean(),
  isDisabled: seldom,
  notes,
});

const comesRound = ({ isLooped, loopLength }: Clip): boolean => isLooped && loopLength > NO_LENGTH;

const positionAt =
  (clip: Clip) =>
  (step: number): number => {
    if (!comesRound(clip)) {
      return clip.loopStart + step;
    }
    const passed = (clip.marker + step) % clip.loopLength;
    return clip.loopStart + ((passed + clip.loopLength) % clip.loopLength);
  };

const heldIn = (clip: Clip, step: number, note: Note): number =>
  pipe(
    Arr.makeBy(Math.max(note.length, SHORTEST_NOTE), (passed) => passed),
    Arr.takeWhile(
      (passed) =>
        passed < note.length &&
        step + passed < clip.length &&
        positionAt(clip)(step + passed) === note.at + passed,
    ),
  ).length;

const nearest = (value: number): number => Math.floor((value + ROUNDS_UP) / TENTHS);

const releaseOf = ({ release }: Note): number =>
  pipe(
    release,
    Option.filter((value) => value !== NO_LENGTH),
    Option.match({ onNone: () => DEFAULT_RELEASE, onSome: nearest }),
  );

const byPitch = Order.mapInput(Order.Number, ({ midi }: Note) => midi);

const soundingIn = (clip: Clip): readonly Sounding[] => {
  const position = positionAt(clip);
  const enabled = pipe(
    clip.notes,
    Arr.filter(({ isEnabled }) => isEnabled && !clip.isDisabled),
    Arr.sortBy(byPitch),
  );
  return pipe(
    Arr.makeBy(clip.length + END_STEP, (step) => step),
    Arr.filter((step) => step < clip.length),
    Arr.flatMap((step) =>
      pipe(
        enabled,
        Arr.filter(({ at }) => at === position(step)),
        Arr.map((note) => ({
          beat: (clip.start + step) / GRID,
          length: heldIn(clip, step, note) / GRID,
          midi: note.midi,
          velocity: nearest(note.velocity),
          release: releaseOf(note),
        })),
      ),
    ),
  );
};

const flagOf = (isSet: boolean): AlsClip["Loop"]["LoopOn"]["Value"] =>
  Option.match(
    Option.liftPredicate("true" as const, () => isSet),
    { onNone: () => "false", onSome: (flag) => flag },
  );

/** @hime5 fumx.convert-als.clips-test.live-note */
interface LiveNote {
  readonly Time: number;
  readonly Duration: number;
  readonly Velocity: number;
  readonly OffVelocity?: number;
  readonly IsEnabled: ReturnType<typeof flagOf>;
}

const eventOf = ({ at, length, velocity, release, isEnabled }: Note): LiveNote => ({
  Time: at / GRID,
  Duration: length / GRID,
  Velocity: velocity / TENTHS,
  IsEnabled: flagOf(isEnabled),
  ...pipe(
    release,
    Option.match({ onNone: () => ({}), onSome: (value) => ({ OffVelocity: value / TENTHS }) }),
  ),
});

const liveClipOf = (clip: Clip): AlsClip => {
  const keyTracks = pipe(
    PITCHES,
    Arr.map((midi) => ({
      MidiKey: { Value: midi },
      Notes: {
        MidiNoteEvent: pipe(
          clip.notes,
          Arr.filter((note) => note.midi === midi),
          Arr.map(eventOf),
        ),
      },
    })),
  );
  return {
    CurrentStart: { Value: clip.start / GRID },
    CurrentEnd: { Value: (clip.start + clip.length) / GRID },
    Loop: {
      LoopStart: { Value: clip.loopStart / GRID },
      LoopEnd: { Value: (clip.loopStart + clip.loopLength) / GRID },
      StartRelative: { Value: clip.marker / GRID },
      LoopOn: { Value: flagOf(clip.isLooped) },
    },
    Disabled: { Value: flagOf(clip.isDisabled) },
    Notes: { KeyTracks: { KeyTrack: keyTracks } },
  };
};

const LONG: Clip = {
  start: 0,
  length: HOUR,
  loopStart: 0,
  loopLength: 4,
  marker: 0,
  isLooped: true,
  isDisabled: false,
  notes: [{ at: 0, length: 2, midi: 60, velocity: 1000, release: Option.none(), isEnabled: true }],
};

oracleProperty({
  id: "fumx.convert-als.clips",
  owns: ["src/convert-als/clips.ts#notesOfClip"],
  law: {
    statement:
      "A clip plays each enabled note whenever its position passes the note, until the note, the loop or the clip ends, and its position starts at the start marker inside the loop and comes round at the end of the loop",
    authority: "libs/fumx/src/convert-als/clips.ts",
    limits: "times on a grid of quarter beats",
  },
  histories: {
    arbitrary: clips,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: [
      "a loop that comes round",
      "a marker outside the loop",
      "a loop without length",
      "a note that is cut",
      "a disabled note",
      "a disabled clip",
    ],
    fixed: [{ name: "a short loop for an hour", history: LONG }],
  },
  model: soundingIn,
  reached: (clip, _trace, sounding) => {
    const isPlaying = sounding.length > NO_NOTES;
    const isRound = comesRound(clip) && isPlaying;
    const lengthsOf = pipe(
      clip.notes,
      Arr.map(({ length }) => length / GRID),
    );
    return pipe(
      {
        "a loop that comes round": isRound && clip.length > clip.loopLength,
        "a marker outside the loop":
          isRound && !Num.between(clip.marker, { minimum: CLIP_START, maximum: clip.loopLength }),
        "a loop without length": clip.isLooped && isPlaying && clip.loopLength === NO_LENGTH,
        "a note that is cut": pipe(
          sounding,
          Arr.some(({ length }) => !Arr.contains(lengthsOf, length)),
        ),
        "a disabled note":
          isPlaying &&
          pipe(
            clip.notes,
            Arr.some(({ isEnabled }) => !isEnabled),
          ),
        "a disabled clip": clip.isDisabled && clip.notes.length > NO_NOTES,
      },
      Rec.filter(Boolean),
      Rec.keys,
    );
  },
  driver: (clip, observe) =>
    Effect.runPromise(
      Effect.sync(() => {
        observe("notes", notesOfClip(liveClipOf(clip)));
      }),
    ),
  check: (_clip, observations, expected) =>
    differs("notes", "the notes that sound", observations, [
      { checkpoint: "notes", value: expected },
    ]) ?? pass,
});

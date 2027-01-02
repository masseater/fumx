import { Array as Arr, Option, Order, pipe } from "effect";

import type { From } from "#/from.ts";

import { flags } from "./live-set.ts";
import type { AlsClip } from "./live-set.ts";

/** @hime5 fumx.clips.no-length */
const NO_LENGTH = 0;

/** @hime5 fumx.clips.on-grid */
const ON_GRID = 0;

/** @hime5 fumx.clips.clip-start */
const CLIP_START = 0;

/** @hime5 fumx.clips.played-note */
export interface PlayedNote {
  readonly beat: number;
  readonly length: number;
  readonly midi: number;
  readonly velocity: number;
  readonly release: number;
}

/** @hime5 fumx.clips.pass */
interface Pass {
  readonly at: number;
  readonly from: number;
  readonly to: number;
}

/** @hime5 fumx.clips.source-note */
interface SourceNote {
  readonly time: number;
  readonly end: number;
  readonly midi: number;
  readonly velocity: number;
  readonly release: number;
}

/** @hime5 fumx.clips.default-release */
const DEFAULT_RELEASE = 64;

const modulo = (value: number, size: number): number => ((value % size) + size) % size;

const passesOf: From<AlsClip, readonly Pass[]> = (clip) => {
  const start = clip.CurrentStart.Value;
  const length = clip.CurrentEnd.Value - start;
  const loopStart = clip.Loop.LoopStart.Value;
  const loopLength = clip.Loop.LoopEnd.Value - loopStart;
  if (clip.Loop.LoopOn.Value === flags().off || loopLength <= NO_LENGTH) {
    return [{ at: start, from: loopStart, to: loopStart + length }];
  }
  const first = loopStart + modulo(clip.Loop.StartRelative.Value, loopLength);
  return Arr.unfold({ elapsed: CLIP_START, from: first }, ({ elapsed, from }) => {
    if (elapsed >= length) {
      return Option.none();
    }
    const span = Math.min(clip.Loop.LoopEnd.Value - from, length - elapsed);
    const pass: Pass = { at: start + elapsed, from, to: from + span };
    return Option.some([pass, { elapsed: elapsed + span, from: loopStart }] as const);
  });
};

const releaseOf = (offVelocity: number | undefined): number =>
  pipe(
    Option.fromUndefinedOr(offVelocity),
    Option.filter((off) => off !== ON_GRID),
    Option.match({ onNone: () => DEFAULT_RELEASE, onSome: Math.round }),
  );

const sourceNotesOf: From<AlsClip, readonly SourceNote[]> = (clip) =>
  pipe(
    clip.Notes.KeyTracks.KeyTrack ?? [],
    Arr.flatMap((keyTrack) =>
      pipe(
        keyTrack.Notes.MidiNoteEvent ?? [],
        Arr.filter((note) => note.IsEnabled !== flags().off),
        Arr.map((note): SourceNote => ({
          time: note.Time,
          end: note.Time + note.Duration,
          midi: keyTrack.MidiKey.Value,
          velocity: Math.round(note.Velocity),
          release: releaseOf(note.OffVelocity),
        })),
      ),
    ),
  );

const inPass =
  (notes: readonly SourceNote[]): From<Pass, readonly PlayedNote[]> =>
  (pass) =>
    pipe(
      notes,
      Arr.filter((note) => note.time >= pass.from && note.time < pass.to),
      Arr.map((note): PlayedNote => ({
        beat: pass.at + note.time - pass.from,
        length: Math.min(note.end, pass.to) - note.time,
        midi: note.midi,
        velocity: note.velocity,
        release: note.release,
      })),
    );

const byStartThenPitch = Order.combine(
  Order.mapInput(Order.Number, (note: PlayedNote) => note.beat),
  Order.mapInput(Order.Number, (note: PlayedNote) => note.midi),
);

const isDisabled: From<AlsClip, boolean> = (clip) =>
  Option.exists(Option.fromUndefinedOr(clip.Disabled), (flag) => flag.Value === flags().on);

export const notesOfClip: From<AlsClip, readonly PlayedNote[]> = (clip) => {
  if (isDisabled(clip)) {
    return [];
  }
  const notes = sourceNotesOf(clip);
  return pipe(passesOf(clip), Arr.flatMap(inPass(notes)), Arr.sortBy(byStartThenPitch));
};

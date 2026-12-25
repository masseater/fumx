import { overlapLength } from "@r_masseater/quinvaro";
import { Array as Arr, Function as Func, Option, String as Str, pipe } from "effect";
import { Note as TonalNote } from "tonal";

import { firstIndexIn } from "#/first-index.ts";
import type { Note, Role, Song } from "#/song/index.ts";
import { fractionOf } from "#/ticks.ts";

/** @hime5 fumx.sounding.first-bar */
const FIRST = 1;

/** @hime5 fumx.sounding.span */
export interface Span {
  readonly start: number;
  readonly end: number;
}

/** @hime5 fumx.sounding.sounding */
export interface Sounding extends Span {
  readonly track: string;
  readonly line: number;
  readonly column: number;
  readonly bar: number;
  readonly role: Option.Option<Role>;
  readonly midi: number;
  readonly spelling: string;
  readonly pitchClass: string;
}

/** @hime5 fumx.sounding.cents */
const CENTS = /[+-]\d+c$/u;

const pitchClassOf = (note: Note): string => {
  const written = TonalNote.pitchClass(Str.replace(CENTS, "")(note.spelling));
  if (Str.isNonEmpty(written)) {
    return written;
  }
  return TonalNote.pitchClass(TonalNote.fromMidi(note.midi));
};

export const overlapOf =
  (left: Span) =>
  (right: Span): number =>
    overlapLength(left, right);

const rolesOf = (song: Song): ReadonlyMap<string, Option.Option<Role>> =>
  new Map(
    pipe(
      song.tracks,
      Arr.filter((track) => !track.mixer.muted),
      Arr.reverse,
      Arr.map((track) => [track.name, track.role]),
    ),
  );

export const soundingsOf = Func.memoize((song: Song): readonly Sounding[] => {
  const roles = rolesOf(song);
  return pipe(
    song.notes,
    Arr.flatMap((note) =>
      pipe(
        Option.fromUndefinedOr(roles.get(note.track)),
        Option.map((role) => ({
          track: note.track,
          line: note.sourceLine,
          column: note.sourceColumn,
          bar: note.bar,
          role,
          midi: note.midi,
          spelling: note.spelling,
          pitchClass: pitchClassOf(note),
          start: note.start,
          end: note.start + Math.round(note.length * note.gate),
        })),
        Option.toArray,
      ),
    ),
  );
});

export const endingAfter =
  (spans: readonly Span[]) =>
  (tick: number): number =>
    firstIndexIn(spans)((span) => span.end > tick);

export const startingFrom =
  (spans: readonly Span[]) =>
  (tick: number): number =>
    firstIndexIn(spans)((span) => span.start >= tick);

export const heardIn =
  (windows: readonly Span[]) =>
  (notes: readonly Sounding[]): readonly (readonly Sounding[])[] => {
    const heard = pipe(
      windows,
      Arr.map((): Sounding[] => []),
    );
    const firstOf = endingAfter(windows);
    const beyondOf = startingFrom(windows);
    for (const note of notes) {
      const beyond = beyondOf(note.end);
      for (let index = firstOf(note.start); index < beyond; index += FIRST) {
        Arr.getUnsafe(heard, index).push(note);
      }
    }
    return heard;
  };

/** @hime5 fumx.sounding.position */
interface Position {
  readonly bar: number;
  readonly offset: string;
}

export const positionOf = (song: Song): ((tick: number) => Position) => {
  const nextOf = firstIndexIn(song.bars);
  return (tick) =>
    pipe(
      Arr.get(song.bars, nextOf((bar) => bar.start > tick) - FIRST),
      Option.match({
        onNone: () => ({ bar: FIRST, offset: fractionOf(tick) }),
        onSome: (bar) => ({ bar: bar.index, offset: fractionOf(tick - bar.start) }),
      }),
    );
};

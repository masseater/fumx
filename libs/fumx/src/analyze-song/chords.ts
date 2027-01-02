import { Array as Arr, Function as Func, Option, Order, Record as Rec, Schema, pipe } from "effect";
import { Chord } from "tonal";

import { roles } from "#/song/index.ts";
import type { Song } from "#/song/index.ts";
import { TICKS_PER_WHOLE } from "#/ticks.ts";

import { heardIn, overlapOf, positionOf, soundingsOf } from "./sounding.ts";
import type { Sounding, Span } from "./sounding.ts";

/** @hime5 fumx.chords.downbeat */
const DOWNBEAT = 0;

/** @hime5 fumx.chords.beat-step */
const BEAT_STEP = 1;

/** @hime5 fumx.chords.edges-per-note */
const EDGES = 2;

/** @hime5 fumx.chords.beats-around-an-edge */
const AROUND = Rec.values({ before: -1, at: 0, after: 1, beyond: 2 });

/** @hime5 fumx.chords.held-share */
const HELD_SHARE = 0.25;

/** @hime5 fumx.chords.unknown-symbol */
const UNKNOWN = "?";

/** @hime5 fumx.chords.position-schema */
const PositionSchema = Schema.Struct({ bar: Schema.Int, offset: Schema.String });

/** @hime5 fumx.chords.chord-span-schema */
export const ChordSpanSchema = Schema.Struct({
  from: PositionSchema,
  to: PositionSchema,
  start: Schema.Int,
  end: Schema.Int,
  symbol: Schema.String,
  notes: Schema.Array(Schema.String),
});

export type ChordSpan = typeof ChordSpanSchema.Type;

/** @hime5 fumx.chords.beat-chord */
interface BeatChord extends Span {
  readonly symbol: string;
  readonly notes: readonly string[];
}

const heldIn =
  (window: Span) =>
  (note: Sounding): boolean =>
    overlapOf(note)(window) >= (window.end - window.start) * HELD_SHARE;

const isHarmonic = (note: Sounding): boolean =>
  Option.exists(note.role, (role) => role === roles().bass || role === roles().harmony);

/** @hime5 fumx.chords.octave */
const OCTAVE = 12;

/** @hime5 fumx.chords.unison */
const UNISON = 0;

const samePitchClass = (left: number, right: number): boolean => (left - right) % OCTAVE === UNISON;

const byMidi = Order.mapInput(Order.Number, (note: Sounding) => note.midi);

const harmonicOrAll = (held: readonly Sounding[]): readonly Sounding[] => {
  const harmonic = pipe(held, Arr.filter(isHarmonic));
  if (Arr.isReadonlyArrayNonEmpty(harmonic)) {
    return harmonic;
  }
  return held;
};

const chordNotesIn =
  (window: Span) =>
  (notes: readonly Sounding[]): readonly string[] =>
    pipe(
      notes,
      Arr.filter(heldIn(window)),
      harmonicOrAll,
      (held) => Arr.sort(held, byMidi),
      Arr.dedupeWith((left, right) => samePitchClass(left.midi, right.midi)),
      Arr.map((note) => note.pitchClass),
    );

const spells =
  (notes: readonly string[]) =>
  (symbol: string): boolean => {
    const spelled = Chord.get(symbol).notes;
    return (
      spelled.length === notes.length &&
      pipe(
        spelled,
        Arr.every((note) => Arr.contains(notes, note)),
      )
    );
  };

const symbolOf = (notes: readonly string[]): string => {
  const candidates = Chord.detect(Arr.copy(notes));
  return pipe(
    candidates,
    Arr.findFirst(spells(notes)),
    Option.orElse(() => Arr.head(candidates)),
    Option.getOrElse(() => UNKNOWN),
  );
};

/** @hime5 fumx.chords.beaten */
interface Beaten {
  readonly bar: Song["bars"][number];
  readonly beat: number;
  readonly notes: readonly Sounding[];
}

const turnsIn = ({ bar, beat, notes }: Beaten): readonly number[] => {
  const beats = pipe(
    notes,
    Arr.flatMap(({ start, end }) => [start, end]),
    Arr.map((tick) => Math.floor((tick - bar.start) / beat)),
    Arr.flatMap((index) =>
      pipe(
        AROUND,
        Arr.map((step) => index + step),
      ),
    ),
    Arr.append(DOWNBEAT),
    Arr.filter((index) => index >= DOWNBEAT && index < bar.meter.numerator),
  );
  return Arr.sort(new Set(beats), Order.Number);
};

const beatsIn = (beaten: Beaten): readonly number[] => {
  const { numerator } = beaten.bar.meter;
  if (numerator > beaten.notes.length * EDGES) {
    return turnsIn(beaten);
  }
  return Arr.makeBy(numerator, (index) => index);
};

const windowsIn = (beaten: Beaten): readonly Span[] => {
  const { bar, beat } = beaten;
  const beats = beatsIn(beaten);
  return pipe(
    beats,
    Arr.map((index, at) => {
      const next = Option.getOrElse(Arr.get(beats, at + BEAT_STEP), () => bar.meter.numerator);
      return { start: bar.start + index * beat, end: bar.start + next * beat };
    }),
  );
};

const windowsOf = (song: Song): readonly Span[] => {
  const spans = pipe(
    song.bars,
    Arr.map((bar) => ({ start: bar.start, end: bar.start + bar.length })),
  );
  const heard = pipe(soundingsOf(song), heardIn(spans));
  return pipe(
    Arr.zip(song.bars, heard),
    Arr.flatMap(([bar, notes]) =>
      windowsIn({ bar, beat: TICKS_PER_WHOLE / bar.meter.denominator, notes }),
    ),
  );
};

const isHeldOver = (before: BeatChord, after: BeatChord): boolean =>
  before.symbol === after.symbol && before.end === after.start;

const spansOf = (beats: readonly BeatChord[]): readonly BeatChord[] => {
  const heads = pipe(
    beats,
    Arr.filter((beat, index) =>
      Option.match(Arr.get(beats, index - BEAT_STEP), {
        onNone: () => true,
        onSome: (before) => !isHeldOver(before, beat),
      }),
    ),
  );
  const lasts = pipe(
    beats,
    Arr.filter((beat, index) =>
      Option.match(Arr.get(beats, index + BEAT_STEP), {
        onNone: () => true,
        onSome: (after) => !isHeldOver(beat, after),
      }),
    ),
  );
  return pipe(
    Arr.zip(heads, lasts),
    Arr.map(([head, last]) => ({ ...head, end: last.end })),
  );
};

const beatChordsOf = (song: Song): readonly BeatChord[] => {
  const windows = windowsOf(song);
  const symbols = new Map<string, string>();
  const heard = pipe(soundingsOf(song), heardIn(windows));
  return pipe(
    Arr.zip(windows, heard),
    Arr.flatMap(([window, played]) => {
      const notes = chordNotesIn(window)(played);
      if (!Arr.isReadonlyArrayNonEmpty(notes)) {
        return [];
      }
      const symbol = symbols.getOrInsertComputed(Arr.join(notes, " "), () => symbolOf(notes));
      return [{ ...window, notes, symbol }];
    }),
  );
};

export const chordsOf = Func.memoize((song: Song): readonly ChordSpan[] => {
  const at = positionOf(song);
  return pipe(
    beatChordsOf(song),
    spansOf,
    Arr.map((span) => ({
      from: at(span.start),
      to: at(span.end),
      start: span.start,
      end: span.end,
      symbol: span.symbol,
      notes: span.notes,
    })),
  );
});

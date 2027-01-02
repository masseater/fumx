import { defineRule } from "@r_masseater/fumx";
import { roles, ticksPerWhole } from "@r_masseater/fumx/song";
import { Array as Arr, Option, Schema, pipe } from "effect";
import { Note, VoiceLeading } from "tonal";

import { numberOr } from "#/rule-options.ts";
import type { Rule, Sounding } from "#/song-types.ts";
import { hasRole, neighborsOf, onsetsOf, reporterOf, tracksOf } from "#/voices.ts";
import type { Onset, Reporter } from "#/voices.ts";

const isHarmony = hasRole([roles().harmony]);

/** @hime5 fumx-rules.voice-jump.major-third */
const MAJOR_THIRD = 4;

/** @hime5 fumx-rules.voice-jump.min-voices */
const MIN_VOICES = 3;

/** @hime5 fumx-rules.voice-jump.nearby-wholes */
const NEARBY_WHOLES = 1.5;

/** @hime5 fumx-rules.voice-jump.nearby */
const NEARBY = NEARBY_WHOLES * ticksPerWhole();

/** @hime5 fumx-rules.voice-jump.options */
const Options = Schema.Struct({ max: numberOr(MAJOR_THIRD) });

/** @hime5 fumx-rules.voice-jump.chord */
interface Chord {
  readonly first: Sounding;
  readonly pitches: readonly number[];
}

const chordOf = (onset: Onset): Chord => ({
  first: Arr.headNonEmpty(onset),
  pitches: pipe(
    onset,
    Arr.map((sounding) => sounding.midi),
    Arr.dedupe,
  ),
});

const midiOf = (note: string): Option.Option<number> => Option.fromNullishOr(Note.midi(note));

const sizeOf = ([from, to]: readonly [string, string]): Option.Option<number> =>
  Option.map(Option.all([midiOf(from), midiOf(to)]), ([start, end]) => Math.abs(end - start));

const namesOf = (chord: Chord): string[] =>
  pipe(
    chord.pitches,
    Arr.map((midi) => Note.fromMidi(midi)),
  );

const movesOf = (previous: Chord, next: Chord): readonly number[] => {
  const { moves } = VoiceLeading.get(namesOf(previous), namesOf(next));
  return pipe(moves, Arr.map(sizeOf), Arr.getSomes);
};

const checkChange =
  (report: Reporter, max: number) =>
  ([previous, next]: readonly [Chord, Chord]): void => {
    const leaps = pipe(
      movesOf(previous, next),
      Arr.filter((move) => move > max),
    );
    if (next.first.start - previous.first.start <= NEARBY && Arr.isReadonlyArrayNonEmpty(leaps)) {
      report(`${String(next.first.line)}:${String(next.first.start)}`, {
        line: next.first.line,
        column: next.first.column,
        message: `${String(leaps.length)} voices of ${next.first.track} leap more than ${String(max)} semitones into the next chord`,
        detail: "Keep shared notes and move each voice to the closest note",
      });
    }
  };

const chordsOf = (track: readonly Sounding[]): readonly Chord[] =>
  pipe(
    onsetsOf(track),
    Arr.map(chordOf),
    Arr.filter((chord) => chord.pitches.length >= MIN_VOICES),
  );

/** @hime5 fumx-rules.voice-jump.rule */
export const voiceJump: Rule = defineRule({
  meta: { description: "Chord voices move to the nearest note of the next chord" },
  options: Options,
  check: (context) => {
    const check = checkChange(reporterOf(context), context.options.max);
    const harmony = pipe(context.soundings, Arr.filter(isHarmony));
    for (const track of tracksOf(harmony)) {
      for (const change of neighborsOf(chordsOf(track))) {
        check(change);
      }
    }
  },
});

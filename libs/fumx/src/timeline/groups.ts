import { Array as Arr, Option, Order, Record as Rec, pipe } from "effect";

import type { From } from "#/from.ts";

import type { Part, TimelineNote } from "./events.ts";
import { DRUM_CHANNEL } from "./general-midi.ts";

/** @hime5 fumx.groups.none */
const NONE = 0;

/** @hime5 fumx.groups.next */
const NEXT = 1;

export const isDrumPart: From<Part, boolean> = (part) => part.channel === DRUM_CHANNEL;

/** @hime5 fumx.groups.group */
export interface Group {
  readonly start: number;
  readonly end: number;
  readonly midis: readonly number[];
  readonly velocity: number;
  readonly release: number;
  readonly lyric: Option.Option<string>;
}

/** @hime5 fumx.groups.line */
export type Line = readonly Group[];

const chordKeyOf: From<TimelineNote, string> = (note) =>
  `${String(note.tick)}:${String(note.end)}:${String(note.velocity)}:${String(note.release)}`;

const groupOf: From<readonly TimelineNote[], Option.Option<Group>> = (notes) =>
  pipe(
    Arr.head(notes),
    Option.map((first) => ({
      start: first.tick,
      end: first.end,
      midis: pipe(
        notes,
        Arr.map((note) => note.midi),
      ),
      velocity: first.velocity,
      release: first.release,
      lyric: Option.none(),
    })),
  );

/** @hime5 fumx.groups.layered */
interface Layered {
  readonly note: TimelineNote;
  readonly layer: number;
}

const layeredIn = (chord: readonly TimelineNote[]): readonly Layered[] => {
  const layers = new Map<number, number>();
  return pipe(
    chord,
    Arr.map((note) => {
      const layer = layers.get(note.midi) ?? NONE;
      layers.set(note.midi, layer + NEXT);
      return { note, layer };
    }),
  );
};

const stackedOf: From<readonly TimelineNote[], readonly (readonly TimelineNote[])[]> = (chord) =>
  pipe(
    layeredIn(chord),
    Arr.groupBy(({ layer }) => String(layer)),
    Rec.values,
    Arr.map((layer) =>
      pipe(
        layer,
        Arr.map(({ note }) => note),
      ),
    ),
  );

const chordsOf: From<Part, readonly (readonly TimelineNote[])[]> = (part) => {
  if (isDrumPart(part)) {
    return pipe(
      part.notes,
      Arr.map((note) => [note]),
    );
  }
  return pipe(part.notes, Arr.groupBy(chordKeyOf), Rec.values, Arr.flatMap(stackedOf));
};

const byStartThenLonger = Order.combine(
  Order.mapInput(Order.Number, (group: Group) => group.start),
  Order.mapInput(Order.flip(Order.Number), (group: Group) => group.end),
);

const withLyrics =
  (part: Part): From<readonly Group[], readonly Group[]> =>
  (groups) => {
    const sung = new Map(
      pipe(
        Arr.reverse(part.lyrics),
        Arr.map((lyric) => [lyric.tick, lyric.text]),
      ),
    );
    return pipe(
      groups,
      Arr.map((group, index) => {
        const leads = !pipe(
          Arr.get(groups, index - NEXT),
          Option.exists((previous) => previous.start === group.start),
        );
        const lyric = pipe(
          Option.fromUndefinedOr(sung.get(group.start)),
          Option.filter(() => leads),
        );
        return { ...group, lyric };
      }),
    );
  };

export const groupsOf: From<Part, readonly Group[]> = (part) => {
  const groups = pipe(chordsOf(part), Arr.map(groupOf), Arr.getSomes);
  return withLyrics(part)(Arr.sort(groups, byStartThenLonger));
};

const endOfLine: From<Line, number> = (line) =>
  Option.match(Arr.last(line), { onNone: () => NONE, onSome: (group) => group.end });

export const linesOf: From<readonly Group[], readonly Line[]> = (groups) => {
  const lines: Group[][] = [];
  for (const group of groups) {
    Option.match(
      Arr.findFirst(lines, (line) => endOfLine(line) <= group.start),
      {
        onNone: () => lines.push([group]),
        onSome: (line) => line.push(group),
      },
    );
  }
  return lines;
};

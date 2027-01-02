import { Array as Arr, pipe } from "effect";
import type { Predicate } from "effect";

import type { Compiled, From } from "#/read-song/problem.ts";
import type { Edit, Hit, Note, Slice, Song } from "#/song/index.ts";

import type { PlacedItem } from "./placed-lines.ts";
import { joined, tieChains } from "./ties.ts";

type Item = PlacedItem["item"];

type NoteItem = Extract<Item, { readonly kind: "note" }>;

type PlacedOf<Kind extends Item["kind"]> = PlacedItem & {
  readonly item: Extract<Item, { readonly kind: Kind }>;
};

/** @hime5 fumx.placed-events.placed-note */
type PlacedNote = PlacedOf<"note">;

type Timed = Pick<
  Note,
  | "track"
  | "line"
  | "sourceLine"
  | "sourceColumn"
  | "bar"
  | "offset"
  | "start"
  | "length"
  | "nudgeMilliseconds"
  | "nudgeSeconds"
>;

const timedOf: From<PlacedItem, Timed> = (placed) => ({
  track: placed.track,
  line: placed.line,
  sourceLine: placed.item.sourceLine,
  sourceColumn: placed.item.sourceColumn,
  bar: placed.bar,
  offset: placed.item.offset,
  start: placed.start,
  length: placed.item.length,
  nudgeMilliseconds: placed.item.nudgeMilliseconds,
  nudgeSeconds: placed.item.nudgeSeconds,
});

const noteOf: From<PlacedNote, Note> = (placed) => {
  const {
    midi,
    cents,
    spelling,
    velocity,
    releaseVelocity,
    gate,
    articulation,
    lyric,
    bend,
    params,
    args,
  }: NoteItem = placed.item;
  return {
    ...timedOf(placed),
    midi,
    cents,
    spelling,
    velocity,
    releaseVelocity,
    gate,
    articulation,
    lyric,
    bend,
    params,
    args,
  };
};

const gateJoined: From<readonly [Note, Note], Note> = ([head, tail]) => {
  const length = head.length + tail.length;
  return { ...joined([head, tail]), gate: (head.length + tail.length * tail.gate) / length };
};

const tieNotes = tieChains<PlacedNote, Note>({
  identity: (note) => `${note.track}:${String(note.item.midi)}`,
  valueOf: (note) => noteOf(note),
  join: gateJoined,
});

const isKind =
  <Kind extends Item["kind"]>(kind: Kind): Predicate.Refinement<PlacedItem, PlacedOf<Kind>> =>
  (placed): placed is PlacedOf<Kind> =>
    placed.item.kind === kind;

const hitOf: From<PlacedOf<"hit">, Hit> = (placed) => {
  const { voice, velocity, releaseVelocity, bend, params, args } = placed.item;
  return { ...timedOf(placed), voice, velocity, releaseVelocity, bend, params, args };
};

const tieHits = tieChains<PlacedOf<"hit">, Hit>({
  identity: (hit) => `${hit.track}:${hit.item.voice}`,
  valueOf: hitOf,
  join: joined,
});

const sliceOf: From<PlacedOf<"slice">, Slice> = (placed) => {
  const { sample, index, velocity, params } = placed.item;
  return { ...timedOf(placed), sample, index, velocity, params };
};

const editOf: From<PlacedOf<"edit">, Edit> = (placed) => {
  const { edit, every, fadeMilliseconds } = placed.item;
  return { ...timedOf(placed), edit, every, fadeMilliseconds };
};

type Events = Pick<Song, "notes" | "hits" | "slices" | "edits">;

export const eventsOf: From<readonly PlacedItem[], Compiled<Events>> = (placed) => {
  const notes = pipe(placed, Arr.filter(isKind("note")), tieNotes);
  const hits = pipe(placed, Arr.filter(isKind("hit")), tieHits);
  return {
    value: {
      notes: notes.values,
      hits: hits.values,
      slices: pipe(placed, Arr.filter(isKind("slice")), Arr.map(sliceOf)),
      edits: pipe(placed, Arr.filter(isKind("edit")), Arr.map(editOf)),
    },
    problems: [...notes.problems, ...hits.problems],
  };
};

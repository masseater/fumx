import { Array as Arr, Match, Option, Result, pipe } from "effect";

import { problemAt } from "#/read-song/problem.ts";
import type { Compiled, From, Problem } from "#/read-song/problem.ts";
import { pitchOf } from "#/read-song/units.ts";
import type { Pitch } from "#/read-song/units.ts";
import type {
  Edit as EditNode,
  Hit as HitNode,
  Note as NoteNode,
  Slice as SliceNode,
  Sounding,
} from "#generated/langium/ast.ts";

import {
  argsOf,
  bendOf,
  everyOf,
  fadeOf,
  misplacedOnEdit,
  misplacedOnHit,
  misplacedOnNote,
  misplacedOnSound,
  noteFieldsOf,
  paramsOf,
  releaseVelocityOf,
  tieOf,
  velocityOf,
} from "./attributes.ts";
import type { LineItem, LineKind, Placed } from "./items.ts";
import { sourceOf } from "./source.ts";

/** @hime5 fumx.heads.compiled-items */
export type CompiledItems = Compiled<readonly LineItem[]>;

/** @hime5 fumx.heads.head-setting */
export interface HeadSetting {
  readonly kind: LineKind;
  readonly placed: Placed;
}

/** @hime5 fumx.heads.context */
interface Context extends HeadSetting {
  readonly sounding: Sounding;
}

type HeadOf<Node> = From<Node, From<Context, CompiledItems>>;

/** @hime5 fumx.heads.heard */
interface Heard {
  readonly node: NoteNode;
  readonly pitch: Pitch;
}

const heardIn: From<NoteNode, Result.Result<Heard, Problem>> = (node) =>
  Result.fromOption(
    pipe(
      pitchOf(node.pitch),
      Option.map((pitch) => ({ node, pitch })),
    ),
    () => problemAt(node)("pitch")(`${node.pitch} は音名として読めません`),
  );

const repeatedPitchesOf: From<readonly Heard[], readonly Problem[]> = (notes) => {
  const heights = pipe(
    notes,
    Arr.map(({ pitch }) => pitch.midi),
  );
  return pipe(
    notes,
    Arr.filter(({ pitch }, index) => heights.indexOf(pitch.midi) < index),
    Arr.map(({ node }) =>
      problemAt(node)("pitch")(`${node.pitch} と同じ高さの音が和音にもうあります`),
    ),
  );
};

const notesOf: HeadOf<readonly NoteNode[]> =
  (pitches) =>
  ({ sounding, placed: { offset, length, nudgeMilliseconds, nudgeSeconds } }) => {
    const fields = noteFieldsOf(sounding.attributes);
    const [notes, unreadable] = pipe(pitches, Arr.partition(heardIn));
    return {
      value: pipe(
        notes,
        Arr.map(({ node, pitch: { midi, cents } }) => {
          const { sourceLine, sourceColumn } = sourceOf(node);
          return {
            ...fields,
            kind: "note",
            offset,
            length,
            nudgeMilliseconds,
            nudgeSeconds,
            sourceLine,
            sourceColumn,
            midi,
            cents,
            spelling: node.pitch,
          };
        }),
      ),
      problems: [
        ...unreadable,
        ...repeatedPitchesOf(notes),
        ...misplacedOnNote(sounding.attributes),
      ],
    };
  };

const hitOf =
  (kit: Extract<LineKind, { kind: "kit" }>): HeadOf<HitNode> =>
  (hit) =>
  ({ sounding, placed }) => {
    const others = pipe(
      kit.voices,
      Option.filter((voices) => !Arr.contains(voices, hit.voice)),
    );
    if (Option.isSome(others)) {
      const voices = Arr.join(others.value, ", ");
      return {
        value: [],
        problems: [
          problemAt(hit)("voice")(
            `${hit.voice} は kit ${kit.kit} にありません。あるのは ${voices} です`,
          ),
        ],
      };
    }
    const { attributes } = sounding;
    return {
      value: [
        {
          ...placed,
          ...sourceOf(sounding),
          kind: "hit",
          voice: hit.voice,
          velocity: velocityOf(attributes),
          releaseVelocity: releaseVelocityOf(attributes),
          tie: tieOf(attributes),
          bend: bendOf(attributes),
          params: paramsOf(attributes),
          args: argsOf(attributes),
        },
      ],
      problems: misplacedOnHit(attributes),
    };
  };

const sliceOf: HeadOf<SliceNode> =
  (slice) =>
  ({ sounding, placed }) => {
    const { attributes } = sounding;
    return {
      value: [
        {
          ...placed,
          ...sourceOf(sounding),
          kind: "slice",
          sample: slice.sample.$refText,
          index: slice.index,
          velocity: velocityOf(attributes),
          params: paramsOf(attributes),
        },
      ],
      problems: misplacedOnSound(attributes),
    };
  };

const editOf: HeadOf<EditNode> =
  (edit) =>
  ({ sounding, placed }) => {
    const { attributes } = sounding;
    return {
      value: [
        {
          ...placed,
          ...sourceOf(sounding),
          kind: "edit",
          edit: edit.kind,
          every: everyOf(attributes),
          fadeMilliseconds: fadeOf(attributes),
        },
      ],
      problems: misplacedOnEdit(attributes),
    };
  };

const wrongOf =
  (what: string): From<Sounding, CompiledItems> =>
  (sounding) => ({
    value: [],
    problems: [problemAt(sounding)("head")(`${what}はこのトラックに書けません`)],
  });

const itemsBy: HeadOf<Sounding["head"]> = Match.type<Sounding["head"]>().pipe(
  Match.withReturnType<From<Context, CompiledItems>>(),
  Match.discriminatorsExhaustive("$type")({
    Note: (note) => (context) => {
      if (context.kind.kind !== "instrument") {
        return wrongOf("音高")(context.sounding);
      }
      return notesOf([note])(context);
    },
    Chord: (chord) => (context) => {
      if (context.kind.kind !== "instrument") {
        return wrongOf("和音")(context.sounding);
      }
      return notesOf(chord.notes)(context);
    },
    Hit: (hit) => (context) => {
      if (context.kind.kind !== "kit") {
        return wrongOf(`${hit.voice} `)(context.sounding);
      }
      return hitOf(context.kind)(hit)(context);
    },
    Slice: (slice) => (context) => {
      if (context.kind.kind !== "audio") {
        return wrongOf("スライス")(context.sounding);
      }
      return sliceOf(slice)(context);
    },
    Edit: editOf,
    Computed:
      () =>
      ({ sounding }) =>
        wrongOf("計算した値")(sounding),
  }),
);

export const headItemsOf =
  ({ kind, placed }: HeadSetting): From<Sounding, CompiledItems> =>
  (sounding) =>
    itemsBy(sounding.head)({ kind, placed, sounding });

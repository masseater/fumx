import { Array as Arr, Option, Order, pipe } from "effect";

import { firstIndexIn } from "#/first-index.ts";
import type { From } from "#/from.ts";

import { cellsText, pitchText, quoted, restsOf, shareText } from "./cells.ts";
import type { Cell } from "./cells.ts";
import type { Group, Line } from "./groups.ts";
import { endOfSpan } from "./layout.ts";
import type { Span } from "./layout.ts";
import type { Plan, PlannedPart } from "./plan.ts";

/** @hime5 fumx.voice-lines.full-velocity */
const FULL = 127;

/** @hime5 fumx.voice-lines.default-release */
const DEFAULT_RELEASE = 64;

/** @hime5 fumx.voice-lines.lone-pitch */
const LONE_PITCH = 1;

/** @hime5 fumx.voice-lines.fewest-bars */
const FEWEST_BARS = 1;

/** @hime5 fumx.voice-lines.segment */
interface Segment {
  readonly bar: number;
  readonly group: Group;
  readonly start: number;
  readonly end: number;
}

/** @hime5 fumx.voice-lines.voice-text */
interface VoiceText {
  readonly text: string;
  readonly line: number;
  readonly continues: boolean;
}

const segmentsIn = (bars: readonly Span[]): From<Group, readonly Segment[]> => {
  const indexOf = firstIndexIn(bars);
  return (group) => {
    const first = indexOf((bar) => endOfSpan(bar) > group.start);
    const beyond = indexOf((bar) => bar.start >= group.end);
    return pipe(
      bars.slice(first, Math.max(beyond, first + FEWEST_BARS)),
      Arr.map((bar, index) => ({
        bar: first + index,
        group,
        start: Math.max(group.start, bar.start),
        end: Math.min(group.end, endOfSpan(bar)),
      })),
    );
  };
};

const segmentsByBar =
  (bars: readonly Span[]): From<Line, ReadonlyMap<number, readonly Segment[]>> =>
  (line) => {
    const segments = pipe(line, Arr.flatMap(segmentsIn(bars)));
    return Map.groupBy(segments, (segment) => segment.bar);
  };

const pitchesText: From<readonly number[], string> = (midis) => {
  if (midis.length === LONE_PITCH) {
    return Arr.join(pipe(midis, Arr.map(pitchText)), "");
  }
  return `[${Arr.join(pipe(midis, Arr.map(pitchText)), " ")}]`;
};

const headOf =
  (voices: Option.Option<ReadonlyMap<number, string>>): From<Group, string> =>
  (group) =>
    Option.match(voices, {
      onNone: () => pitchesText(group.midis),
      onSome: (map) =>
        pipe(
          Arr.head(group.midis),
          Option.flatMap((midi) => Option.fromNullishOr(map.get(midi))),
          Option.getOrElse(() => ""),
        ),
    });

const when = (condition: boolean, text: string): readonly string[] => {
  if (condition) {
    return [text];
  }
  return [];
};

const attributesOf: From<Segment, readonly string[]> = ({ group, start, end }) => {
  const last = end === group.end;
  return [
    ...when(group.velocity !== FULL, `vel ${shareText(group.velocity)}`),
    ...when(last && group.release !== DEFAULT_RELEASE, `off ${shareText(group.release)}`),
    ...when(!last, "tie"),
    ...pipe(
      group.lyric,
      Option.filter(() => start === group.start),
      Option.map((text) => `lyric ${quoted(text)}`),
      Option.toArray,
    ),
  ];
};

/** @hime5 fumx.voice-lines.voicing */
interface Voicing {
  readonly name: string;
  readonly head: From<Group, string>;
}

const cellsOf =
  (bar: Span, head: Voicing["head"]): From<readonly Segment[], readonly Cell[]> =>
  (segments) => {
    const [cursor, cells] = Arr.mapAccum(segments, bar.start, (at, segment) => [
      segment.end,
      [
        ...restsOf(segment.start - at),
        {
          head: head(segment.group),
          attributes: attributesOf(segment),
          length: segment.end - segment.start,
        },
      ],
    ]);
    return [...Arr.flatten(cells), ...restsOf(endOfSpan(bar) - cursor)];
  };

const voiceTextIn =
  ({ name, head }: Voicing, bar: Span) =>
  (segments: readonly Segment[], line: number): Option.Option<VoiceText> =>
    pipe(
      Arr.head(segments),
      Option.map((first) => ({
        text: `${name}: ${cellsText(cellsOf(bar, head)(segments))}`,
        line,
        continues: first.start > first.group.start,
      })),
    );

const heldOver: From<readonly number[], Order.Order<VoiceText>> = (order) =>
  Order.combineAll([
    Order.mapInput(Order.Boolean, (voice: VoiceText) => !voice.continues),
    Order.mapInput(Order.Number, (voice: VoiceText) => order.indexOf(voice.line)),
    Order.mapInput(Order.Number, (voice: VoiceText) => voice.line),
  ]);

/** @hime5 fumx.voice-lines.voice-context */
export interface VoiceContext {
  readonly plan: Plan;
  readonly bars: readonly Span[];
}

export const voiceLinesOf: From<VoiceContext, From<PlannedPart, readonly (readonly string[])[]>> =
  ({ plan, bars }) =>
  (planned) => {
    const voices = pipe(
      Option.some(plan.drumVoices),
      Option.filter(() => planned.source.kind === "kit"),
    );
    const voicing = { name: planned.name, head: headOf(voices) };
    const held = pipe(planned.lines, Arr.map(segmentsByBar(bars)));
    const [, lines] = Arr.mapAccum(bars, [] as readonly number[], (order, bar, index) => {
      const sorted = pipe(
        held,
        Arr.map((line) => line.get(index) ?? []),
        Arr.map(voiceTextIn(voicing, bar)),
        Arr.getSomes,
        Arr.sortBy(heldOver(order)),
      );
      return [
        pipe(
          sorted,
          Arr.map((voice) => voice.line),
        ),
        pipe(
          sorted,
          Arr.map((voice) => voice.text),
        ),
      ];
    });
    return lines;
  };

import { Array as Arr, Match, Option, pipe } from "effect";

import { ticksOf } from "#/ticks.ts";
import { ratioOf } from "#/units.ts";
import type { Ratio } from "#/units.ts";
import type { Each, Event, Rest, Sounding, Tuplet } from "#generated/langium/ast.ts";

import { nudgeOf, nudgeSecondsOf } from "./attributes.ts";
import { headItemsOf } from "./heads.ts";
import type { Item, LineKind } from "./items.ts";
import { problemAt, problemsOf } from "./problem.ts";
import type { Compiled, From } from "./problem.ts";

/** @hime5 fumx.line.none */
const NONE = 0;

/** @hime5 fumx.line.full */
const FULL = 1;

/** @hime5 fumx.line.line-result */
export interface LineResult {
  readonly items: readonly Item[];
  readonly length: number;
}

/** @hime5 fumx.line.scale */
export interface Scale {
  readonly times: number;
  readonly over: number;
}

/** @hime5 fumx.line.line-setting */
export interface LineSetting {
  readonly kind: LineKind;
  readonly scale: Scale;
  readonly offset: number;
}

/** @hime5 fumx.line.straight */
export const STRAIGHT: Scale = { times: FULL, over: FULL };

const durationOf =
  (scale: Scale): From<Sounding | Rest, Compiled<number>> =>
  (node) =>
    pipe(
      Option.fromNullishOr(node.duration),
      Option.flatMap(ticksOf),
      Option.map((ticks) => (ticks * scale.over) / scale.times),
      Option.filter(Number.isInteger),
      Option.match({
        onNone: () => ({
          value: NONE,
          problems: [
            problemAt(node)("duration")(
              `${node.duration ?? "計算した音価"} は細かすぎて表せません`,
            ),
          ],
        }),
        onSome: (ticks) => ({ value: ticks, problems: [] }),
      }),
    );

const isPlayable: From<Ratio, boolean> = ({ left, right }) => left > NONE && right > NONE;

/** @hime5 fumx.read-song.line.line-of */
type LineOf = From<LineSetting, From<readonly Event[], Compiled<LineResult>>>;

/** @hime5 fumx.line.part-setting */
interface PartSetting extends LineSetting {
  readonly inside: LineOf;
}

type PartOf<Node> = From<Node, From<PartSetting, Compiled<LineResult>>>;

const restOf: PartOf<Rest> =
  (rest) =>
  ({ scale }) => {
    const length = durationOf(scale)(rest);
    return { value: { items: [], length: length.value }, problems: length.problems };
  };

const soundingOf: PartOf<Sounding> =
  (sounding) =>
  ({ kind, scale, offset }) => {
    const length = durationOf(scale)(sounding);
    const items = headItemsOf({
      kind,
      placed: {
        offset,
        length: length.value,
        nudgeMilliseconds: nudgeOf(sounding.attributes),
        nudgeSeconds: nudgeSecondsOf(sounding.attributes),
      },
    })(sounding);
    return {
      value: { items: items.value, length: length.value },
      problems: [...length.problems, ...items.problems],
    };
  };

const eachOf: PartOf<Each> = (each) => () => ({
  value: { items: [], length: NONE },
  problems: [problemAt(each)("items")("each を展開できませんでした")],
});

const tupletOf: PartOf<Tuplet> =
  (tuplet) =>
  ({ kind, scale, offset, inside }) =>
    ratioOf(tuplet.ratio).pipe(
      Option.filter(isPlayable),
      Option.match({
        onNone: () => ({
          value: { items: [], length: NONE },
          problems: [problemAt(tuplet)("ratio")(`${tuplet.ratio} は連符の比として読めません`)],
        }),
        onSome: (ratio) =>
          inside({
            kind,
            scale: { times: scale.times * ratio.left, over: scale.over * ratio.right },
            offset,
          })(tuplet.events),
      }),
    );

const partOf: PartOf<Event> = Match.type<Event>().pipe(
  Match.withReturnType<From<PartSetting, Compiled<LineResult>>>(),
  Match.discriminatorsExhaustive("$type")({
    Rest: restOf,
    Sounding: soundingOf,
    Each: eachOf,
    Tuplet: tupletOf,
  }),
);

export const lineOf: LineOf =
  ({ kind, scale, offset }) =>
  (events) => {
    const [length, parts] = Arr.mapAccum(events, NONE, (passed, event) => {
      const part = partOf(event)({ kind, scale, offset: offset + passed, inside: lineOf });
      return [passed + part.value.length, part];
    });
    return {
      value: {
        items: pipe(
          parts,
          Arr.flatMap(({ value }) => value.items),
        ),
        length,
      },
      problems: problemsOf(parts),
    };
  };

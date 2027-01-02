import { Array as Arr, Match, Option, pipe } from "effect";
import type { AstNode } from "langium";

import { problemAt } from "#/read-song/problem.ts";
import type { Compiled, From, Problem } from "#/read-song/problem.ts";
import type { Song } from "#/song/index.ts";
import { fractionOf } from "#/ticks.ts";
import type { VoiceLine } from "#generated/langium/ast.ts";

import type { LineItem } from "./items.ts";
import { STRAIGHT, lineOf } from "./line.ts";
import { sourceOf } from "./source.ts";
import { voiceOf } from "./voices.ts";

/** @hime5 fumx.placed-lines.line-start */
const LINE_START = 0;

/** @hime5 fumx.placed-lines.placed-item */
export interface PlacedItem {
  readonly item: LineItem;
  readonly track: string;
  readonly line: number;
  readonly bar: number;
  readonly start: number;
}

/** @hime5 fumx.placed-lines.where */
export interface Where {
  readonly kits: Song["kits"];
  readonly bar: number;
  readonly start: number;
  readonly length: number;
  readonly line: number;
  readonly site: Option.Option<AstNode>;
}

const lengthProblemsOf =
  (lengths: {
    readonly length: number;
    readonly bar: number;
  }): From<VoiceLine, readonly Problem[]> =>
  (line) => {
    if (lengths.length === lengths.bar) {
      return [];
    }
    const name = Option.match(Option.fromNullishOr(line.track), {
      onNone: () => "master",
      onSome: (track) => track.$refText,
    });
    const gap = fractionOf(Math.abs(lengths.bar - lengths.length));
    const verdict = Match.value(lengths.length < lengths.bar).pipe(
      Match.when(true, () => `${gap} 足りません`),
      Match.orElse(() => `${gap} 多すぎます`),
    );
    return [
      problemAt(line)("events")(
        `${name} の合計は ${fractionOf(lengths.length)} で、この小節の ${fractionOf(lengths.bar)} に ${verdict}`,
      ),
    ];
  };

const seenFrom: From<Where["site"], From<LineItem, LineItem>> = (site) => (item) =>
  Option.match(site, {
    onNone: () => item,
    onSome: (node) => ({ ...item, ...sourceOf(node) }),
  });

export const placedOf =
  (where: Where): From<VoiceLine, Compiled<readonly PlacedItem[]>> =>
  (line) =>
    Option.match(voiceOf(where.kits)(line), {
      onNone: () => ({ value: [], problems: [] }),
      onSome: ({ track, kind }) => {
        const result = lineOf({ kind, scale: STRAIGHT, offset: LINE_START })(line.events);
        return {
          value: pipe(
            result.value.items,
            Arr.map(seenFrom(where.site)),
            Arr.map((item) => ({
              item,
              track,
              line: where.line,
              bar: where.bar,
              start: where.start + item.offset,
            })),
          ),
          problems: [
            ...result.problems,
            ...lengthProblemsOf({ length: result.value.length, bar: where.length })(line),
          ],
        };
      },
    });

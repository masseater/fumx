import { Array as Arr, Option, pipe } from "effect";

import type { Bar, Meter, Song, Tempo } from "#/song/index.ts";
import { TICKS_PER_WHOLE } from "#/ticks.ts";
import { isVoiceLine } from "#generated/langium/ast.ts";
import type { Bar as BarNode } from "#generated/langium/ast.ts";

import {
  barAutomationsOf,
  barControlsOf,
  barTempoStepsOf,
  lineTempoOf,
  tempoAfterBar,
  tempoLineProblemsOf,
} from "./bar-lines.ts";
import { meterOf, tempoOf } from "./meter.ts";
import { placedOf } from "./placed-lines.ts";
import type { PlacedItem, Where } from "./placed-lines.ts";
import { problemAt, problemsOf } from "./problem.ts";
import type { Compiled, From, Problem } from "./problem.ts";
import type { PlayedBar } from "./runtime.ts";

/** @hime5 fumx.bars.song-start */
const NONE = 0;

/** @hime5 fumx.bars.first-bar */
const FIRST = 1;

/** @hime5 fumx.bars.bar-result */
export interface BarResult {
  readonly bar: Bar;
  readonly items: readonly PlacedItem[];
  readonly automations: Song["automations"];
  readonly controls: Song["controls"];
}

/** @hime5 fumx.bars.carry */
interface Carry {
  readonly meter: Option.Option<Meter>;
  readonly tempo: Option.Option<Tempo>;
  readonly start: number;
}

/** @hime5 fumx.bars.settings */
interface Settings {
  readonly meter: Meter;
  readonly tempo: Tempo;
}

const settingsOf =
  (carry: Carry): From<BarNode, Compiled<Option.Option<Settings>>> =>
  (node) => {
    const meter = Option.match(Option.fromNullishOr(node.meter), {
      onNone: () => ({ value: carry.meter, problems: [] }),
      onSome: meterOf,
    });
    const tempo = pipe(
      Option.fromNullishOr(node.tempo),
      Option.map(tempoOf),
      Option.orElse(() => lineTempoOf(node)),
      Option.orElse(() => carry.tempo),
    );
    const missing = (property: string, value: Option.Option<unknown>): readonly Problem[] =>
      Option.match(value, {
        onNone: () => [problemAt(node)(property)(`最初の小節には ${property} を書きます`)],
        onSome: () => [],
      });
    return {
      value: Option.all({ meter: meter.value, tempo }),
      problems: [
        ...meter.problems,
        ...missing(
          "meter",
          Option.orElse(meter.value, () => Option.fromNullishOr(node.meter)),
        ),
        ...missing("tempo", tempo),
        ...tempoLineProblemsOf(node),
      ],
    };
  };

const contentOf =
  (where: Omit<Where, "line" | "length">, settings: Settings): From<BarNode, Compiled<BarResult>> =>
  (node) => {
    const length = (TICKS_PER_WHOLE * settings.meter.numerator) / settings.meter.denominator;
    const lines = pipe(
      node.lines,
      Arr.filter(isVoiceLine),
      Arr.map((line, index) => placedOf({ ...where, length, line: index })(line)),
    );
    const tempoSteps = barTempoStepsOf(length)(node);
    const controls = barControlsOf({ bar: where.bar, start: where.start, length })(node);
    return {
      value: {
        bar: {
          index: where.bar,
          start: where.start,
          length,
          ...settings,
          tempoSteps: tempoSteps.value,
          section: Option.fromNullishOr(node.section),
          mark: Option.fromNullishOr(node.mark),
        },
        items: pipe(
          lines,
          Arr.flatMap((line) => line.value),
        ),
        automations: barAutomationsOf({ bar: where.bar, start: where.start })(node),
        controls: controls.value,
      },
      problems: [...problemsOf(lines), ...tempoSteps.problems, ...controls.problems],
    };
  };

/** @hime5 fumx.bars.walk */
interface Walk {
  readonly carry: Carry;
  readonly bars: readonly BarResult[];
  readonly problems: readonly Problem[];
}

/** @hime5 fumx.bars.walk-start */
const START: Walk = {
  carry: { meter: Option.none(), tempo: Option.none(), start: NONE },
  bars: [],
  problems: [],
};

type Step<State, Node> = (state: State, node: Node) => State;

const stepOf =
  (kits: Song["kits"]): Step<Walk, PlayedBar> =>
  (state, { bar: node, site }) => {
    const settings = settingsOf(state.carry)(node);
    return Option.match(settings.value, {
      onNone: () => ({ ...state, problems: [...state.problems, ...settings.problems] }),
      onSome: (barSettings) => {
        const where = { kits, site, bar: state.bars.length + FIRST, start: state.carry.start };
        const content = contentOf(where, barSettings)(node);
        const { bar } = content.value;
        return {
          carry: {
            meter: Option.some(bar.meter),
            tempo: Option.some(tempoAfterBar(bar)),
            start: bar.start + bar.length,
          },
          bars: [...state.bars, content.value],
          problems: [...state.problems, ...settings.problems, ...content.problems],
        };
      },
    });
  };

export const barsOfSong =
  (kits: Song["kits"]): From<readonly PlayedBar[], Compiled<readonly BarResult[]>> =>
  (nodes) => {
    const walk = Arr.reduce(nodes, START, stepOf(kits));
    return { value: walk.bars, problems: walk.problems };
  };

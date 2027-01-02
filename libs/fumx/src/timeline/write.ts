import { Array as Arr, Number as Num, Option, pipe } from "effect";

import type { From } from "#/from.ts";
import { fractionOf } from "#/ticks.ts";

import { quoted } from "./cells.ts";
import { controlLinesOf } from "./control-lines.ts";
import type { Timeline } from "./events.ts";
import { barsOf, bpmText } from "./layout.ts";
import type { LaidBar, LaidTempo } from "./layout.ts";
import { automationLinesOf, busLineOf, straightenedIn, trackMixWords } from "./mix-lines.ts";
import { planOf } from "./plan.ts";
import type { Plan, PlannedPart } from "./plan.ts";
import { voiceLinesOf } from "./voice-lines.ts";

/** @hime5 fumx.write.steady-tempos */
const STEADY_TEMPOS = 1;

/** @hime5 fumx.write.indent */
const INDENT = "  ";

/** @hime5 fumx.write.written */
export interface Written {
  readonly text: string;
  readonly plan: Plan;
  readonly bars: readonly LaidBar[];
  readonly movedMarks: number;
  readonly straightenedPoints: number;
}

/** @hime5 fumx.write.carried-marks */
interface CarriedMarks {
  readonly meter: Option.Option<string>;
  readonly microseconds: Option.Option<number>;
}

/** @hime5 fumx.write.start */
const START: CarriedMarks = { meter: Option.none(), microseconds: Option.none() };

const isRamp: From<LaidTempo, boolean> = (step) => Option.isSome(step.target);

const stepText: From<LaidTempo, string> = (step) => {
  const ramp = Option.match(step.target, {
    onNone: () => "",
    onSome: (target) => ` -> ${bpmText(target)}`,
  });
  return `${bpmText(step.microseconds)}${ramp} ${fractionOf(step.length)}`;
};

const isSteady: From<LaidBar, boolean> = (bar) =>
  bar.tempo.length <= STEADY_TEMPOS && !pipe(bar.tempo, Arr.some(isRamp));

const tempoLineOf: From<LaidBar, Option.Option<string>> = (bar) => {
  if (isSteady(bar)) {
    return Option.none();
  }
  const steps = pipe(bar.tempo, Arr.map(stepText));
  return Option.some(`tempo: ${Arr.join(steps, ", ")}`);
};

const differs =
  <Value>(previous: Option.Option<Value>): From<Value, boolean> =>
  (current) =>
    Option.match(previous, { onNone: () => true, onSome: (value) => value !== current });

const headerTempoOf =
  (previous: CarriedMarks): From<LaidBar, readonly string[]> =>
  (bar) =>
    pipe(
      Arr.head(bar.tempo),
      Option.filter(() => isSteady(bar)),
      Option.map((step) => step.microseconds),
      Option.filter(differs(previous.microseconds)),
      Option.map((microseconds) => `tempo ${bpmText(microseconds)}`),
      Option.toArray,
    );

const barHeadOf =
  (previous: CarriedMarks): From<LaidBar, string> =>
  (bar) => {
    const meter = pipe(
      Option.some(bar.meter),
      Option.filter(differs(previous.meter)),
      Option.map((current) => `meter ${current}`),
      Option.toArray,
    );
    const mark = pipe(
      Option.some(bar.marks),
      Option.filter(Arr.isReadonlyArrayNonEmpty),
      Option.map((marks) => `mark ${quoted(Arr.join(marks, " / "))}`),
      Option.toArray,
    );
    return Arr.join(["bar", ...meter, ...headerTempoOf(previous)(bar), ...mark, "{"], " ");
  };

/** @hime5 fumx.write.bar-lines */
type BarLines = readonly (readonly string[])[];

/** @hime5 fumx.write.voiced */
interface Voiced {
  readonly planned: PlannedPart;
  readonly voices: BarLines;
  readonly controls: BarLines;
}

const linesAt = (lines: BarLines, index: number): readonly string[] =>
  Option.getOrElse(Arr.get(lines, index), () => []);

const barBodyOf = (parts: readonly Voiced[], bar: LaidBar, index: number): readonly string[] => [
  ...Option.toArray(tempoLineOf(bar)),
  ...pipe(
    parts,
    Arr.flatMap(({ planned, voices, controls }) => [
      ...linesAt(voices, index),
      ...linesAt(controls, index),
      ...automationLinesOf(bar)(planned),
    ]),
  ),
];

const afterBar: From<LaidBar, CarriedMarks> = (bar) => ({
  meter: Option.some(bar.meter),
  microseconds: pipe(
    Arr.last(bar.tempo),
    Option.map((step) => Option.getOrElse(step.target, () => step.microseconds)),
  ),
});

const barsLinesOf = (parts: readonly Voiced[], bars: readonly LaidBar[]): readonly string[] => {
  const [, lines] = Arr.mapAccum(bars, START, (previous, bar, index) => [
    afterBar(bar),
    [
      "",
      barHeadOf(previous)(bar),
      ...pipe(
        barBodyOf(parts, bar, index),
        Arr.map((line) => `${INDENT}${line}`),
      ),
      "}",
    ],
  ]);
  return Arr.flatten(lines);
};

const instrumentLinesOf: From<Plan, readonly string[]> = (plan) =>
  pipe(
    Arr.fromIterable(plan.instruments),
    Arr.map(([program, name]) => `instrument ${name} plugin gm program ${String(program)}`),
  );

const kitLinesOf: From<Plan, readonly string[]> = (plan) => {
  if (
    !pipe(
      plan.parts,
      Arr.some(({ source }) => source.kind === "kit"),
    )
  ) {
    return [];
  }
  const voices = pipe(
    Arr.fromIterable(plan.drumVoices.values()),
    Arr.map((name) => `${INDENT}${name} ${quoted(`gm-drums/${name}.flac`)}`),
  );
  return ["kit gm-drums {", ...voices, "}"];
};

const sourceWordsOf: From<PlannedPart, readonly string[]> = (planned) => {
  if (planned.source.kind === "kit") {
    return ["kit gm-drums role drums"];
  }
  return [`instrument ${planned.source.instrument}`];
};

const trackLineOf =
  (plan: Plan): From<PlannedPart, string> =>
  (planned) =>
    Arr.join(
      [
        "track",
        planned.name,
        ...sourceWordsOf(planned),
        ...trackMixWords({ planned, buses: plan.buses }),
      ],
      " ",
    );

/** @hime5 fumx.write.heading */
interface Heading {
  readonly plan: Plan;
  readonly title: string;
}

const headerOf: From<Heading, readonly string[]> = ({ plan, title }) => [
  `song ${quoted(title)}`,
  "",
  'plugin gm from "./gm.ts" { program: number = 0 }',
  "",
  ...instrumentLinesOf(plan),
  ...kitLinesOf(plan),
  "",
  ...pipe(plan.buses, Arr.map(busLineOf)),
  ...pipe(plan.parts, Arr.map(trackLineOf(plan))),
];

/** @hime5 fumx.write.write-input */
export interface WriteInput {
  readonly timeline: Timeline;
  readonly title: string;
}

export const writeFumx: From<WriteInput, Written> = ({ timeline, title }) => {
  const plan = planOf(timeline);
  const bars = barsOf(timeline);
  const parts = pipe(
    plan.parts,
    Arr.map((planned) => ({
      planned,
      voices: voiceLinesOf({ plan, bars })(planned),
      controls: controlLinesOf(bars)(planned),
    })),
  );
  const lines = [...headerOf({ plan, title }), ...barsLinesOf(parts, bars)];
  return {
    text: `${Arr.join(lines, "\n")}\n`,
    plan,
    bars,
    movedMarks: Num.sumAll(
      pipe(
        bars,
        Arr.map((bar) => bar.movedMarks),
      ),
    ),
    straightenedPoints: Num.sumAll(
      pipe(
        bars,
        Arr.flatMap((bar) => pipe(plan.parts, Arr.map(straightenedIn(bar)))),
      ),
    ),
  };
};

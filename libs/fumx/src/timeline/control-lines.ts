import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { firstIndexIn } from "#/first-index.ts";
import type { From } from "#/from.ts";

import { cellsText, pitchText, restsOf, semitoneText } from "./cells.ts";
import type { Cell } from "./cells.ts";
import type { TimelineControl } from "./events.ts";
import { endOfSpan } from "./layout.ts";
import type { Span } from "./layout.ts";
import { controllerKeyOf } from "./plan.ts";
import type { PlannedPart } from "./plan.ts";

/** @hime5 fumx.control-lines.control-step */
const CONTROL_STEP = 1;

const valueText: From<TimelineControl, string> = (control) => {
  if (control.controller.kind === "bend") {
    return semitoneText(control.value);
  }
  return String(control.value);
};

const headOf =
  (planned: PlannedPart): From<TimelineControl, string> =>
  ({ controller }) => {
    if (controller.kind === "pressure") {
      return Option.match(controller.midi, {
        onNone: () => `${planned.name}.pressure`,
        onSome: (midi) => `${planned.name}.pressure ${pitchText(midi)}`,
      });
    }
    return `${planned.name}.${controllerKeyOf({ controller })}`;
  };

/** @hime5 fumx.timeline.control-lines.controls */
type Controls = Arr.NonEmptyReadonlyArray<TimelineControl>;

const cellsOf =
  (bar: Span): From<Controls, readonly Cell[]> =>
  (controls) => [
    ...restsOf(Arr.headNonEmpty(controls).tick - bar.start),
    ...pipe(
      controls,
      Arr.map((control, index) => ({
        head: valueText(control),
        attributes: [],
        length:
          pipe(
            Arr.get(controls, index + CONTROL_STEP),
            Option.match({ onNone: () => endOfSpan(bar), onSome: (next) => next.tick }),
          ) - control.tick,
      })),
    ),
  ];

const linesIn =
  (planned: PlannedPart, bar: Span): From<readonly TimelineControl[], readonly string[]> =>
  (controls) =>
    pipe(
      controls,
      Arr.groupBy((control) => controllerKeyOf(control)),
      Rec.values,
      Arr.map(
        (same) => `${headOf(planned)(Arr.headNonEmpty(same))}: ${cellsText(cellsOf(bar)(same))}`,
      ),
    );

export const controlLinesOf =
  (bars: readonly Span[]): From<PlannedPart, readonly (readonly string[])[]> =>
  (planned) => {
    const indexOf = firstIndexIn(bars);
    const byBar = Map.groupBy(planned.controls, (control) =>
      indexOf((bar) => endOfSpan(bar) > control.tick),
    );
    return pipe(
      bars,
      Arr.map((bar, index) => linesIn(planned, bar)(byBar.get(index) ?? [])),
    );
  };

import { Array as Arr, Match, Number as Num, Option, Record as Rec, pipe } from "effect";
import type { MidiEvent } from "midi-file";

import type { From } from "#/from.ts";
import { controllerKeyOf } from "#/timeline/index.ts";
import type { TimelineControl, Unwritten } from "#/timeline/index.ts";

import { isPlayableMeter } from "./check-events.ts";

/** @hime5 fumx.midi-unwritten.none */
const NONE = 0;

/** @hime5 fumx.midi-unwritten.next */
const NEXT = 1;

/** @hime5 fumx.midi-unwritten.parameter-selectors */
const PARAMETER_SELECTORS = { minimum: 98, maximum: 101 } as const;

/** @hime5 fumx.midi-unwritten.written */
const WRITTEN: ReadonlySet<string> = new Set([
  "noteOn",
  "noteOff",
  "controller",
  "programChange",
  "channelAftertouch",
  "noteAftertouch",
  "pitchBend",
  "trackName",
  "lyrics",
  "marker",
  "cuePoint",
  "endOfTrack",
]);

const isWritten: From<MidiEvent, boolean> = (event) =>
  Match.value(event).pipe(
    Match.when({ type: "setTempo" }, (tempo) => tempo.microsecondsPerBeat > NONE),
    Match.when({ type: "timeSignature" }, isPlayableMeter),
    Match.orElse((other) => WRITTEN.has(other.type)),
  );

export const unwrittenIn: From<readonly MidiEvent[], Unwritten> = (events) =>
  pipe(
    events,
    Arr.filter((event) => !isWritten(event)),
    Arr.groupBy((event): string => event.type),
    Rec.map((same) => same.length),
  );

const isSelector: From<TimelineControl, boolean> = ({ controller }) =>
  controller.kind === "cc" && Num.between(controller.number, PARAMETER_SELECTORS);

const isReplaced = (control: TimelineControl, next: TimelineControl): boolean =>
  control.tick === next.tick && control.value !== next.value && !isSelector(control);

const replacedOf: From<readonly TimelineControl[], number> = (controls) =>
  Arr.countBy(controls, (control, index) =>
    pipe(
      Arr.get(controls, index + NEXT),
      Option.exists((next) => isReplaced(control, next)),
    ),
  );

export const replacedIn: From<readonly TimelineControl[], Unwritten> = (controls) => ({
  controller: pipe(
    controls,
    Arr.groupBy((control) => controllerKeyOf(control)),
    Rec.values,
    Arr.map(replacedOf),
    Num.sumAll,
  ),
});

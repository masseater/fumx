import { Array as Arr, Number as Num, Option, pipe } from "effect";

import { firstIndexIn } from "#/first-index.ts";
import type { From } from "#/from.ts";

import type { Envelope, Level, MixParameter, MixPoint } from "./events.ts";
import { endOfSpan } from "./layout.ts";
import type { Span } from "./layout.ts";
import { labelNoteOf } from "./names.ts";
import type { PlannedBus, PlannedPart } from "./plan.ts";

/** @hime5 fumx.mix-lines.decimals */
const DECIMALS = 1;

/** @hime5 fumx.mix-lines.percent */
const PERCENT = 100;

/** @hime5 fumx.mix-lines.none */
const NONE = 0;

/** @hime5 fumx.mix-lines.next-point */
const NEXT = 1;

const amountText = (value: number, unit: string): string => {
  const text = Number(value.toFixed(DECIMALS));
  if (text > NONE) {
    return `+${String(text)}${unit}`;
  }
  return `${String(text)}${unit}`;
};

/** @hime5 fumx.mix-lines.units */
const UNITS: Readonly<Record<MixParameter, From<number, string>>> = {
  volume: (decibels) => amountText(decibels, "dB"),
  pan: (pan) => amountText(pan * PERCENT, "%"),
};

const levelWords: From<Level, readonly string[]> = (level) => [
  ...pipe(
    Option.some(level.decibels),
    Option.filter((decibels) => UNITS.volume(decibels) !== UNITS.volume(NONE)),
    Option.map((decibels) => `volume ${UNITS.volume(decibels)}`),
    Option.toArray,
  ),
  ...pipe(
    Option.some(level.pan),
    Option.filter((pan) => UNITS.pan(pan) !== UNITS.pan(NONE)),
    Option.map((pan) => `pan ${UNITS.pan(pan)}`),
    Option.toArray,
  ),
  ...pipe(
    Option.some("mute"),
    Option.filter(() => level.muted),
    Option.toArray,
  ),
];

/** @hime5 fumx.mix-lines.mixing */
export type Mixing = Readonly<{ planned: PlannedPart; buses: readonly PlannedBus[] }>;

export const trackMixWords: From<Mixing, readonly string[]> = ({ planned, buses }) => [
  ...levelWords(planned.mix.level),
  ...pipe(
    planned.mix.sends,
    Arr.filter((send) => send.amount > NONE),
    Arr.flatMap((send) =>
      pipe(
        Arr.get(buses, send.bus),
        Option.map((bus) => `send ${bus.name} ${amountText(send.amount * PERCENT, "%")}`),
        Option.toArray,
      ),
    ),
  ),
  ...labelNoteOf({ name: planned.name, label: planned.part.name }),
];

export const busLineOf: From<PlannedBus, string> = (bus) =>
  Arr.join(["bus", bus.name, ...levelWords(bus.level), ...labelNoteOf(bus)], " ");

const valueAt = (points: readonly MixPoint[]): From<number, number> => {
  const indexOf = firstIndexIn(points);
  return (tick) => {
    const next = indexOf((point) => point.tick > tick);
    const after = Arr.get(points, next);
    return Option.match(Arr.get(points, next - NEXT), {
      onNone: () => Option.match(after, { onNone: () => NONE, onSome: (point) => point.value }),
      onSome: (left) =>
        Option.match(after, {
          onNone: () => left.value,
          onSome: (right) =>
            left.value +
            ((right.value - left.value) * (tick - left.tick)) / (right.tick - left.tick),
        }),
    });
  };
};

const straightAt = (bar: Span, envelope: Envelope): From<number, number> => {
  const at = valueAt(envelope.points);
  const from = at(bar.start);
  const to = at(endOfSpan(bar));
  return (tick) => from + ((to - from) * (tick - bar.start)) / bar.length;
};

const insideOf =
  (bar: Span): From<readonly MixPoint[], readonly MixPoint[]> =>
  (points) => {
    const indexOf = firstIndexIn(points);
    return points.slice(
      indexOf((point) => point.tick > bar.start),
      indexOf((point) => point.tick >= endOfSpan(bar)),
    );
  };

const bentPointsOf =
  (bar: Span): From<Envelope, number> =>
  (envelope) => {
    const unit = UNITS[envelope.parameter];
    const straight = straightAt(bar, envelope);
    return Arr.countBy(
      insideOf(bar)(envelope.points),
      ({ tick, value }) => unit(value) !== unit(straight(tick)),
    );
  };

export const straightenedIn =
  (bar: Span): From<PlannedPart, number> =>
  (planned) =>
    pipe(planned.mix.envelopes, Arr.map(bentPointsOf(bar)), Num.sumAll);

const rampOf =
  (bar: Span, name: string): From<Envelope, Option.Option<string>> =>
  (envelope) => {
    const at = valueAt(envelope.points);
    const unit = UNITS[envelope.parameter];
    const from = unit(at(bar.start));
    const to = unit(at(endOfSpan(bar)));
    return pipe(
      Option.some(`automate ${name}.${envelope.parameter} ${from} -> ${to} over 1bar`),
      Option.filter(() => from !== to),
    );
  };

export const automationLinesOf =
  (bar: Span): From<PlannedPart, readonly string[]> =>
  (planned) =>
    pipe(
      planned.mix.envelopes,
      Arr.filter((envelope) => Arr.length(envelope.points) > NEXT),
      Arr.map(rampOf(bar, planned.name)),
      Arr.getSomes,
    );

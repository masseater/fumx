import { Array as Arr, Option, pipe } from "effect";
import type { MidiEvent } from "midi-file";

import type { From } from "#/from.ts";
import { TICKS_PER_WHOLE } from "#/ticks.ts";

/** @hime5 fumx.placed.quarters-per-whole */
const QUARTERS_PER_WHOLE = 4;

/** @hime5 fumx.placed.none */
const NONE = 0;

/** @hime5 fumx.placed.next */
const NEXT = 1;

export type ChannelEvent = Exclude<
  Extract<MidiEvent, { readonly channel: number }>,
  { readonly type: "channelPrefix" }
>;

/** @hime5 fumx.placed.placed-event */
export interface PlacedEvent {
  readonly tick: number;
  readonly event: ChannelEvent;
}

/** @hime5 fumx.placed.placed */
export interface Placed {
  readonly tick: number;
  readonly exact: boolean;
  readonly event: MidiEvent;
}

export const isChannelEvent = (event: MidiEvent): event is ChannelEvent =>
  event.type !== "channelPrefix" && "channel" in event;

export const placedOf =
  (ppq: number): From<readonly MidiEvent[], readonly Placed[]> =>
  (events) => {
    const raw = Arr.scan(events, NONE, (tick, event) => tick + event.deltaTime);
    return pipe(
      events,
      Arr.map((event, index) => {
        const absolute = Option.getOrElse(Arr.get(raw, index + NEXT), () => NONE);
        const exact = (absolute * TICKS_PER_WHOLE) / (ppq * QUARTERS_PER_WHOLE);
        return { tick: Math.round(exact), exact: Number.isInteger(exact), event };
      }),
    );
  };

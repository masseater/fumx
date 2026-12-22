import { Effect } from "effect";

import { midiToFumx } from "#/convert-midi/index.ts";

import { roundTrip } from "./round-trip.ts";

type MidiFile = Parameters<typeof midiToFumx>[0];

/** @hime5 fumx.midi-to-fumx.midi-source */
export interface MidiSource extends MidiFile {
  readonly path: string;
}

export const convertMidiFile = Effect.fn(function* convert(source: MidiSource) {
  const fumx = yield* midiToFumx(source);
  return yield* roundTrip(source.path, fumx);
});

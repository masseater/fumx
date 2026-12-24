import { Array as Arr, Match, Number as Num, Option, pipe } from "effect";
import type { MidiData } from "midi-file";

import type { From } from "#/from.ts";
import { TICKS_PER_WHOLE } from "#/ticks.ts";

import { isChannelEvent } from "./placed.ts";
import type { ChannelEvent } from "./placed.ts";

/** @hime5 fumx.midi-check.none */
const NONE = 0;

/** @hime5 fumx.midi-check.data-byte */
const DATA_BYTE = { minimum: NONE, maximum: 127 } as const;

/** @hime5 fumx.midi-check.bend-center */
const BEND_CENTER = 8192;

/** @hime5 fumx.midi-check.data-bytes */
const DATA_BYTES = 128;

const dataBytesOf: From<ChannelEvent, readonly number[]> = (event) =>
  Match.value(event).pipe(
    Match.discriminatorsExhaustive("type")({
      noteOn: (on) => [on.noteNumber, on.velocity],
      noteOff: (off) => [off.noteNumber, off.velocity],
      controller: (cc) => [cc.controllerType, cc.value],
      programChange: (change) => [change.programNumber],
      channelAftertouch: (pressure) => [pressure.amount],
      noteAftertouch: (pressure) => [pressure.noteNumber, pressure.amount],
      pitchBend: (bend) => [Math.floor((bend.value + BEND_CENTER) / DATA_BYTES)],
    }),
  );

const hasPlayableBytes: From<MidiData, boolean> = (midi) =>
  pipe(
    midi.tracks,
    Arr.flatten,
    Arr.filter(isChannelEvent),
    Arr.flatMap(dataBytesOf),
    Arr.every(Num.between(DATA_BYTE)),
  );

/** @hime5 fumx.midi-check.chunk-name-bytes */
const NAME_BYTES = 4;

/** @hime5 fumx.midi-check.chunk-head-bytes */
const HEAD_BYTES = 8;

/** @hime5 fumx.midi-check.chunk */
interface Chunk {
  readonly name: string;
  readonly end: number;
}

const chunkAt = (bytes: Uint8Array, at: number): Option.Option<Chunk> => {
  if (at + HEAD_BYTES > bytes.length) {
    return Option.none();
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Option.some({
    name: new TextDecoder("latin1").decode(bytes.subarray(at, at + NAME_BYTES)),
    end: at + HEAD_BYTES + view.getUint32(at + NAME_BYTES),
  });
};

const chunksOf: From<Uint8Array, readonly Chunk[]> = (bytes) =>
  Arr.unfold(NONE, (at) =>
    pipe(
      chunkAt(bytes, at),
      Option.map((chunk) => [chunk, chunk.end] as const),
    ),
  );

const endsWithChunk: From<Uint8Array, boolean> = (bytes) =>
  pipe(
    Arr.last(chunksOf(bytes)),
    Option.exists((chunk) => chunk.end === bytes.length),
  );

const endsTrack: From<MidiData, boolean> = (midi) =>
  pipe(Arr.last(midi.tracks), Option.exists(Arr.some((event) => event.type === "endOfTrack")));

/** @hime5 fumx.midi-check.parsed */
interface Parsed {
  readonly bytes: Uint8Array;
  readonly midi: MidiData;
}

export const isWhole: From<Parsed, boolean> = ({ bytes, midi }) =>
  hasPlayableBytes(midi) && (endsWithChunk(bytes) || endsTrack(midi));

export const unreadTracksOf: From<Parsed, number> = ({ bytes, midi }) => {
  const present = Arr.countBy(chunksOf(bytes), (chunk) => chunk.name === "MTrk");
  return Math.max(present, midi.header.numTracks) - midi.tracks.length;
};

/** @hime5 fumx.midi-check.signature */
interface Signature {
  readonly numerator: number;
  readonly denominator: number;
}

export const isPlayableMeter: From<Signature, boolean> = ({ numerator, denominator }) =>
  numerator > NONE && denominator > NONE && Number.isInteger(TICKS_PER_WHOLE / denominator);

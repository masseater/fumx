import { expect, it } from "@effect/vitest";
import { Array as Arr, Effect, String as Str, pipe } from "effect";
import { writeMidi } from "midi-file";
import type { MidiEvent } from "midi-file";

import { convertMidiFile } from "./midi-to-fumx.ts";

/** @hime5 fumx.test.odd-midi.track */
type Track = readonly MidiEvent[];

/** @hime5 fumx.test.odd-midi.note */
const NOTE = { channel: 0, noteNumber: 60, velocity: 90 } as const;

/** @hime5 fumx.test.odd-midi.kick */
const KICK = { channel: 9, noteNumber: 36, velocity: 90 } as const;

/** @hime5 fumx.test.odd-midi.beat */
const BEAT = 480;

/** @hime5 fumx.test.odd-midi.bar */
const BAR = 1920;

/** @hime5 fumx.test.odd-midi.start */
const START = 0;

/** @hime5 fumx.test.odd-midi.track-count-at */
const TRACK_COUNT_AT = 11;

/** @hime5 fumx.test.odd-midi.two-tracks */
const TWO_TRACKS = 2;

/** @hime5 fumx.test.odd-midi.pan */
const PAN = { channel: 0, controllerType: 10, value: 64 } as const;

/** @hime5 fumx.test.odd-midi.end */
const END: MidiEvent = { deltaTime: 0, meta: true, type: "endOfTrack" };

const played = (note: typeof NOTE | typeof KICK, length: number): Track => [
  { ...note, deltaTime: 0, type: "noteOn" },
  { ...note, deltaTime: length, type: "noteOff" },
];

const named = (text: string): MidiEvent => ({ deltaTime: 0, meta: true, type: "trackName", text });

const sung = (text: string): MidiEvent => ({ deltaTime: 0, meta: true, type: "lyrics", text });

const ended = (tracks: readonly Track[]): MidiEvent[][] =>
  pipe(
    tracks,
    Arr.map((track) => Arr.append(track, END)),
  );

const fileOf = (tracks: readonly Track[]): Uint8Array =>
  Uint8Array.from(
    writeMidi({
      header: { format: 1, numTracks: tracks.length, ticksPerBeat: BEAT },
      tracks: ended(tracks),
    }),
  );

const bytesAsText = (hex: string): string => Buffer.from(hex, "hex").toString("latin1");

/** @hime5 fumx.test.odd-midi.odd-case */
interface OddCase {
  readonly name: string;
  readonly tracks: readonly Track[];
  readonly lines: readonly string[];
  readonly unwritten?: Readonly<Record<string, number>>;
}

/** @hime5 fumx.test.odd-midi.cases */
const CASES: readonly OddCase[] = [
  {
    name: "a UTF-8 name and lyric",
    tracks: [
      [named(bytesAsText("e69bb2e5908d"))],
      [sung(bytesAsText("e3818b")), ...played(NOTE, BEAT)],
    ],
    lines: [
      'song "曲名"',
      '  acoustic-grand-piano: C4 1/4 vel 0.709 off 0.709 lyric "か", rest 3/4',
    ],
  },
  {
    name: "a Shift_JIS name and lyric",
    tracks: [[named(bytesAsText("8bc896bc"))], [sung(bytesAsText("82a9")), ...played(NOTE, BEAT)]],
    lines: [
      'song "曲名"',
      '  acoustic-grand-piano: C4 1/4 vel 0.709 off 0.709 lyric "か", rest 3/4',
    ],
  },
  {
    name: "a track named in letters that no name of a song may hold",
    tracks: [[], [named(bytesAsText("e38186e3819f")), ...played(NOTE, BAR)]],
    lines: ["track acoustic-grand-piano instrument acoustic-grand-piano // うた"],
  },
  {
    name: "a track whose name survives as a name of a song",
    tracks: [[], [named("Lead (Old)"), ...played(NOTE, BAR)]],
    lines: ["track lead-old instrument acoustic-grand-piano"],
  },
  {
    name: "a lyric on a drum hit",
    tracks: [[named("Kit"), sung("boom"), ...played(KICK, BEAT)]],
    lines: ["  kit: bass-drum-1 1/4 vel 0.709 off 0.709, rest 3/4"],
    unwritten: { lyrics: 1 },
  },
  {
    name: "a track whose name starts like a count",
    tracks: [[], [named("x8 lead"), ...played(NOTE, BAR)]],
    lines: ["  x8-lead: C4 1/1 vel 0.709 off 0.709"],
  },
  {
    name: "a controller at the end of the last bar",
    tracks: [[...played(NOTE, BAR), { ...PAN, deltaTime: 0, type: "controller" }]],
    lines: ["bar {", "  acoustic-grand-piano.cc 10: 64 1/1"],
  },
  {
    name: "a meter of 0 beats",
    tracks: [
      [
        {
          deltaTime: 0,
          meta: true,
          type: "timeSignature",
          numerator: 0,
          denominator: 4,
          metronome: 24,
          thirtyseconds: 8,
        },
        ...played(NOTE, BAR),
      ],
    ],
    lines: ["bar meter 4/4 tempo 120bpm {"],
    unwritten: { timeSignature: 1 },
  },
];

for (const { name, tracks, lines, unwritten } of CASES) {
  it.effect(`converts ${name}`, () =>
    Effect.gen(function* odd() {
      const bytes = fileOf(tracks);
      const converted = yield* convertMidiFile({ bytes, title: "odd", path: "/odd.fumx" });

      expect(converted.comparison.matches).toBe(true);
      expect(converted.adjustments.unwritten).toStrictEqual(unwritten ?? {});
      expect(Str.split("\n")(converted.text)).toStrictEqual(expect.arrayContaining([...lines]));
    }),
  );
}

it.effect("refuses a file that was cut off", () =>
  Effect.gen(function* cut() {
    const whole = fileOf([played(NOTE, BAR)]);
    const failure = yield* Effect.flip(
      convertMidiFile({ bytes: whole.subarray(START, -END.type.length), title: "cut", path: "/x" }),
    );

    expect(failure.message).toBe("The MIDI file is damaged or cut off");
  }),
);

it.effect("counts a track that the file announces and does not hold", () =>
  Effect.gen(function* missing() {
    const { adjustments } = yield* convertMidiFile({
      bytes: fileOf([played(NOTE, BAR)]).with(TRACK_COUNT_AT, TWO_TRACKS),
      title: "missing",
      path: "/missing.fumx",
    });

    expect(adjustments.unwritten).toStrictEqual({ track: 1 });
  }),
);

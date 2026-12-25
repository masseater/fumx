import { layer as services } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import { Array as Arr, Effect, FileSystem, Schema, pipe } from "effect";
import type { PlatformError } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { writeMidi } from "midi-file";

import { AnalysisSchema } from "#/analyze-song/index.ts";

import { reportCommand } from "./song-report-command.ts";

/** @hime5 fumx.test.song-report.command */
const COMMAND = new URL("../bin/fumx.ts", import.meta.url).pathname;

/** @hime5 fumx.test.song-report.timeout */
const TIMEOUT = 20_000;

/** @hime5 fumx.test.song-report.calling */
const CALLING = `song "calls"

instrument keys sample "keys.flac" root C4

track pad instrument keys role harmony

fn same(note: pitch): pitch { return note }
fn above(note: pitch): pitch { return same(note + 1st) }

bar meter 4/4 tempo 120bpm {
  pad: (above(B3)) 1/1
  pad: [E4 G4] 1/1
}
`;

/** @hime5 fumx.test.song-report.meter */
const METER = {
  meta: true,
  type: "timeSignature",
  denominator: 4,
  metronome: 24,
  thirtyseconds: 8,
} as const;

/** @hime5 fumx.test.song-report.chord */
const CHORD = [{ noteNumber: 60 }, { noteNumber: 64 }, { noteNumber: 67 }];

/** @hime5 fumx.song-report-command-boundary-test.held-from */
const heldFrom = pipe(
  CHORD,
  Arr.map((note) => ({ ...note, type: "noteOn", deltaTime: 0, channel: 0, velocity: 90 }) as const),
);

/** @hime5 fumx.song-report-command-boundary-test.let-go */
const letGo = pipe(
  CHORD,
  Arr.map((note) => ({ ...note, type: "noteOff", deltaTime: 0, channel: 0, velocity: 0 }) as const),
);

/** @hime5 fumx.test.song-report.cut-bar */
const CUT_BAR = Uint8Array.from(
  writeMidi({
    header: { format: 0, numTracks: 1, ticksPerBeat: 28_672 },
    tracks: [
      [
        { ...METER, deltaTime: 0, numerator: 12 },
        ...heldFrom,
        { ...METER, deltaTime: 344_063, numerator: 4 },
        ...letGo,
        { deltaTime: 0, meta: true, type: "endOfTrack" },
      ],
    ],
  }),
);

const printed = (
  ...given: readonly string[]
): Effect.Effect<string, PlatformError.PlatformError, ChildProcessSpawner.ChildProcessSpawner> =>
  Effect.gen(function* running() {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    return yield* spawner.string(ChildProcess.make(process.execPath, [COMMAND, ...given]));
  });

const chordsIn = Effect.fnUntraced(function* chordsIn(report: string) {
  const { chords } = yield* Schema.decodeEffect(Schema.fromJsonString(AnalysisSchema))(report);
  return pipe(
    chords,
    Arr.map(({ symbol }) => symbol),
  );
});

layer(services)("fumx report", (it) => {
  it.effect("prints nothing but the report of a song that calls a function in another", () =>
    Effect.gen(function* calling() {
      const fs = yield* FileSystem.FileSystem;
      const directory = yield* fs.makeTempDirectoryScoped({ prefix: "fumx-" });
      yield* fs.writeFileString(`${directory}/calls.fumx`, CALLING);
      const report = yield* printed(reportCommand.name, `${directory}/calls.fumx`);
      const chords = yield* chordsIn(report);

      expect(chords).toStrictEqual(["CM"]);
    }),
  );

  it.effect(
    "names the chords of a MIDI file that changes its meter just before a bar ends",
    () =>
      Effect.gen(function* cutting() {
        const fs = yield* FileSystem.FileSystem;
        const directory = yield* fs.makeTempDirectoryScoped({ prefix: "fumx-" });
        yield* fs.writeFile(`${directory}/cut.mid`, CUT_BAR);
        yield* printed("convert", `${directory}/cut.mid`);
        const song = yield* fs.readFileString(`${directory}/cut.fumx`);
        const report = yield* printed(reportCommand.name, `${directory}/cut.fumx`);
        const chords = yield* chordsIn(report);

        expect(song).toContain("meter 344063/114688");
        expect(chords).toStrictEqual(["CM"]);
      }),
    { timeout: TIMEOUT },
  );
});

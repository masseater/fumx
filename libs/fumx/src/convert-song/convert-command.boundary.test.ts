import { layer as services } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import { Effect, FileSystem, Result } from "effect";
import { Command } from "effect/cli";
import { writeMidi } from "midi-file";

import { convertCommand } from "./convert-command.ts";

/** @hime5 fumx.test.convert-command.midi */
const MIDI = Uint8Array.from(
  writeMidi({
    header: { format: 0, numTracks: 1, ticksPerBeat: 480 },
    tracks: [
      [
        { deltaTime: 0, type: "noteOn", channel: 0, noteNumber: 60, velocity: 90 },
        { deltaTime: 1920, type: "noteOff", channel: 0, noteNumber: 60, velocity: 0 },
        { deltaTime: 0, meta: true, type: "endOfTrack" },
      ],
    ],
  }),
);

const run = Command.runWith(convertCommand, { version: "0.0.0" });

/** @hime5 fumx.test.convert-command.edited */
const EDITED = 'song "edited by hand"\n';

/** @hime5 fumx.test.convert-command.converting */
const converting = Effect.gen(function* converting() {
  const fs = yield* FileSystem.FileSystem;
  const directory = yield* fs.makeTempDirectoryScoped({ prefix: "fumx-" });
  const input = `${directory}/take.mid`;
  yield* fs.writeFile(input, MIDI);
  yield* run([input]);
  return { fs, input, output: `${directory}/take.fumx` };
});

layer(services)("fumx convert", (it) => {
  it.effect("keeps a song that was edited", () =>
    Effect.gen(function* edited() {
      const { fs, input, output } = yield* converting;
      yield* fs.writeFileString(output, EDITED);
      const refused = yield* Effect.result(run([input]));
      const kept = yield* fs.readFileString(output);

      expect(Result.isFailure(refused)).toBe(true);
      expect(kept).toBe(EDITED);
    }),
  );

  it.effect("replaces an edited song with --force, and an untouched one without", () =>
    Effect.gen(function* forced() {
      const { fs, input, output } = yield* converting;
      const converted = yield* fs.readFileString(output);
      yield* run([input]);
      yield* fs.writeFileString(output, EDITED);
      yield* run([input, "--force"]);
      const replaced = yield* fs.readFileString(output);

      expect(replaced).toBe(converted);
    }),
  );
});

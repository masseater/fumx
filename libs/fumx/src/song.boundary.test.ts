import { runInNewContext } from "node:vm";

import { layer as fixtureLayer } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import { Effect, FileSystem, Path, Schema } from "effect";
import { writeMidi } from "midi-file";
import { build } from "vite-plus";

import { alsToFumx } from "#/convert-als/index.ts";
import { midiToFumx } from "#/convert-midi/index.ts";

import { readSong } from "./song.ts";

/** @hime5 fumx.song-boundary-test.modules */
const MODULES = "node_modules";

/** @hime5 fumx.song-boundary-test.script */
const SCRIPT = "page.js";

/** @hime5 fumx.song-boundary-test.text */
const TEXT = `song "page"
instrument piano sample "piano.flac" root C4
track keys instrument piano role harmony
bar meter 4/4 tempo 120bpm {
  keys: [C4 E4 G4] 1/1
}
`;

/** @hime5 fumx.song-boundary-test.midi */
const MIDI = {
  title: "page",
  bytes: Uint8Array.from(
    writeMidi({
      header: { format: 0, numTracks: 1, ticksPerBeat: 480 },
      tracks: [
        [
          { type: "noteOn", deltaTime: 0, channel: 0, noteNumber: 60, velocity: 96 },
          { type: "noteOff", deltaTime: 480, channel: 0, noteNumber: 60, velocity: 0 },
          { type: "endOfTrack", deltaTime: 0, meta: true },
        ],
      ],
    }),
  ),
};

const pathOf = (file: string): string => new URL(file, import.meta.url).pathname;

/** @hime5 fumx.song-boundary-test.page */
const PAGE = `import { Effect } from "effect";
import { alsToFumx } from "${pathOf("convert-als/index.ts")}";
import { midiToFumx } from "${pathOf("convert-midi/index.ts")}";
import { readSong } from "${pathOf("song.ts")}";

const song = readSong({ path: "/page.fumx", read: () => Effect.succeed(text) });
Effect.runPromise(Effect.all([song, midiToFumx(midi), alsToFumx(live)])).then(
  (made) => tell(JSON.stringify(made)),
  (failure) => tell(String(failure)),
);
`;

/** @hime5 fumx.song-boundary-test.web */
const WEB = {
  AbortController,
  Blob,
  DecompressionStream,
  Response,
  TextDecoder,
  TextEncoder,
  URL,
  performance,
  queueMicrotask,
  setTimeout,
};

const scriptOfPage = Effect.fnUntraced(function* scriptOfPage() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* fs.makeTempDirectoryScoped({ prefix: "fumx-page-" });
  const [input, outDir] = [path.join(directory, "page.ts"), path.join(directory, "built")];
  yield* fs.symlink(pathOf(`../${MODULES}`), path.join(directory, MODULES));
  yield* fs.writeFileString(input, PAGE);
  const output = { format: "iife", codeSplitting: false, entryFileNames: SCRIPT } as const;
  yield* Effect.promise(() =>
    build({
      root: directory,
      configFile: false,
      logLevel: "error",
      build: { outDir, rolldownOptions: { input, output } },
    }),
  );
  return yield* fs.readFileString(path.join(outDir, SCRIPT));
});

const answerInPage = (script: string, given: object): Effect.Effect<string> =>
  Effect.callback((resume) => {
    runInNewContext(script, {
      ...WEB,
      ...given,
      tell: (answer: string) => {
        resume(Effect.succeed(answer));
      },
    });
  });

layer(fixtureLayer)("the entries that a web page uses", (it) => {
  it.effect("read and convert in a page as they do in Node.js", () =>
    Effect.gen(function* inPage() {
      const fs = yield* FileSystem.FileSystem;
      const set = yield* fs.readFile(pathOf("convert-als/fixtures/dawtool/L12-automation.als"));
      const live = { title: "page", bytes: Uint8Array.from(set) };
      const script = yield* scriptOfPage();
      const answer = yield* answerInPage(script, { text: TEXT, midi: MIDI, live });
      const song = readSong({ path: "/page.fumx", read: () => Effect.succeed(TEXT) });
      const made = yield* Effect.all([song, midiToFumx(MIDI), alsToFumx(live)], { concurrency: 1 });
      const written = yield* Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown))(made);

      expect(answer).toBe(written);
    }),
  );
});

import { layer as services } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import { fumx } from "@r_masseater/fumx";
import type { installAll, defineTool } from "@r_masseater/vpa";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, pipe } from "effect";

import type { FumxSettings } from "#/settings-types.ts";

import { classical, harmony, pop, recommended } from "./index.ts";

type Finding = Effect.Success<ReturnType<typeof lintFiles>>[number];

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

/** @hime5 fumx-rules.test.presets-index.path */
const PATH = "song.fumx";

const song = (bars: string): string => `song "test"

instrument keys sample "keys.flac" root C4

track lead instrument keys role melody
track pad instrument keys role harmony
track bass instrument keys role bass

${bars}
`;

const printed = ({ file, line, column, rule, message }: Finding): string =>
  `${file}:${String(line)}:${String(column)} ${rule} ${message}`;

const rulesOf = (
  text: string,
  config: FumxSettings,
): Effect.Effect<readonly string[], ToolError, ToolServices> =>
  pipe(
    lintFiles(fumx(), { files: { [PATH]: text }, settings: config }),
    Effect.map(Arr.map((diagnostic) => diagnostic.rule)),
  );

const linesOf = (
  text: string,
  config: FumxSettings,
): Effect.Effect<readonly string[], ToolError, ToolServices> =>
  pipe(
    lintFiles(fumx(), { files: { [PATH]: text }, settings: config }),
    Effect.map(Arr.map(printed)),
  );

/** @hime5 fumx-rules.test.presets-index.clean-song */
const CLEAN = song(`bar meter 4/4 tempo 120bpm {
  lead: E4 1/4, D4 1/4, C4 1/2
  pad:  [C3 E3 G3] 1/1
  bass: C2 1/1
}
bar {
  lead: B4 1/4, A4 1/4, G4 1/2
  pad:  [D3 G3 B3] 1/1
  bass: G1 1/1
}`);

layer(services)("finds nothing in a plain progression", (it) => {
  it.effect("finds nothing in a plain progression", () =>
    Effect.gen(function* clean() {
      const found = yield* linesOf(CLEAN, { extends: [recommended(), classical()] });

      expect(found).toStrictEqual([]);
    }),
  );
});

layer(services)("pop flags a note outside the key and the chord", (it) => {
  it.effect("pop flags a note outside the key and the chord", () =>
    Effect.gen(function* outOfKey() {
      const text = song(`bar meter 4/4 tempo 120bpm {
  lead: E4 1/4, D#4 1/4, C4 1/2
  pad:  [C3 E3 G3] 1/1
  bass: C2 1/1
}`);
      const found = yield* linesOf(text, pop());

      expect(found).toStrictEqual([
        "song.fumx:10:17 pop/out-of-key D#4 in lead is outside C major and the chord under it [Move it a semitone, or turn the rule off for this song in overrides if the borrowed note is intended]",
      ]);
    }),
  );
});

layer(services)("pop flags a part outside its range and a leap over an octave", (it) => {
  it.effect("pop flags a part outside its range and a leap over an octave", () =>
    Effect.gen(function* range() {
      const text = song(`bar meter 4/4 tempo 120bpm {
  lead: C4 1/2, D6 1/2
  bass: C2 1/1
}`);
      const found = yield* rulesOf(text, pop());

      expect(found).toStrictEqual(["pop/part-range", "pop/melody-leap"]);
    }),
  );
});

layer(services)("pop takes ranges per track", (it) => {
  it.effect("pop takes ranges per track", () =>
    Effect.gen(function* ranges() {
      const text = song(`bar meter 4/4 tempo 120bpm {
  lead: A4 1/1
}`);
      const found = yield* rulesOf(text, pop({ ranges: { lead: ["C3", "G4"] } }));

      expect(found).toStrictEqual(["pop/part-range"]);
    }),
  );
});

layer(services)("pop flags a sung line with no rest", (it) => {
  it.effect("pop flags a sung line with no rest", () =>
    Effect.gen(function* breath() {
      const text = song(`bar meter 4/4 tempo 60bpm {
  lead: C4 1/1
}
bar {
  lead: D4 1/1
}
bar {
  lead: E4 1/1
}`);
      const found = yield* rulesOf(text, pop());

      expect(found).toStrictEqual(["pop/breath"]);
    }),
  );
});

layer(services)("pop lets each rest start a new phrase", (it) => {
  it.effect("pop lets each rest start a new phrase", () =>
    Effect.gen(function* rests() {
      const text = song(`bar meter 4/4 tempo 60bpm {
  lead: C4 3/4, rest 1/4
}
bar {
  lead: D4 3/4, rest 1/4
}
bar {
  lead: E4 3/4, rest 1/4
}
bar {
  lead: F4 3/4, rest 1/4
}`);
      const found = yield* rulesOf(text, pop());

      expect(found).toStrictEqual([]);
    }),
  );
});

layer(services)(
  "harmony flags clashes, low intervals, crowded low mids and chords above the melody",
  (it) => {
    it.effect(
      "harmony flags clashes, low intervals, crowded low mids and chords above the melody",
      () =>
        Effect.gen(function* harmonies() {
          const text = song(`bar meter 4/4 tempo 120bpm {
  lead: C5 1/1
  pad:  [B4 D5] 1/1
}
bar {
  pad:  [C3 D3 G3 A3] 1/1
  bass: C2 1/1
}`);
          const found = yield* rulesOf(text, harmony());

          expect(Arr.dedupe(found)).toStrictEqual([
            "harmony/semitone-clash",
            "harmony/chord-above-melody",
            "harmony/crowded-low-mids",
            "harmony/low-interval-limit",
          ]);
        }),
    );
  },
);

layer(services)("harmony flags chord voices that leap", (it) => {
  it.effect("harmony flags chord voices that leap", () =>
    Effect.gen(function* leaps() {
      const text = song(`bar meter 4/4 tempo 120bpm {
  pad: [C4 E4 G4] 1/2, [A4 C#5 E5] 1/2
}`);
      const found = yield* rulesOf(text, harmony());

      expect(found).toStrictEqual(["harmony/voice-jump"]);
    }),
  );
});

layer(services)("classical flags parallel fifths and a dissonance that does not resolve", (it) => {
  it.effect("classical flags parallel fifths and a dissonance that does not resolve", () =>
    Effect.gen(function* parallels() {
      const text = song(`bar meter 4/4 tempo 120bpm {
  lead: G4 1/2, A4 1/2
  bass: C3 1/2, D3 1/2
}
bar {
  lead: F4 1/2, G4 1/2
  bass: C3 1/1
}`);
      const found = yield* rulesOf(text, classical());

      expect(found).toStrictEqual([
        "classical/parallel-perfects",
        "classical/unresolved-dissonance",
      ]);
    }),
  );
});

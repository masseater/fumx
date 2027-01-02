import { layer as services } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import { fumx } from "@r_masseater/fumx";
import type { installAll, defineTool } from "@r_masseater/vpa";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, pipe } from "effect";

import type { FumxSettings } from "#/settings-types.ts";
import type { StyleRules } from "#/style-rules.ts";

import { bach, progressions, styleRules } from "./index.ts";

type Finding = Effect.Success<ReturnType<typeof lintFiles>>[number];

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

/** @hime5 fumx-rules.test.presets-style.path */
const PATH = "song.fumx";

const song = (chords: readonly string[]): string => `song "test"

instrument keys sample "keys.flac" root C4

track pad instrument keys role harmony
track bass instrument keys role bass

bar meter 4/4 tempo 100bpm section verse {
${pipe(
  chords,
  Arr.map((chord) => `  pad: [${chord}] 1/1`),
  Arr.join("\n}\nbar {\n"),
)}
}
`;

const printed = ({ file, line, column, rule, message }: Finding): string =>
  `${file}:${String(line)}:${String(column)} ${rule} ${message}`;

const messagesOf = (
  text: string,
  config: FumxSettings,
): Effect.Effect<readonly string[], ToolError, ToolServices> =>
  pipe(
    lintFiles(fumx(), { files: { [PATH]: text }, settings: config }),
    Effect.map(Arr.map((diagnostic) => diagnostic.message)),
  );

/** @hime5 fumx-rules.test.presets-style.oudou */
const OUDOU = song([
  "F3 A3 C4",
  "G3 B3 D4",
  "E3 G3 B3",
  "A3 C4 E4",
  "F3 A3 C4",
  "G3 B3 D4",
  "C3 E3 G3",
]);

/** @hime5 fumx-rules.test.presets-style.marusa */
const MARUSA = song(["F3 A3 C4 E4", "E3 G#3 B3 D4", "A3 C4 E4 G4", "D3 F3 A3 C4", "C3 E3 G3"]);

layer(services)("progressions names the progressions a song uses", (it) => {
  it.effect("progressions names the progressions a song uses", () =>
    Effect.gen(function* named() {
      const oudou = yield* messagesOf(OUDOU, progressions());
      const marusa = yield* messagesOf(MARUSA, progressions());

      expect(oudou).toStrictEqual([
        "王道進行 (IV–V–IIIm–VIm) starts in bar 1",
        "小室進行 (VIm–IV–V–I) starts in bar 4",
      ]);
      expect(marusa).toStrictEqual([
        "丸サ進行 (Just the Two of Us) (IVM7–III7–VIm7) starts in bar 1",
      ]);
    }),
  );
});

layer(services)("bach leaves a plain cadence alone", (it) => {
  it.effect("bach leaves a plain cadence alone", () =>
    Effect.gen(function* cadence() {
      const found = yield* messagesOf(
        song(["C3 E3 G3", "F3 A3 C4", "G3 B3 D4", "C3 E3 G3"]),
        bach(),
      );

      expect(found).toStrictEqual([]);
    }),
  );
});

layer(services)("bach flags a change that the chorales never make", (it) => {
  it.effect("bach flags a change that the chorales never make", () =>
    Effect.gen(function* rare() {
      const found = yield* messagesOf(
        song(["C3 E3 G3", "F3 A3 C4", "G3 B3 D4", "C3 E3 G3", "G3 B3 D4 F4", "D3 F3 A3"]),
        bach(),
      );

      expect(found).toStrictEqual([
        "V I V7 → IIm is rare in Bach chorales (0%) [Bach chorales usually goes to I (63%), IIIaug (19%), VIm (19%)]",
      ]);
    }),
  );
});

/** @hime5 fumx-rules.test.presets-style.rules */
const RULES: StyleRules = {
  name: "test style",
  habits: [
    {
      habit: { type: "chord", context: "I", next: "IV" },
      kind: "keep",
      aim: "softer turns",
      reason: "warm",
    },
    { habit: { type: "chord", context: "IV", next: "V" }, kind: "fix", aim: "fewer cadences" },
    {
      habit: { type: "chord", context: "V", next: "VIm" },
      kind: "suggest",
      aim: "deceptive turns",
    },
  ],
};

/** @hime5 fumx-rules.test.presets-style.habits-config */
const HABITS: FumxSettings = styleRules({ plugin: "mine", rules: RULES });

layer(services)("style rules flag a kept habit the song skips and name the aim", (it) => {
  it.effect("style rules flag a kept habit the song skips and name the aim", () =>
    Effect.gen(function* kept() {
      const text = song(["C3 E3 G3", "F3 A3 C4", "C3 E3 G3", "G3 B3 D4", "C3 E3 G3"]);
      const found = yield* pipe(
        lintFiles(fumx(), { files: { [PATH]: text }, settings: HABITS }),
        Effect.map(Arr.map(printed)),
      );

      expect(found).toStrictEqual([
        "song.fumx:18:9 mine/keep test style keeps I → IV here [softer turns: warm]",
        "song.fumx:21:9 mine/suggest V → VIm would fit test style here [deceptive turns]",
      ]);
    }),
  );
});

layer(services)("style rules flag a habit being fixed and leave the kept ones alone", (it) => {
  it.effect("style rules flag a habit being fixed and leave the kept ones alone", () =>
    Effect.gen(function* fixed() {
      const text = song(["C3 E3 G3", "F3 A3 C4", "G3 B3 D4", "A3 C4 E4"]);
      const found = yield* pipe(
        lintFiles(fumx(), { files: { [PATH]: text }, settings: HABITS }),
        Effect.map(Arr.map(printed)),
      );

      expect(found).toStrictEqual([
        "song.fumx:15:9 mine/fix IV → V is a habit test style is fixing [fewer cadences]",
      ]);
    }),
  );
});

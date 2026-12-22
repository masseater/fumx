import { layer as services } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import { definePlugin, format, lintText } from "@r_masseater/fumx";
import { Array as Arr, Effect, Record as Rec, pipe } from "effect";

import type { FumxSettings } from "#/song-types.ts";
import type { StyleTable } from "#/style-table.ts";

import { rareTransitionOf } from "./rare-transition.ts";

/** @hime5 fumx-rules.test.usual-next.path */
const PATH = "/song.fumx";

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

/** @hime5 fumx-rules.test.usual-next.usual-count */
const USUAL = 9;

/** @hime5 fumx-rules.test.usual-next.rare-count */
const RARE = 1;

/** @hime5 fumx-rules.test.usual-next.after-cadence-count */
const AFTER_CADENCE = 2;

/** @hime5 fumx-rules.test.usual-next.table */
const TABLE: StyleTable = {
  name: "test style",
  source: "test",
  order: 1,
  transitions: Rec.fromEntries([
    [
      "I",
      Rec.fromEntries([
        ["IV", USUAL],
        ["V", RARE],
      ]),
    ],
    ["V I", { IV: AFTER_CADENCE }],
  ]),
};

/** @hime5 fumx-rules.test.usual-next.style-config */
const STYLE: FumxSettings = {
  plugins: { style: definePlugin({ rules: { "rare-transition": rareTransitionOf(TABLE) } }) },
  rules: { "style/rare-transition": ["error", { share: 0.2, seen: 5 }] },
};

layer(services)(
  "a style table flags a change the style rarely makes and names what it does instead",
  (it) => {
    it.effect(
      "a style table flags a change the style rarely makes and names what it does instead",
      () =>
        Effect.gen(function* rare() {
          const text = song(["C3 E3 G3", "G3 B3 D4", "C3 E3 G3", "F3 A3 C4"]);
          const found = yield* pipe(
            lintText({ path: PATH, text, settings: STYLE }),
            Effect.map(Arr.map(format)),
          );

          expect(found).toStrictEqual([
            "/song.fumx:12:9 style/rare-transition I → V is rare in test style (10%) [test style usually goes to IV (90%), V (10%)]",
          ]);
        }),
    );
  },
);

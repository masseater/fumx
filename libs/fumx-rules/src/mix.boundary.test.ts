import { layer as services } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import { fumx } from "@r_masseater/fumx";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, pipe } from "effect";

import type { FumxSettings } from "#/settings-types.ts";

import { styleRules } from "./index.ts";
import type { StyleRules } from "./style-rules.ts";

type Finding = Effect.Success<ReturnType<typeof lintFiles>>[number];

/** @hime5 fumx-rules.test.mix.path */
const PATH = "song.fumx";

/** @hime5 fumx-rules.test.mix.song */
const SONG = `song "mix"

instrument keys sample "keys.flac" root C4

bus verb
track pad instrument keys role harmony volume -6dB pan -50% send verb +30%
track bass instrument keys role bass

bar meter 4/4 tempo 100bpm section verse {
  pad: [C3 E3 G3] 1/1
  automate pad.volume -6dB -> -12dB over 1bar
}
bar section chorus {
  pad: [F3 A3 C4] 1/1
}
`;

/** @hime5 fumx-rules.test.mix.style-rules */
const RULES: StyleRules = {
  name: "test style",
  habits: [
    { habit: { type: "pan", track: "pad", pan: -0.5 }, kind: "keep", aim: "wide pads" },
    { habit: { type: "pan", track: "pad", pan: 0 }, kind: "keep", aim: "centered pads" },
    {
      habit: { type: "move", track: "pad", parameter: "volume", direction: "down", edge: "before" },
      kind: "fix",
      aim: "build-ups",
    },
  ],
};

/** @hime5 fumx-rules.test.mix.mix-config */
const MIX: FumxSettings = styleRules({ plugin: "mine", rules: RULES });

const printed = ({ file, line, column, rule, message }: Finding): string =>
  `${file}:${String(line)}:${String(column)} ${rule} ${message}`;

layer(services)("mix rules check placement and the moves around a section change", (it) => {
  it.effect("mix rules check placement and the moves around a section change", () =>
    Effect.gen(function* mixed() {
      const found = yield* pipe(
        lintFiles(fumx(), { files: { [PATH]: SONG }, settings: MIX }),
        Effect.map(Arr.map(printed)),
      );

      expect(found).toStrictEqual([
        "song.fumx:10:9 mine/keep test style keeps pad pan 0% here [centered pads]",
        "song.fumx:14:9 mine/fix pad volume ↓ before section is a habit test style is fixing [build-ups]",
      ]);
    }),
  );
});

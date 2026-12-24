import { layer as services } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import { lintText } from "@r_masseater/fumx";
import { Effect, pipe } from "effect";

import { recommended } from "./index.ts";
import type { RuleOptions } from "./song-types.ts";

/** @hime5 fumx-rules.test.rule-options.song */
const SONG = `song "test"
instrument keys sample "keys.flac" root C4
track lead instrument keys role melody
bar meter 4/4 tempo 120bpm {
  lead: C4 1/1
}
`;

/** @hime5 fumx-rules.test.rule-options.refused */
const REFUSED: readonly (readonly [string, RuleOptions, string])[] = [
  ["pop/melody-leap", { maxLeap: 7 }, "maxLeap is not an option of this rule; it takes max"],
  ["pop/melody-leap", { max: "7" }, "max must be a number"],
  ["pop/breath", { second: 4 }, "second is not an option of this rule; it takes seconds, rest"],
  ["harmony/voice-jump", { max: ["4"] }, "max must be a number"],
  ["pop/part-range", { range: {} }, "range is not an option of this rule; it takes ranges"],
  ["pop/part-range", { ranges: ["A3", "E5"] }, "ranges must map a track or a role to its range"],
  [
    "pop/part-range",
    { ranges: { lead: ["E5", "A3"] } },
    'the range of lead must be two pitches from low to high, such as ["A3", "E5"]',
  ],
  [
    "pop/part-range",
    { ranges: { lead: ["A3", "H5"] } },
    'the range of lead must be two pitches from low to high, such as ["A3", "E5"]',
  ],
];

type Failure = Effect.Success<ReturnType<typeof lintText>>;

const failureOf = (
  rule: string,
  options: RuleOptions,
): Effect.Effect<string, Failure, Effect.Services<ReturnType<typeof lintText>>> =>
  pipe(
    lintText({
      path: "/song.fumx",
      text: SONG,
      settings: {
        extends: [recommended()],
        rules: { [rule]: ["error", options] },
      },
    }),
    Effect.flip,
    Effect.map((failure) => failure.message),
  );

layer(services)("options of the rules", (it) => {
  for (const [rule, options, reason] of REFUSED) {
    it.effect(`${rule} says ${reason}`, () =>
      Effect.map(failureOf(rule, options), (message) => {
        expect(message).toContain(rule);
        expect(message).toContain(reason);
      }),
    );
  }
});

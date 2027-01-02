import { layer as services } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import { fumx } from "@r_masseater/fumx";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Effect, pipe } from "effect";

import { recommended } from "./fumx-rules.ts";
import type { RuleEntry } from "./settings-types.ts";

type RuleOptions = Exclude<RuleEntry, string>[1];

/** @hime5 fumx-rules.test.rule-options.song */
const SONG = `song "test"
instrument keys sample "keys.flac" root C4
track lead instrument keys role melody
bar meter 4/4 tempo 120bpm {
  lead: C4 1/1
}
`;

/** @hime5 fumx-rules.test.rule-options.refusal */
interface Refusal {
  readonly rule: string;
  readonly options: RuleOptions;
  readonly reason: string;
}

/** @hime5 fumx-rules.test.rule-options.refused */
const REFUSED: readonly Refusal[] = [
  {
    rule: "pop/melody-leap",
    options: { maxLeap: 7 },
    reason: '["maxLeap"]: この名前は無い。使えるのは max',
  },
  { rule: "pop/melody-leap", options: { max: "7" }, reason: '["max"]: Expected number, got "7"' },
  {
    rule: "pop/breath",
    options: { second: 4 },
    reason: '["second"]: この名前は無い。使えるのは seconds, rest',
  },
  {
    rule: "harmony/voice-jump",
    options: { max: ["4"] },
    reason: '["max"]: Expected number, got ["4"]',
  },
  {
    rule: "pop/part-range",
    options: { range: {} },
    reason: '["range"]: この名前は無い。使えるのは ranges',
  },
  {
    rule: "pop/part-range",
    options: { ranges: ["A3", "E5"] },
    reason: '["ranges"]: Expected object, got ["A3","E5"]',
  },
  {
    rule: "pop/part-range",
    options: { ranges: { lead: ["E5", "A3"] } },
    reason: '["ranges"]["lead"]: Expected two pitches from low to high, such as ["A3", "E5"]',
  },
  {
    rule: "pop/part-range",
    options: { ranges: { lead: ["A3", "H5"] } },
    reason: '["ranges"]["lead"]: Expected two pitches from low to high, such as ["A3", "E5"]',
  },
];

type Failure = Effect.Success<ReturnType<typeof lintFiles>>;

const failureOf = (
  rule: string,
  options: RuleOptions,
): Effect.Effect<string, Failure, Effect.Services<ReturnType<typeof lintFiles>>> =>
  pipe(
    lintFiles(fumx(), {
      files: { "song.fumx": SONG },
      settings: {
        extends: [recommended()],
        rules: { [rule]: ["error", options] },
      },
    }),
    Effect.flip,
    Effect.map((failure) => failure.message),
  );

layer(services)("options of the rules", (it) => {
  it.effect.each(REFUSED)("$rule says $reason", ({ rule, options, reason }) =>
    Effect.map(failureOf(rule, options), (message) => {
      expect(message).toContain(rule);
      expect(message).toContain(reason);
    }),
  );
});

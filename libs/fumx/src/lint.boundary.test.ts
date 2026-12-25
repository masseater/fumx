import { layer as services } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import type { installAll, defineTool } from "@r_masseater/vpa";
import { Array as Arr, Effect, Option, Predicate, String as Str, pipe } from "effect";

import { format } from "./format.ts";
import { definePlugin, defineRule } from "./fumx.ts";
import { lintText } from "./lint-text.ts";
import type { FumxSettings, Rule } from "./types.ts";

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

/** @hime5 fumx.test.lint.high-midi */
const HIGH_MIDI = 72;

/** @hime5 fumx.test.lint.low-midi */
const LOW_MIDI = 48;

/** @hime5 fumx.test.lint.path */
const PATH = "/song.fumx";

const maxOf = (options: Readonly<Record<string, unknown>>): number =>
  pipe(
    Option.fromUndefinedOr(options["max"]),
    Option.filter(Predicate.isNumber),
    Option.getOrElse(() => HIGH_MIDI),
  );

/** @hime5 fumx.test.lint.too-high */
const tooHigh: Rule = defineRule({
  meta: { description: "Notes stay at or below C5 unless max says otherwise" },
  check: (context) => {
    for (const sounding of context.soundings) {
      if (sounding.midi > maxOf(context.options)) {
        context.report({
          line: sounding.line,
          column: sounding.column,
          message: `${sounding.track} is too high`,
          detail: "Move it down an octave",
        });
      }
    }
  },
});

/** @hime5 fumx.test.lint.too-low */
const tooLow: Rule = defineRule({
  meta: { description: "Notes stay at or above C3" },
  check: (context) => {
    for (const sounding of context.soundings) {
      if (sounding.midi < LOW_MIDI) {
        context.report({
          line: sounding.line,
          column: sounding.column,
          message: `${sounding.track} is too low`,
        });
      }
    }
  },
});

/** @hime5 fumx.test.lint.bars */
const bars: Rule = defineRule({
  meta: { description: "Reports the number of bars on the first line" },
  check: (context) => {
    context.report({ line: 1, message: `${String(context.song.bars.length)} bars` });
  },
});

/** @hime5 fumx.test.lint.broken */
const brokenRule: Rule = defineRule({
  meta: { description: "Throws" },
  check: () => {
    throw new Error("boom");
  },
});

/** @hime5 fumx.test.lint.range */
const range = definePlugin({ rules: { "too-high": tooHigh, "too-low": tooLow } });

/** @hime5 fumx.test.lint.extra */
const extra = definePlugin({ rules: { bars, broken: brokenRule } });

/** @hime5 fumx.test.lint.config */
const CONFIG: FumxSettings = {
  plugins: { range },
  rules: { "range/too-high": "error", "range/too-low": "error" },
};

const titled =
  (title: string) =>
  (body: string): string =>
    `song "${title}"

instrument lead sample "lead.flac" root C4

track lead instrument lead role melody

bar meter 4/4 tempo 120bpm {
${body}
}
`;

const song = titled("test");

const linesWith =
  (settings: FumxSettings) =>
  (text: string): Effect.Effect<readonly string[], ToolError, ToolServices> =>
    pipe(lintText({ path: PATH, text, settings }), Effect.map(Arr.map(format)));

const linesOf = linesWith(CONFIG);

/** @hime5 fumx.test.lint.too-high-message */
const HIGH = "lead is too high [Move it down an octave]";

layer(services)("reports what a rule finds with its position and how to fix it", (it) => {
  it.effect("reports what a rule finds with its position and how to fix it", () =>
    Effect.gen(function* position() {
      const found = yield* linesOf(song("  lead: C4 1/2, D6 1/2"));

      expect(found).toStrictEqual([`/song.fumx:8:17 range/too-high ${HIGH}`]);
    }),
  );
});

/** @hime5 fumx.test.lint.settings-cases */
interface SettingsCase {
  readonly name: string;
  readonly settings: FumxSettings;
  readonly expected: readonly string[];
}

const SETTINGS: readonly SettingsCase[] = [
  {
    name: "options that let the note through",
    settings: {
      plugins: { range },
      rules: { "range/too-high": ["error", { max: 90 }], "range/too-low": "off" },
    },
    expected: [],
  },
  {
    name: "options that still catch the note",
    settings: {
      plugins: { range },
      rules: { "range/too-high": ["error", { max: 80 }], "range/too-low": "off" },
    },
    expected: [`/song.fumx:8:9 range/too-high ${HIGH}`],
  },
  {
    name: "an error that keeps the options set below it",
    settings: {
      extends: [{ plugins: { range }, rules: { "range/too-high": ["error", { max: 90 }] } }],
      rules: { "range/too-high": "error", "range/too-low": "off" },
    },
    expected: [],
  },
  {
    name: "an override that turns the rule off for the file",
    settings: {
      extends: [CONFIG],
      overrides: [{ files: ["**/song.fumx"], rules: { "range/too-high": "off" } }],
    },
    expected: [],
  },
  {
    name: "an override whose pattern starts at the top directory",
    settings: {
      extends: [CONFIG],
      overrides: [{ files: ["song.fumx"], rules: { "range/too-high": "off" } }],
    },
    expected: [],
  },
];

layer(services)("settings", (it) => {
  it.effect.each(SETTINGS)("follows $name", ({ settings, expected }) =>
    Effect.map(linesWith(settings)(song("  lead: D6 1/1")), (found) => {
      expect(found).toStrictEqual(expected);
    }),
  );
});

layer(services)("does not run a rule that is off", (it) => {
  it.effect("does not run a rule that is off", () =>
    Effect.gen(function* off() {
      const config: FumxSettings = {
        extends: [CONFIG],
        plugins: { extra },
        rules: { "extra/broken": "off", "extra/bars": "off" },
      };
      const found = yield* linesWith(config)(song("  lead: C4 1/1"));

      expect(found).toStrictEqual([]);
    }),
  );
});

layer(services)("fails with the rule's name when a rule throws", (it) => {
  it.effect("fails with the rule's name when a rule throws", () =>
    Effect.gen(function* broken() {
      const config: FumxSettings = {
        plugins: { extra },
        rules: { "extra/broken": "error", "extra/bars": "off" },
      };
      const failure = yield* Effect.flip(linesWith(config)(song("  lead: C4 1/1")));

      expect(failure.message).toBe("extra/broken failed: Error: boom");
    }),
  );
});

layer(services)("sorts what every rule finds by line and then column", (it) => {
  it.effect("sorts what every rule finds by line and then column", () =>
    Effect.gen(function* sorted() {
      const config: FumxSettings = {
        extends: [CONFIG],
        plugins: { extra },
        rules: { "extra/bars": "error" },
      };
      const found = yield* linesWith(config)(song("  lead: C2 1/2, D6 1/2"));

      expect(found).toStrictEqual([
        "/song.fumx:1 extra/bars 1 bars",
        "/song.fumx:8:9 range/too-low lead is too low",
        `/song.fumx:8:17 range/too-high ${HIGH}`,
      ]);
    }),
  );
});

const isParseError = Str.includes(" fumx/parse ");

const onLine8 = Str.startsWith("/song.fumx:8:");

layer(services)(
  "reports a file that does not parse at the problem and runs no rule on it",
  (it) => {
    it.effect("reports a file that does not parse at the problem and runs no rule on it", () =>
      Effect.gen(function* parse() {
        const found = yield* linesOf(song("  lead: D6 1/1, H4"));

        expect(Arr.isReadonlyArrayNonEmpty(found)).toBe(true);
        expect(pipe(found, Arr.every(isParseError))).toBe(true);
        expect(pipe(found, Arr.every(onLine8))).toBe(true);
      }),
    );
  },
);

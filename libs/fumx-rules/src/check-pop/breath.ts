import { defineRule } from "@r_masseater/fumx";
import { Array as Arr, Number as Num, Option, pipe } from "effect";

import { numberOptions } from "#/rule-options.ts";
import type { Rule, Sounding } from "#/song-types.ts";
import { secondsBetween } from "#/time.ts";
import type { SecondsBetween } from "#/time.ts";
import { MELODIC, hasRole, reporterOf, topLineOf, tracksOf } from "#/voices.ts";
import type { Reporter } from "#/voices.ts";

/** @hime5 fumx-rules.breath.default-seconds */
const DEFAULT_SECONDS = 8;

/** @hime5 fumx-rules.breath.default-rest */
const DEFAULT_REST = 0.15;

/** @hime5 fumx-rules.breath.message-digits */
const DIGITS = 1;

/** @hime5 fumx-rules.breath.last-phrase-count */
const LAST = 1;

const optionsOf = numberOptions({ seconds: DEFAULT_SECONDS, rest: DEFAULT_REST });

/** @hime5 fumx-rules.breath.phrase */
type Phrase = Arr.NonEmptyReadonlyArray<Sounding>;

const phrasesOf =
  (secondsOf: SecondsBetween, rest: number) =>
  (line: readonly Sounding[]): readonly Phrase[] =>
    Arr.reduce(line, Arr.empty<Phrase>(), (phrases, note): readonly Phrase[] =>
      pipe(
        Arr.last(phrases),
        Option.filter((phrase) => secondsOf(Arr.lastNonEmpty(phrase).end, note.start) < rest),
        Option.match({
          onNone: () => Arr.append(phrases, Arr.of(note)),
          onSome: (phrase) => Arr.append(Arr.dropRight(phrases, LAST), Arr.append(phrase, note)),
        }),
      ),
    );

const endOf = (phrase: Phrase): number =>
  pipe(
    phrase,
    Arr.map((sounding) => sounding.end),
    Arr.max(Num.Order),
  );

const checkPhrase =
  (report: Reporter, secondsOf: SecondsBetween, max: number) =>
  (phrase: Phrase): void => {
    const first = Arr.headNonEmpty(phrase);
    const seconds = secondsOf(first.start, endOf(phrase));
    if (seconds > max) {
      report(`${String(first.line)}:${String(first.start)}`, {
        line: first.line,
        column: first.column,
        message: `${first.track} sings for ${seconds.toFixed(DIGITS)} seconds without a rest`,
        detail: "Put a short rest in the phrase",
      });
    }
  };

/** @hime5 fumx-rules.check-pop.breath */
export const breath: Rule = defineRule({
  meta: { description: "A sung line leaves room to breathe" },
  check: (context) => {
    const secondsOf = secondsBetween(context.song);
    const { seconds, rest } = optionsOf(context.options);
    const check = checkPhrase(reporterOf(context), secondsOf, seconds);
    const split = phrasesOf(secondsOf, rest);
    const melodic = pipe(context.soundings, Arr.filter(hasRole(MELODIC)));
    for (const track of tracksOf(melodic)) {
      for (const phrase of split(topLineOf(track))) {
        check(phrase);
      }
    }
  },
});

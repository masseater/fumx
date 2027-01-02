import { Array as Arr, Option, String as Str, pipe } from "effect";
import { DefaultLexerErrorMessageProvider, LangiumParserErrorMessageProvider } from "langium";
import type { LangiumCoreServices, Module, PartialLangiumCoreServices } from "langium";

import type { From } from "#/read-song/problem.ts";

import { wordsAmong, wordsBefore } from "./words.ts";

/** @hime5 fumx.syntax-messages.token-kind */
type TokenKind = Readonly<{ name: string }>;

/** @hime5 fumx.syntax-messages.token */
type Token = Readonly<{ image: string; tokenType: TokenKind }>;

/** @hime5 fumx.syntax-messages.stuck */
interface Stuck {
  readonly actual: readonly Token[];
  readonly words: readonly string[];
}

/** @hime5 fumx.syntax-messages.any-name */
const ANY_NAME = "ID";

/** @hime5 fumx.syntax-messages.rule-suffix */
const RULE_SUFFIX = "\u200B";

const restOf = <Item>(items: readonly Item[]): readonly Item[] =>
  pipe(
    Arr.tail(items),
    Option.getOrElse(() => []),
  );

const nameAhead: From<readonly TokenKind[], Option.Option<string>> = (path) =>
  pipe(
    Arr.head(path),
    Option.map(({ name }) => name),
  );

const fixedWords: From<readonly (readonly TokenKind[])[], readonly string[]> = (paths) => {
  const names = pipe(paths, Arr.map(nameAhead), Arr.getSomes, Arr.dedupe);
  if (Arr.contains(names, ANY_NAME)) {
    return [];
  }
  return wordsAmong(names);
};

const nameOf: From<readonly Token[], Option.Option<string>> = (actual) =>
  pipe(
    Arr.head(actual),
    Option.map(({ tokenType }) => tokenType.name),
  );

const stepsAfter: From<
  readonly Token[],
  From<readonly (readonly TokenKind[])[], readonly (readonly TokenKind[])[]>
> = (actual) => (paths) =>
  pipe(
    paths,
    Arr.filter((path) =>
      Option.exists(nameAhead(path), (name) => Option.contains(name)(nameOf(actual))),
    ),
    Arr.map(restOf),
  );

const stuckIn: From<readonly (readonly TokenKind[])[], From<readonly Token[], Stuck>> =
  (paths) => (actual) => {
    const steps = stepsAfter(actual)(paths);
    if (Arr.isReadonlyArrayEmpty(steps)) {
      return { actual, words: fixedWords(paths) };
    }
    const next = stuckIn(steps)(restOf(actual));
    if (Arr.isReadonlyArrayEmpty(next.words)) {
      return { actual, words: [] };
    }
    return next;
  };

const unexpected: From<Stuck, string> = ({ actual, words }) => {
  const found = pipe(
    Arr.head(actual),
    Option.map((token) => token.image),
    Option.filter(Str.isNonEmpty),
    Option.match({
      onNone: () => "Unexpected end of file.",
      onSome: (image) => `Unexpected \`${image}\`.`,
    }),
  );
  if (Arr.isReadonlyArrayEmpty(words)) {
    return found;
  }
  return `${found} Words here: ${Arr.join(words, ", ")}.`;
};

const inOrder: From<readonly string[], string> = (words) => {
  if (Arr.isReadonlyArrayEmpty(words)) {
    return "";
  }
  return ` Words before it, in this order: ${Arr.join(words, ", ")}.`;
};

/** @hime5 fumx.syntax-messages.syntax-messages-module */
export const SyntaxMessagesModule: Module<LangiumCoreServices, PartialLangiumCoreServices> = {
  parser: {
    ParserErrorMessageProvider: ({ Grammar }) => {
      const langium = new LangiumParserErrorMessageProvider();
      return {
        buildMismatchTokenMessage: (options): string => {
          const place = {
            rule: Str.replaceAll(RULE_SUFFIX, "")(options.ruleName),
            keyword: options.expected.name,
          };
          return `${langium.buildMismatchTokenMessage(options)}${inOrder(wordsBefore(Grammar)(place))}`;
        },
        buildNotAllInputParsedMessage: (options) => langium.buildNotAllInputParsedMessage(options),
        buildNoViableAltMessage: ({ actual, expectedPathsPerAlt }) =>
          unexpected(stuckIn(Arr.flatten(expectedPathsPerAlt))(actual)),
        buildEarlyExitMessage: ({ actual, expectedIterationPaths }) =>
          unexpected(stuckIn(expectedIterationPaths)(actual)),
      };
    },
    LexerErrorMessageProvider: () => {
      const langium = new DefaultLexerErrorMessageProvider();
      return {
        buildUnexpectedCharactersMessage: (fullText, startOffset, length) =>
          `Unexpected character \`${Str.slice(startOffset, startOffset + length)(fullText)}\`.`,
        buildUnableToPopLexerModeMessage: (token) =>
          langium.buildUnableToPopLexerModeMessage(token),
      };
    },
  },
};

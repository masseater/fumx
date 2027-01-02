import { Array as Arr, Option, Predicate, Schema, pipe } from "effect";
import { DocumentValidator } from "langium";
import type { LangiumDocument } from "langium";
import type { Diagnostic } from "vscode-languageserver";

import { issueIn } from "#/read-song/issue.ts";
import type { SourceIssue } from "#/read-song/issue.ts";
import type { From } from "#/read-song/problem.ts";

/** @hime5 fumx.collect-issues.error-severity */
const ERROR = 1;

const messageOf: From<Diagnostic["message"], string> = (message) => {
  if (Predicate.isString(message)) {
    return message;
  }
  return message.value;
};

/** @hime5 fumx.collect-issues.elsewhere */
const Elsewhere = Schema.Struct({
  elsewhere: Schema.Struct({
    path: Schema.String,
    line: Schema.Finite,
    column: Schema.Finite,
    start: Schema.Finite,
    end: Schema.Finite,
    message: Schema.String,
  }),
});

const elsewhereOf = Schema.decodeUnknownOption(Elsewhere);

const sameIssue = (one: SourceIssue, other: SourceIssue): boolean =>
  one.path === other.path && one.start === other.start && one.message === other.message;

const isParsingError = (diagnostic: Diagnostic): boolean =>
  Predicate.hasProperty(diagnostic.data, "code") &&
  diagnostic.data.code === DocumentValidator.ParsingError;

const sameSyntaxError = (one: Diagnostic, other: Diagnostic): boolean =>
  isParsingError(one) &&
  isParsingError(other) &&
  one.range.start.line === other.range.start.line &&
  one.range.start.character === other.range.start.character;

/** @hime5 fumx.collect-issues.found */
interface Found {
  readonly issue: SourceIssue;
  readonly relayed: boolean;
}

const issuesOf: From<LangiumDocument, readonly Found[]> = (document) =>
  pipe(
    document.diagnostics ?? [],
    Arr.filter((diagnostic) => diagnostic.severity === ERROR),
    Arr.dedupeWith(sameSyntaxError),
    Arr.map((diagnostic) =>
      Option.match(elsewhereOf(diagnostic.data), {
        onNone: () => ({
          issue: issueIn({
            document,
            range: diagnostic.range,
            message: messageOf(diagnostic.message),
          }),
          relayed: false,
        }),
        onSome: ({ elsewhere }) => ({ issue: elsewhere, relayed: true }),
      }),
    ),
  );

const withoutEchoes: From<readonly Found[], readonly SourceIssue[]> = (found) => {
  const broken = pipe(
    found,
    Arr.filter(({ relayed }) => !relayed),
    Arr.map(({ issue }) => issue.path),
  );
  return pipe(
    found,
    Arr.filter(({ issue, relayed }) => !relayed || !Arr.contains(broken, issue.path)),
    Arr.map(({ issue }) => issue),
    Arr.dedupeWith(sameIssue),
  );
};

export const issuesIn: From<readonly LangiumDocument[], readonly SourceIssue[]> = (documents) =>
  pipe(Arr.reverse(documents), Arr.flatMap(issuesOf), withoutEchoes);

import { Array as Arr, pipe } from "effect";
import { GrammarAST } from "langium";

import type { From } from "#/read-song/problem.ts";

/** @hime5 fumx.words.word */
const WORD = /^[a-z]/u;

type Element = Readonly<GrammarAST.AbstractElement>;

/** @hime5 fumx.words.place */
interface Place {
  readonly rule: string;
  readonly keyword: string;
}

export const wordsAmong: From<readonly string[], readonly string[]> = (names) =>
  pipe(
    names,
    Arr.filter((name) => WORD.test(name)),
  );

const definitionOf: From<GrammarAST.RuleCall, readonly Element[]> = ({ rule }) =>
  pipe(
    Arr.fromNullishOr(rule.ref),
    Arr.filter(GrammarAST.isParserRule),
    Arr.map(({ definition }) => definition),
  );

const leadingIn: From<Element, readonly Element[]> = (element) => {
  if (GrammarAST.isAssignment(element)) {
    return [element.terminal];
  }
  if (GrammarAST.isAlternatives(element)) {
    return element.elements;
  }
  if (GrammarAST.isGroup(element)) {
    return Arr.fromOption(Arr.head(element.elements));
  }
  if (GrammarAST.isRuleCall(element)) {
    return definitionOf(element);
  }
  return [];
};

const wordsStarting: From<Element, readonly string[]> = (element) => {
  if (GrammarAST.isKeyword(element)) {
    return wordsAmong([element.value]);
  }
  return pipe(
    leadingIn(element),
    Arr.flatMap((leading) => wordsStarting(leading)),
  );
};

const definitionsIn: From<GrammarAST.Grammar, From<string, readonly Element[]>> =
  ({ rules }) =>
  (name) =>
    pipe(
      rules,
      Arr.filter(GrammarAST.isParserRule),
      Arr.filter((rule) => rule.name === name),
      Arr.map(({ definition }) => definition),
    );

export const wordsOfRule: From<GrammarAST.Grammar, From<string, readonly string[]>> =
  (grammar) => (name) =>
    pipe(definitionsIn(grammar)(name), Arr.flatMap(wordsStarting));

const isKeywordOf: From<string, From<Element, boolean>> = (value) => (element) =>
  GrammarAST.isKeyword(element) && element.value === value;

const isOptional: From<Element, boolean> = ({ cardinality }) => cardinality === "?";

const skippedBefore: From<string, From<readonly Element[], readonly string[]>> =
  (keyword) => (elements) => {
    const [before, found] = pipe(
      elements,
      Arr.span((element) => !isKeywordOf(keyword)(element)),
    );
    if (Arr.isReadonlyArrayEmpty(found)) {
      return [];
    }
    return pipe(
      Arr.reverse(before),
      Arr.takeWhile(isOptional),
      Arr.reverse,
      Arr.flatMap(wordsStarting),
    );
  };

export const wordsBefore: From<GrammarAST.Grammar, From<Place, readonly string[]>> =
  (grammar) =>
  ({ rule, keyword }) =>
    pipe(
      definitionsIn(grammar)(rule),
      Arr.filter(GrammarAST.isGroup),
      Arr.flatMap(({ elements }) => skippedBefore(keyword)(elements)),
    );

import { Array as Arr, Option, Predicate, String as Str, pipe } from "effect";
import {
  AstUtils,
  DefaultScopeComputation,
  DefaultScopeProvider,
  MultiMap,
  StreamScope,
  UriUtils,
} from "langium";
import type {
  AstNode,
  AstNodeDescription,
  LangiumCoreServices,
  LangiumDocument,
  LocalSymbols,
  Scope,
  ScopeComputation,
  ScopeProvider,
  URI,
} from "langium";

import { nodesIn } from "#/read-song/nodes.ts";
import type { From } from "#/read-song/problem.ts";
import { isEach, isFor, isIf, isImport, isImportedSymbol, isSong } from "#generated/langium/ast.ts";
import type { Exportable, Import, Song } from "#generated/langium/ast.ts";

export const importedUriOf: From<Import, URI> = (node) =>
  UriUtils.resolvePath(
    UriUtils.dirname(AstUtils.getDocument(node).uri),
    pipe(
      Option.fromNullishOr(node.path),
      Option.getOrElse(() => ""),
    ),
  );

export const importedTargetsOf: From<Pick<Song, "imports">, readonly Exportable[]> = ({
  imports,
}) =>
  pipe(
    imports,
    Arr.flatMap((node) => node.symbols),
    Arr.flatMap((symbol) => Option.toArray(Option.fromNullishOr(symbol.target.ref))),
  );

const keyOf: From<URI, From<string, string>> = (uri) => (name) => `${uri.toString()}#${name}`;

const keysOf: From<Import, readonly string[]> = (node) =>
  pipe(
    node.symbols,
    Arr.map((symbol) => keyOf(importedUriOf(node))(symbol.target.$refText)),
  );

const visibleOf: From<LangiumDocument, ReadonlySet<string>> = (document) => {
  const root = document.parseResult.value;
  if (!isSong(root)) {
    return new Set();
  }
  return new Set(
    pipe(
      root.imports,
      Arr.flatMap((node) => keysOf(node)),
    ),
  );
};

const passageOf: From<readonly [AstNode, AstNode], Option.Option<string>> = ([from, holder]) =>
  pipe(
    Option.fromNullishOr(
      AstUtils.getContainerOfType(from, (node): node is AstNode => node.$container === holder),
    ),
    Option.flatMap((node) => Option.fromNullishOr(node.$containerProperty)),
  );

const reaches: From<AstNode, From<AstNodeDescription, boolean>> = (from) => (description) =>
  Option.match(Option.fromNullishOr(description.node), {
    onNone: () => true,
    onSome: (declared) => {
      if (isFor(declared) || isEach(declared)) {
        return Option.exists(passageOf([from, declared]), (property) => property !== "items");
      }
      const { $container: holder, $containerProperty: branch } = declared;
      if (isIf(holder)) {
        return Option.exists(passageOf([from, holder]), (property) => property === branch);
      }
      return true;
    },
  });

const narrowed: From<From<AstNodeDescription, boolean>, From<Scope, Scope>> =
  (keep) => (scope) => ({
    getElement: (name) =>
      scope
        .getElements(name)
        .filter((description) => keep(description))
        .head(),
    getElements: (name) => scope.getElements(name).filter((description) => keep(description)),
    getAllElements: () => scope.getAllElements().filter((description) => keep(description)),
  });

export const scopeProviderOf: From<LangiumCoreServices, ScopeProvider> = (services) => {
  const base = new DefaultScopeProvider(services);
  const { IndexManager } = services.shared.workspace;
  const { AstReflection } = services.shared;
  return {
    getScope: (context): Scope => {
      const { container } = context;
      if (isImportedSymbol(container) && isImport(container.$container)) {
        const source = importedUriOf(container.$container).toString();
        return new StreamScope(
          IndexManager.allElements(AstReflection.getReferenceType(context), new Set([source])),
        );
      }
      const document = AstUtils.getDocument(container);
      const visible = visibleOf(document);
      const own = document.uri.toString();
      return narrowed(
        (description) =>
          (description.documentUri.toString() === own && reaches(container)(description)) ||
          visible.has(keyOf(description.documentUri)(description.name)),
      )(base.getScope(context));
    },
  };
};

const localSymbolsWith: From<LangiumCoreServices, From<LangiumDocument, LocalSymbols>> =
  ({ references, workspace }) =>
  (document) => {
    const symbols = new MultiMap<AstNode, AstNodeDescription>();
    for (const node of nodesIn(document.parseResult.value)) {
      const { $container: holder } = node;
      const name = references.NameProvider.getName(node);
      if (Predicate.isNotUndefined(holder) && Predicate.isString(name) && Str.isNonEmpty(name)) {
        const { AstNodeDescriptionProvider } = workspace;
        symbols.add(holder, AstNodeDescriptionProvider.createDescription(node, name, document));
      }
    }
    return symbols;
  };

export const scopeComputationOf: From<LangiumCoreServices, ScopeComputation> = (services) => {
  const base = new DefaultScopeComputation(services);
  const localSymbolsOf = localSymbolsWith(services);
  return {
    collectExportedSymbols: (document, token) => base.collectExportedSymbols(document, token),
    collectLocalSymbols: (document) => Promise.resolve(localSymbolsOf(document)),
  };
};

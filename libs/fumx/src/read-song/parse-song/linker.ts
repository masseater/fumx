import { Array as Arr, String as Str, pipe } from "effect";
import { AstUtils, DefaultLinker, DocumentState } from "langium";
import type {
  AstNodeDescription,
  LangiumCoreServices,
  LinkingError,
  Module,
  ReferenceInfo,
} from "langium";

import type { From } from "#/read-song/problem.ts";
import { scopeComputationOf, scopeProviderOf } from "#/read-song/resolve-names/index.ts";
import { isPluginEffect } from "#generated/langium/ast.ts";

import { wordsOfRule } from "./words.ts";

/** @hime5 fumx.linker.candidates */
interface Candidates {
  readonly title: string;
  readonly names: readonly string[];
}

const listed: From<Candidates, string> = ({ title, names }) => {
  if (Arr.isReadonlyArrayEmpty(names)) {
    return ` No ${title} here.`;
  }
  return ` ${title} here: ${Arr.join(names, ", ")}.`;
};

const pluralOf: From<string, string> = (type) => {
  if (Str.endsWith("s")(type)) {
    return `${type}es`;
  }
  return `${type}s`;
};

class SongLinker extends DefaultLinker {
  private readonly effects: readonly string[];

  public constructor(services: LangiumCoreServices) {
    super(services);
    this.effects = wordsOfRule(services.Grammar)("Effect");
  }

  protected override createLinkingError(
    refInfo: ReferenceInfo,
    target?: AstNodeDescription,
  ): LinkingError {
    const error = super.createLinkingError(refInfo, target);
    if (AstUtils.getDocument(refInfo.container).state < DocumentState.ComputedScopes) {
      return error;
    }
    return { ...error, message: `${error.message}${this.candidatesFor(refInfo)}` };
  }

  private candidatesFor(refInfo: ReferenceInfo): string {
    const names = pipe(
      this.scopeProvider.getScope(refInfo).getAllElements().toArray(),
      Arr.map(({ name }) => name),
      Arr.dedupe,
    );
    if (isPluginEffect(refInfo.container.$container)) {
      return listed({ title: "Effects", names: [...this.effects, ...names] });
    }
    return listed({ title: pluralOf(this.reflection.getReferenceType(refInfo)), names });
  }
}

/** @hime5 fumx.linker.song-references */
export const SongReferences: Module<
  LangiumCoreServices,
  Partial<LangiumCoreServices["references"]>
> = {
  Linker: (services) => new SongLinker(services),
  ScopeComputation: scopeComputationOf,
  ScopeProvider: scopeProviderOf,
};

import {
  createDefaultCoreModule,
  createDefaultSharedCoreModule,
  EmptyFileSystem,
  inject,
} from "langium";
import type {
  LangiumCoreServices,
  LangiumSharedCoreServices,
  Module,
  PartialLangiumCoreServices,
} from "langium";

import type { Song } from "#/song/index.ts";
import type { Song as SongNode } from "#generated/langium/ast.ts";
import { FumxGeneratedModule, FumxGeneratedSharedModule } from "#generated/langium/module.ts";

import { registerChecksWith } from "./checks.ts";
import type { Compile } from "./checks.ts";
import { compileSong } from "./compile.ts";
import type { Compiled } from "./problem.ts";
import { scopeComputationOf, scopeProviderOf } from "./scope.ts";
import { SyntaxMessagesModule } from "./syntax-messages.ts";
import { SongValidator } from "./validator.ts";

/** @hime5 fumx.fumx-module.fumx-services */
export interface FumxServices {
  readonly shared: LangiumSharedCoreServices;
  readonly fumx: LangiumCoreServices;
  readonly compile: Compile;
}

/** @hime5 fumx.fumx-module.language-module */
export const FumxModule: Module<LangiumCoreServices, PartialLangiumCoreServices> = {
  ...SyntaxMessagesModule,
  references: { ScopeComputation: scopeComputationOf, ScopeProvider: scopeProviderOf },
  validation: { DocumentValidator: (services) => new SongValidator(services) },
};

/** @hime5 fumx.fumx-module.one-reading-module */
const OneReadingModule: Module<LangiumCoreServices, PartialLangiumCoreServices> = {
  workspace: {
    ReferenceDescriptionProvider: () => ({ createDescriptions: () => Promise.resolve([]) }),
  },
};

export const createFumxServices = (): FumxServices => {
  const shared = inject(createDefaultSharedCoreModule(EmptyFileSystem), FumxGeneratedSharedModule);
  const fumx = inject(
    createDefaultCoreModule({ shared }),
    FumxGeneratedModule,
    FumxModule,
    OneReadingModule,
  );
  shared.ServiceRegistry.register(fumx);
  shared.ServiceRegistry.getServices = (): LangiumCoreServices => fumx;
  const compiled = new Map<SongNode, Compiled<Song>>();
  const compile: Compile = (song) => compiled.getOrInsertComputed(song, compileSong);
  registerChecksWith(compile)(fumx);
  return { shared, fumx, compile };
};

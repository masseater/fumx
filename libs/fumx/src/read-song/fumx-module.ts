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

import { FumxGeneratedModule, FumxGeneratedSharedModule } from "#generated/langium/module.ts";

import { registerChecks } from "./checks.ts";
import { scopeProviderOf } from "./scope.ts";
import { SyntaxMessagesModule } from "./syntax-messages.ts";

/** @hime5 fumx.fumx-module.fumx-services */
export interface FumxServices {
  readonly shared: LangiumSharedCoreServices;
  readonly fumx: LangiumCoreServices;
}

/** @hime5 fumx.fumx-module.language-module */
export const FumxModule: Module<LangiumCoreServices, PartialLangiumCoreServices> = {
  ...SyntaxMessagesModule,
  references: { ScopeProvider: scopeProviderOf },
};

export const createFumxServices = (): FumxServices => {
  const shared = inject(createDefaultSharedCoreModule(EmptyFileSystem), FumxGeneratedSharedModule);
  const fumx = inject(createDefaultCoreModule({ shared }), FumxGeneratedModule, FumxModule);
  shared.ServiceRegistry.register(fumx);
  shared.ServiceRegistry.getServices = (): LangiumCoreServices => fumx;
  registerChecks(fumx);
  return { shared, fumx };
};

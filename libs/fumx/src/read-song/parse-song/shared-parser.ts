import { MutableRef, Option, pipe } from "effect";
import {
  createDefaultCoreModule,
  createDefaultSharedCoreModule,
  EmptyFileSystem,
  inject,
} from "langium";
import type { LangiumParser, Linker, ParseResult } from "langium";

import type { From } from "#/read-song/problem.ts";
import type { Song as SongNode } from "#generated/langium/ast.ts";
import { FumxGeneratedModule, FumxGeneratedSharedModule } from "#generated/langium/module.ts";

import { SyntaxMessagesModule } from "./syntax-messages.ts";

/** @hime5 fumx.shared-parser.bench */
interface Bench {
  readonly parser: LangiumParser;
  readonly linker: MutableRef.MutableRef<Linker>;
}

/** @hime5 fumx.shared-parser.free-bench */
const FREE: MutableRef.MutableRef<Option.Option<Bench>> = MutableRef.make(Option.none());

const relayTo: From<Bench["linker"], Linker> = (linker) => ({
  link: (document, token) => linker.current.link(document, token),
  unlink: (document): void => {
    linker.current.unlink(document);
  },
  getCandidate: (info) => linker.current.getCandidate(info),
  getCandidates: (info) => linker.current.getCandidates(info),
  buildReference: (...given) => linker.current.buildReference(...given),
  buildMultiReference: (...given) => linker.current.buildMultiReference(...given),
});

const benchFor: From<Linker, Bench> = (first) => {
  const linker = MutableRef.make(first);
  const shared = inject(createDefaultSharedCoreModule(EmptyFileSystem), FumxGeneratedSharedModule);
  const { parser } = inject(
    createDefaultCoreModule({ shared }),
    FumxGeneratedModule,
    SyntaxMessagesModule,
    { references: { Linker: () => relayTo(linker) } },
  );
  return { parser: parser.LangiumParser, linker };
};

export const parsedWith: From<Linker, From<string, ParseResult<SongNode>>> = (linker) => (text) => {
  const bench = pipe(
    MutableRef.getAndSet(FREE, Option.none()),
    Option.getOrElse(() => benchFor(linker)),
  );
  MutableRef.set(bench.linker, linker);
  const parsed = bench.parser.parse<SongNode>(text);
  MutableRef.set(FREE, Option.some(bench));
  return parsed;
};

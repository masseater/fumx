import { Array as Arr, Option, Record as Rec, pipe } from "effect";
import type { Predicate } from "effect";
import { AstUtils, isReference } from "langium";
import type { AstNode, URI } from "langium";

import type { Effect } from "#/song/index.ts";
import { isDeclaration, isExportable, isFn, isLet, isSong } from "#generated/langium/ast.ts";
import type { Declaration, Exportable, Fn, Let, Song as SongNode } from "#generated/langium/ast.ts";

import { declarationsOf, isNamed, namespaceOf } from "./declarations.ts";
import type { Declarations, Named } from "./declarations.ts";
import { pathFrom } from "./plugins.ts";
import { problemAt } from "./problem.ts";
import type { From, Problem } from "./problem.ts";
import { importedTargetsOf, importedUriOf } from "./scope.ts";

export type Shared = Pick<
  Declarations,
  "samples" | "kits" | "instruments" | "buses" | "tracks" | "plugins"
>;

const uriOf: From<AstNode, URI> = (node) => AstUtils.getDocument(node).uri;

const referencedOf: From<Exportable, readonly Exportable[]> = (exported) =>
  AstUtils.streamAst(exported)
    .flatMap((node) => AstUtils.streamReferences(node))
    .map((info) => info.reference)
    .filter((reference) => isReference(reference))
    .map((reference) => reference.ref)
    .filter((target) => isExportable(target))
    .toArray();

const closureOf =
  (home: string): From<readonly Exportable[], readonly Exportable[]> =>
  (found) => {
    const referenced = pipe(
      found,
      Arr.flatMap((target) => referencedOf(target)),
      Arr.filter((target) => uriOf(target).toString() !== home),
    );
    const grown = Arr.fromIterable(new Set(Arr.appendAll(found, referenced)));
    if (grown.length === found.length) {
      return found;
    }
    return closureOf(home)(grown);
  };

const namesakesOf: From<Exportable, readonly Exportable[]> = (target) => {
  const root = AstUtils.getDocument(target).parseResult.value;
  if (!isSong(root) || !isDeclaration(target) || !isNamed(target)) {
    return [target];
  }
  return pipe(
    root.declarations,
    Arr.filter((declaration) => isExportable(declaration)),
    Arr.filter((declaration) => declaration.name === target.name),
  );
};

const importedDeclarationsOf: From<SongNode, readonly Declaration[]> = (song) =>
  pipe(
    importedTargetsOf(song),
    Arr.flatMap((target) => namesakesOf(target)),
    closureOf(uriOf(song).toString()),
    Arr.filter((target) => isDeclaration(target)),
  );

const effectWith: From<From<string, string>, From<Effect, Effect>> = (fix) => (effect) => {
  if (effect.kind === "plugin") {
    return { ...effect, module: fix(effect.module) };
  }
  if (effect.kind === "reverb") {
    return {
      ...effect,
      left: fix(effect.left),
      right: pipe(
        effect.right,
        Option.map((path) => fix(path)),
      ),
    };
  }
  return effect;
};

const effectsWith: From<From<string, string>, From<readonly Effect[], readonly Effect[]>> =
  (fix) => (fx) =>
    pipe(
      fx,
      Arr.map((effect) => effectWith(fix)(effect)),
    );

type Source = Shared["instruments"][number]["source"];

const sourceWith: From<From<string, string>, From<Source, Source>> = (fix) => (source) => {
  if (source.kind === "plugin") {
    return { ...source, module: fix(source.module) };
  }
  return {
    ...source,
    zones: pipe(
      source.zones,
      Arr.map((zone) => ({ ...zone, path: fix(zone.path) })),
    ),
  };
};

const rebased: From<From<string, string>, From<Shared, Shared>> = (fix) => (shared) => {
  const effects = effectsWith(fix);
  return {
    samples: pipe(
      shared.samples,
      Arr.map((sample) => ({ ...sample, path: fix(sample.path) })),
    ),
    kits: pipe(
      shared.kits,
      Arr.map((kit) => ({
        ...kit,
        voices: pipe(
          kit.voices,
          Arr.map((voice) =>
            Option.match(voice.plugin, {
              onNone: () => ({ ...voice, path: fix(voice.path) }),
              onSome: (use) => ({
                ...voice,
                plugin: Option.some({ ...use, module: fix(use.module) }),
              }),
            }),
          ),
        ),
      })),
    ),
    instruments: pipe(
      shared.instruments,
      Arr.map((instrument) => ({ ...instrument, source: sourceWith(fix)(instrument.source) })),
    ),
    buses: pipe(
      shared.buses,
      Arr.map((bus) => ({ ...bus, fx: effects(bus.fx) })),
    ),
    tracks: pipe(
      shared.tracks,
      Arr.map((track) => ({ ...track, fx: effects(track.fx) })),
    ),
    plugins: pipe(
      shared.plugins,
      Arr.map((plugin) => ({ ...plugin, module: fix(plugin.module) })),
    ),
  };
};

const joined: From<readonly Shared[], Shared> = (parts) => ({
  samples: pipe(
    parts,
    Arr.flatMap((part) => part.samples),
  ),
  kits: pipe(
    parts,
    Arr.flatMap((part) => part.kits),
  ),
  instruments: pipe(
    parts,
    Arr.flatMap((part) => part.instruments),
  ),
  buses: pipe(
    parts,
    Arr.flatMap((part) => part.buses),
  ),
  tracks: pipe(
    parts,
    Arr.flatMap((part) => part.tracks),
  ),
  plugins: pipe(
    parts,
    Arr.flatMap((part) => part.plugins),
  ),
});

export const importedOf: From<SongNode, Shared> = (song) => {
  const home = uriOf(song);
  const byModule = Arr.groupBy(importedDeclarationsOf(song), (node) => uriOf(node).toString());
  const moduleOf: From<Arr.NonEmptyReadonlyArray<Declaration>, Shared> = (nodes) => {
    const fix = pathFrom(home)(uriOf(Arr.headNonEmpty(nodes)));
    return rebased(fix)(declarationsOf(nodes).value);
  };
  return joined(
    pipe(
      Rec.values(byModule),
      Arr.map((nodes) => moduleOf(nodes)),
    ),
  );
};

export const withImported: From<Shared, From<Declarations, Declarations>> =
  (imported) => (local) => ({
    ...local,
    ...joined([imported, local]),
  });

/** @hime5 fumx.imports.titled */
type Titled = Named | Fn | Let;

const isTitled: Predicate.Refinement<AstNode, Titled> = (node): node is Titled =>
  isFn(node) || isLet(node) || (isDeclaration(node) && isNamed(node));

const nameKeyOf: From<Titled, string> = (node) => {
  if (isFn(node) || isLet(node)) {
    return `${node.$type}:${node.name}`;
  }
  return `${namespaceOf(node)}:${node.name}`;
};

const importedNamesOf: From<SongNode, readonly Titled[]> = (song) =>
  pipe(
    importedTargetsOf(song),
    Arr.appendAll(importedDeclarationsOf(song)),
    (nodes) => Arr.fromIterable(new Set(nodes)),
    Arr.filter((node) => isTitled(node)),
  );

const localClashesOf: From<SongNode, readonly Problem[]> = (song) => {
  const imported = new Set(
    pipe(
      importedNamesOf(song),
      Arr.map((node) => nameKeyOf(node)),
    ),
  );
  return pipe(
    [...song.declarations, ...song.body],
    Arr.filter((node) => isTitled(node)),
    Arr.filter((node) => imported.has(nameKeyOf(node))),
    Arr.map((node) => problemAt(node)("name")(`${node.name} は import した名前と重なっています`)),
  );
};

const importedClashesOf: From<SongNode, readonly Problem[]> = (song) => {
  const names = importedNamesOf(song);
  return pipe(
    names,
    Arr.filter((node, index) =>
      pipe(
        Arr.take(names, index),
        Arr.some((other) => nameKeyOf(other) === nameKeyOf(node)),
      ),
    ),
    Arr.flatMap((node) =>
      pipe(
        song.imports,
        Arr.findFirst((source) => importedUriOf(source).toString() === uriOf(node).toString()),
        Option.map((source) =>
          problemAt(source)("path")(`${node.name} は別の import の名前と重なっています`),
        ),
        Option.toArray,
      ),
    ),
  );
};

export const clashProblemsOf: From<SongNode, readonly Problem[]> = (song) => [
  ...localClashesOf(song),
  ...importedClashesOf(song),
];

export const missingProblemsOf =
  (exists: From<URI, boolean>): From<SongNode, readonly Problem[]> =>
  (song) =>
    pipe(
      song.imports,
      Arr.filter((node) => !exists(importedUriOf(node))),
      Arr.map((node) => problemAt(node)("path")(`${node.path} というファイルがありません`)),
    );

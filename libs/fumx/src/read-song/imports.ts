import { Array as Arr, Option, Record as Rec, pipe } from "effect";
import type { Predicate } from "effect";
import { AstUtils, UriUtils, isReference } from "langium";
import type { AstNode, URI } from "langium";

import type { Effect } from "#/song/index.ts";
import { isDeclaration, isExportable, isFn, isLet, isSong } from "#generated/langium/ast.ts";
import type {
  Declaration,
  Exportable,
  Fn,
  Import,
  Let,
  Song as SongNode,
} from "#generated/langium/ast.ts";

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

const neededBy =
  (home: string): From<readonly Exportable[], readonly Declaration[]> =>
  (targets) =>
    pipe(
      targets,
      Arr.flatMap((target) => namesakesOf(target)),
      closureOf(home),
      Arr.filter((target) => isDeclaration(target)),
    );

const importedDeclarationsOf: From<SongNode, readonly Declaration[]> = (song) =>
  neededBy(uriOf(song).toString())(importedTargetsOf(song));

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

/** @hime5 fumx.imports.route */
interface Route {
  readonly source: Import;
  readonly names: readonly Titled[];
}

const routesOf: From<SongNode, readonly Route[]> = (song) => {
  const neededOf = neededBy(uriOf(song).toString());
  return pipe(
    Arr.groupBy(song.imports, (source) => importedUriOf(source).toString()),
    Rec.values,
    Arr.map((imports) => {
      const targets = importedTargetsOf({ imports });
      const needed = neededOf(targets);
      return {
        source: Arr.headNonEmpty(imports),
        names: pipe(
          Arr.fromIterable(new Set([...targets, ...needed])),
          Arr.filter((node) => isTitled(node)),
        ),
      };
    }),
  );
};

const localClashesOf: From<SongNode, From<readonly Route[], readonly Problem[]>> =
  (song) => (routes) => {
    const imported = new Set(
      pipe(
        routes,
        Arr.flatMap((route) => route.names),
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

const fileFrom: From<URI, From<Titled, string>> = (home) => (node) =>
  UriUtils.relative(UriUtils.dirname(home), uriOf(node));

const clashesWith: From<
  From<Titled, string>,
  From<readonly Titled[], From<Route, readonly Problem[]>>
> =
  (fileOf) =>
  (earlier) =>
  ({ source, names }) => {
    const others = pipe(
      earlier,
      Arr.filter((node) => !names.includes(node)),
    );
    return pipe(
      names,
      Arr.filter((node) => !earlier.includes(node)),
      Arr.flatMap((node) =>
        pipe(
          others,
          Arr.findFirst((other) => nameKeyOf(other) === nameKeyOf(node)),
          Option.map((other) => {
            const { name } = node;
            const said = `${fileOf(node)} の ${name} は ${fileOf(other)} の ${name} と重なっています`;
            return problemAt(source)("path")(said);
          }),
          Option.toArray,
        ),
      ),
    );
  };

const importedClashesOf: From<SongNode, From<readonly Route[], readonly Problem[]>> =
  (song) => (routes) => {
    const between = clashesWith(fileFrom(uriOf(song)));
    return pipe(
      routes,
      Arr.flatMap((route, index) => {
        const earlier = pipe(
          Arr.take(routes, index),
          Arr.flatMap((before) => before.names),
        );
        return between(earlier)(route);
      }),
    );
  };

export const clashProblemsOf: From<SongNode, readonly Problem[]> = (song) => {
  const routes = routesOf(song);
  return [...localClashesOf(song)(routes), ...importedClashesOf(song)(routes)];
};

export const missingProblemsOf =
  (exists: From<URI, boolean>): From<SongNode, readonly Problem[]> =>
  (song) =>
    pipe(
      song.imports,
      Arr.filter((node) => !exists(importedUriOf(node))),
      Arr.map((node) => problemAt(node)("path")(`${node.path} というファイルがありません`)),
    );

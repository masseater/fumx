import type { defineFormat } from "@r_masseater/lumbrixa";
import { toJson } from "@r_masseater/quinvaro";
import { Array as Arr, Effect, Option, Record as Rec, Schema, pipe } from "effect";

import { readSong } from "#/read-song/index.ts";
import type { Named, Outline, SongSource, SourceIssue } from "#/read-song/index.ts";
import { SongSchema } from "#/song/index.ts";
import type { Song } from "#/song/index.ts";

export interface SongModuleSource<Failure> {
  readonly path: string;
  readonly content: string;
  readonly read: (path: string) => Effect.Effect<string, Failure>;
}

type Reading = Effect.Success<ReturnType<Parameters<typeof defineFormat>[0]["read"]>>;

type Part = Extract<Reading, { code: string }>["declaration"][number];

type Issue = NonNullable<Reading["issues"]>[number];

/** @hime5 fumx.song-module.named-field */
type NamedField = {
  readonly [Field in keyof Song]: Song[Field] extends readonly { readonly name: string }[]
    ? Field
    : never;
}[keyof Song];

/** @hime5 fumx.song-module.named-fields */
const NAMED_FIELDS = {
  samples: "Sample",
  kits: "Kit",
  instruments: "Instrument",
  buses: "Bus",
  tracks: "Track",
  plugins: "Plugin",
} as const satisfies Readonly<Record<NamedField, Named["$type"]>>;

/** @hime5 fumx.song-module.package-specifier */
const SONG_MODULE = "@r_masseater/fumx/song";

const encodeSong = Schema.encodeEffect(Schema.fromJsonString(SongSchema));

const codeOf = (json: string): string =>
  `import { Schema } from "effect";\nimport { songSchema } from "${SONG_MODULE}";\nexport const song = Schema.decodeSync(Schema.fromJsonString(songSchema()))(${toJson(json)});\n`;

const titlePart = ({ title }: Song, outline: Outline): Part =>
  Option.match(outline.title, {
    onNone: () => toJson(title),
    onSome: ({ start, end }) => ({ name: title, start, end }),
  });

const namePart = (outline: Outline, type: Named["$type"], name: string): Part =>
  pipe(
    outline.names,
    Arr.findFirst((found) => found.type === type && found.name === name),
    Option.match({
      onNone: (): Part => toJson(name),
      onSome: ({ span: { start, end } }): Part => ({ name, start, end }),
    }),
  );

const fieldParts =
  (song: Song, outline: Outline) =>
  ([field, type]: readonly [NamedField, Named["$type"]]): readonly Part[] => [
    `  readonly ${field}: readonly [\n`,
    ...pipe(
      song[field],
      Arr.flatMap(({ name }) => [
        `    Song["${field}"][number] & { readonly name: `,
        namePart(outline, type, name),
        " },\n",
      ]),
    ),
    "  ];\n",
  ];

const declarationOf = (song: Song, outline: Outline): readonly Part[] => [
  `import type { songSchema } from "${SONG_MODULE}";\ntype Song = ReturnType<typeof songSchema>["Type"];\nexport declare const song: Song & {\n  readonly title: `,
  titlePart(song, outline),
  ";\n",
  ...pipe(Rec.toEntries(NAMED_FIELDS), Arr.flatMap(fieldParts(song, outline))),
  "};\n",
];

const issueOf =
  ({ path, outline }: Readonly<{ path: string; outline: Outline }>) =>
  (issue: SourceIssue): Issue => {
    if (issue.path === path) {
      return { message: issue.message, start: issue.start, end: issue.end };
    }
    const at = pipe(
      outline.imports,
      Arr.findFirst((found) => found.path === issue.path),
      Option.map((found) => found.span),
      Option.getOrElse(() => ({ start: 0, end: 0 })),
    );
    return {
      message: `${issue.path}:${String(issue.line)}:${String(issue.column)} ${issue.message}`,
      ...at,
    };
  };

const readingOf = (path: string, source: SongSource): Effect.Effect<Reading> => {
  if (source.status === "invalid") {
    const issues = pipe(source.issues, Arr.map(issueOf({ path, outline: source.outline })));
    return Effect.succeed({ issues });
  }
  const declaration = declarationOf(source.song, source.outline);
  return encodeSong(source.song).pipe(
    Effect.orDie,
    Effect.map((json) => codeOf(json)),
    Effect.map((code) => ({ code, declaration })),
  );
};

/** @internal */
export const readSongModule = <Failure>({
  path,
  content,
  read,
}: SongModuleSource<Failure>): Effect.Effect<Reading> =>
  readSong({
    path,
    read: (target) => {
      if (target === path) {
        return Effect.succeed(content);
      }
      return read(target);
    },
  }).pipe(Effect.flatMap((source) => readingOf(path, source)));

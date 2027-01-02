import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Effect, Option, Order, Record as Rec, String as Str, pipe } from "effect";
import { constantFrom, record, subarray } from "fast-check";

import type { Effect as Fx, PluginUse, Song } from "#/song/index.ts";

import { readSong } from "./read-song.ts";

/** @hime5 fumx.read-song.imports-test.runs */
const RUNS = 100;

/** @hime5 fumx.read-song.imports-test.no-names */
const NO_NAMES = 0;

/** @hime5 fumx.read-song.imports-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx.read-song.imports-test.semitone */
const SEMITONE = 1;

/** @hime5 fumx.read-song.imports-test.own-folder */
const OWN_FOLDER = 1;

/** @hime5 fumx.read-song.imports-test.lone-folder */
const LONE_FOLDER = 1;

/** @hime5 fumx.read-song.imports-test.first-bar */
const FIRST_BAR = 1;

/** @hime5 fumx.read-song.imports-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx.read-song.imports-test.middle */
const MIDDLE = 60;

/** @hime5 fumx.read-song.imports-test.low */
const LOW = 36;

/** @hime5 fumx.read-song.imports-test.octave */
const OCTAVE = 12;

/** @hime5 fumx.read-song.imports-test.folders */
const FOLDERS = ["/", "/songs/", "/songs/parts/", "/lib/"] as const;

/** @hime5 fumx.read-song.imports-test.sounds */
const SOUNDS = `plugin ott from "./ott.ts" { depth: percent = 50% }
plugin surge from "surge.ts" {}
sample break "break.flac" slices 16
kit studio {
  kick "kick.flac"
  sung plugin surge
}
instrument piano sample "sound/piano.flac" root C4
instrument pad plugin surge
bus hall fx [reverb ir "hall.flac"]
bus room fx [ott] send hall 10%
let low = C2
let lowest = low - 12st
fn octave(note: pitch): pitch { return note + 12st }
`;

/** @hime5 fumx.read-song.imports-test.parts */
const PARTS = `track keys instrument piano fx [ott] send room 20%
track drums kit studio
track strings instrument pad into keys
fn chord(note: pitch): [pitch] { return [note, octave(note)] }
fn verse(note: pitch) {
  bar meter 4/4 tempo 120bpm { keys: (chord(note)) 1/1 }
}
fn chorus(note: pitch) {
  verse(octave(note))
}
`;

/** @hime5 fumx.read-song.imports-test.needs */
const NEEDS: Readonly<Record<string, readonly string[]>> = {
  studio: ["surge"],
  pad: ["surge"],
  room: ["ott", "hall"],
  keys: ["piano", "ott", "room"],
  drums: ["studio"],
  strings: ["pad", "keys"],
  verse: ["keys"],
  chorus: ["verse"],
};

/** @hime5 fumx.read-song.imports-test.files */
const FILES: Readonly<Record<string, readonly string[]>> = {
  ott: ["ott.ts"],
  surge: ["surge.ts"],
  break: ["break.flac"],
  studio: ["kick.flac"],
  piano: ["sound/piano.flac"],
  hall: ["hall.flac"],
};

/** @hime5 fumx.read-song.imports-test.kinds */
const KINDS: Readonly<Record<string, readonly string[]>> = {
  plugins: ["ott", "surge"],
  samples: ["break"],
  kits: ["studio"],
  instruments: ["piano", "pad"],
  buses: ["hall", "room"],
  tracks: ["keys", "drums", "strings"],
};

/** @hime5 fumx.read-song.imports-test.from-sounds */
const FROM_SOUNDS = [
  "ott",
  "surge",
  "break",
  "studio",
  "piano",
  "pad",
  "hall",
  "room",
  "low",
  "lowest",
  "octave",
] as const;

/** @hime5 fumx.read-song.imports-test.from-parts */
const FROM_PARTS = ["keys", "drums", "strings", "verse", "chorus"] as const;

/** @hime5 fumx.read-song.imports-test.history */
interface History {
  readonly home: string;
  readonly parts: string;
  readonly sounds: string;
  readonly fromSounds: readonly string[];
  readonly fromParts: readonly string[];
}

const segmentsOf = (path: string): readonly string[] =>
  pipe(Str.split(path, "/"), Arr.filter(Str.isNonEmpty));

const pathBetween = (from: string, to: string): string => {
  const [start, end] = [segmentsOf(from), segmentsOf(to)];
  const shared = pipe(
    Arr.zip(start, end),
    Arr.takeWhile(([left, right]) => left === right),
  );
  const up = pipe(
    Arr.drop(start, shared.length),
    Arr.map(() => ".."),
  );
  return Arr.join([".", ...up, ...Arr.drop(end, shared.length)], "/");
};

const climbed = (segments: readonly string[]): readonly string[] => {
  const at = pipe(
    segments,
    Arr.findFirstIndex((segment) => segment === ".."),
  );
  if (Option.isNone(at)) {
    return segments;
  }
  const before = pipe(segments, Arr.take(at.value), Arr.dropRight(OWN_FOLDER));
  return climbed([...before, ...Arr.drop(segments, at.value + OWN_FOLDER)]);
};

const resolved = (folder: string, path: string): string => {
  const segments = pipe(
    segmentsOf(`${folder}/${path}`),
    Arr.filter((segment) => segment !== "."),
  );
  return `/${Arr.join(climbed(segments), "/")}`;
};

const importLine = (names: readonly string[], path: string): readonly string[] =>
  pipe(
    [`import { ${Arr.join(names, ", ")} } from "${path}"`],
    Arr.filter(() => names.length > NO_NAMES),
  );

const wordIn = (names: readonly string[], word: string, line: string): readonly string[] =>
  pipe(
    [line],
    Arr.filter(() => Arr.contains(names, word)),
  );

const playedPitch = (names: readonly string[]): readonly [string, number] => {
  const lows = { low: LOW, lowest: LOW - OCTAVE };
  const [name, midi] = pipe(
    Rec.toEntries(lows),
    Arr.findFirst(([word]) => Arr.contains(names, word)),
    Option.getOrElse(() => ["C4", MIDDLE] as const),
  );
  if (Arr.contains(names, "octave")) {
    return [`octave(${name})`, midi + OCTAVE];
  }
  return [name, midi];
};

const linesOf = ({ home, parts, sounds, fromSounds, fromParts }: History): readonly string[] => {
  const [pitch] = playedPitch(fromSounds);
  return [
    ...importLine(fromSounds, pathBetween(home, `${sounds}sounds.fumx`)),
    ...importLine(fromParts, pathBetween(home, `${parts}parts.fumx`)),
    'song "test"',
    'instrument organ sample "organ.flac" root C4',
    "track lead instrument organ",
    `bar meter 4/4 tempo 120bpm { lead: (${pitch}) 1/1 }`,
    ...wordIn(fromParts, "verse", "verse(C4)"),
    ...wordIn(fromParts, "chorus", "chorus(C4)"),
    ...wordIn(fromParts, "keys", "bar { keys: E4 1/1 }"),
    "",
  ];
};

const filesOf = (history: History): Readonly<Record<string, string>> => {
  const { home, parts, sounds } = history;
  const needed = ["piano", "studio", "pad", "room", "ott", "octave"];
  return {
    [`${home}main.fumx`]: Arr.join(linesOf(history), "\n"),
    [`${sounds}sounds.fumx`]: SOUNDS,
    [`${parts}parts.fumx`]: Arr.join(
      [...importLine(needed, pathBetween(parts, `${sounds}sounds.fumx`)), PARTS],
      "\n",
    ),
  };
};

const withNeeds = (names: readonly string[]): readonly string[] => {
  const needed = pipe(
    names,
    Arr.flatMap((name) => Option.getOrElse(Rec.get(NEEDS, name), () => [])),
  );
  const all = Arr.dedupe([...names, ...needed]);
  if (all.length === names.length) {
    return names;
  }
  return withNeeds(all);
};

/** @hime5 fumx.read-song.imports-test.facts */
interface Facts {
  readonly names: Readonly<Record<string, readonly string[]>>;
  readonly files: readonly string[];
  readonly notes: readonly string[];
}

const sorted = (words: readonly string[]): readonly string[] =>
  Arr.dedupe(Arr.sort(words, Order.String));

const noteText = (track: string, line: number, midi: number): string =>
  `${track} ${String(line)} ${String(midi)}`;

const expectedOf = (history: History): Facts => {
  const { home, sounds, fromSounds, fromParts } = history;
  const all = withNeeds([...fromSounds, ...fromParts]);
  const lines = linesOf(history);
  const [, midi] = playedPitch(fromSounds);
  const notesAt = (word: string, track: string, pitches: readonly number[]): readonly string[] =>
    pipe(
      lines,
      Arr.flatMap((line, index) =>
        pipe(
          pitches,
          Arr.filter(() => Str.startsWith(word)(line)),
          Arr.map((pitch) => noteText(track, index + FIRST_BAR, pitch)),
        ),
      ),
    );
  const names = pipe(
    KINDS,
    Rec.map((kind) =>
      sorted(
        pipe(
          kind,
          Arr.filter((name) => Arr.contains(all, name)),
        ),
      ),
    ),
  );
  const files = pipe(
    all,
    Arr.flatMap((name) => Option.getOrElse(Rec.get(FILES, name), () => [])),
    Arr.map((file) => resolved(sounds, file)),
  );
  return {
    names: {
      ...names,
      instruments: sorted([...(names["instruments"] ?? []), "organ"]),
      tracks: sorted([...(names["tracks"] ?? []), "lead"]),
    },
    files: sorted([...files, resolved(home, "organ.flac")]),
    notes: [
      ...notesAt("bar meter", "lead", [midi]),
      ...notesAt("verse", "keys", [MIDDLE, MIDDLE + OCTAVE]),
      ...notesAt("chorus", "keys", [MIDDLE + OCTAVE, MIDDLE + OCTAVE + OCTAVE]),
      ...notesAt("bar { keys", "keys", [MIDDLE + SEMITONE + SEMITONE + SEMITONE + SEMITONE]),
    ],
  };
};

const moduleOf = ({ module }: PluginUse): readonly string[] => [module];

const fxPaths = (fx: Fx): readonly string[] => {
  if (fx.kind === "plugin") {
    return moduleOf(fx);
  }
  if (fx.kind === "reverb") {
    return [fx.left, ...Option.toArray(fx.right)];
  }
  return [];
};

const sourcePaths = (source: Song["instruments"][number]["source"]): readonly string[] => {
  if (source.kind === "plugin") {
    return moduleOf(source);
  }
  return pipe(
    source.zones,
    Arr.map(({ path }) => path),
  );
};

const voicePaths = ({ path, plugin }: Song["kits"][number]["voices"][number]): readonly string[] =>
  Option.match(plugin, { onNone: () => [path], onSome: moduleOf });

const pathsIn = ({ samples, plugins, kits, instruments, buses, tracks }: Song): readonly string[] =>
  Arr.flatten([
    pipe(
      samples,
      Arr.map(({ path }) => path),
    ),
    pipe(
      plugins,
      Arr.map(({ module }) => module),
    ),
    pipe(
      kits,
      Arr.flatMap(({ voices }) => voices),
      Arr.flatMap(voicePaths),
    ),
    pipe(
      instruments,
      Arr.flatMap(({ source }) => sourcePaths(source)),
    ),
    pipe(
      [...buses, ...tracks],
      Arr.flatMap(({ fx }) => fx),
      Arr.flatMap(fxPaths),
    ),
  ]);

const namesOf = (items: readonly { readonly name: string }[]): readonly string[] =>
  Arr.sort(
    pipe(
      items,
      Arr.map(({ name }) => name),
    ),
    Order.String,
  );

const factsOf = (home: string, song: Song): Facts => ({
  names: {
    plugins: namesOf(song.plugins),
    samples: namesOf(song.samples),
    kits: namesOf(song.kits),
    instruments: namesOf(song.instruments),
    buses: namesOf(song.buses),
    tracks: namesOf(song.tracks),
  },
  files: sorted(
    pipe(
      pathsIn(song),
      Arr.map((path) => resolved(home, path)),
    ),
  ),
  notes: pipe(
    song.notes,
    Arr.map(({ track, sourceLine, midi }) => noteText(track, sourceLine, midi)),
  ),
});

/** @hime5 fumx.read-song.imports-test.folder */
const folder = constantFrom(...FOLDERS);

oracleProperty({
  id: "fumx.read-song.imports",
  owns: ["src/read-song/resolve-names/imports.ts#importedOf"],
  law: {
    statement:
      "An import brings the names it lists and everything those need, and nothing else; each file they name is still the one beside the song that names it, and what an imported function plays stands at its call",
    authority: "libs/fumx/skills/write-songs/SKILL.md",
    limits: "two imported files, one of which imports the other",
  },
  histories: {
    arbitrary: record({
      home: folder,
      parts: folder,
      sounds: folder,
      fromSounds: subarray([...FROM_SOUNDS]),
      fromParts: subarray([...FROM_PARTS]),
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: [
      "files in three folders",
      "files in one folder",
      "a name that needs others",
      "a function that needs a track",
      "an imported value",
    ],
  },
  model: expectedOf,
  reached: ({ home, parts, sounds, fromSounds, fromParts }) => {
    const folders = Arr.dedupe([home, parts, sounds]);
    return pipe(
      {
        "files in three folders": folders.length > LONE_FOLDER + LONE_FOLDER,
        "files in one folder": folders.length === LONE_FOLDER,
        "a name that needs others": withNeeds(fromSounds).length > fromSounds.length,
        "a function that needs a track":
          Arr.contains(fromParts, "chorus") && !Arr.contains(fromParts, "keys"),
        "an imported value": Arr.contains(fromSounds, "lowest"),
      },
      Rec.filter(Boolean),
      Rec.keys,
    );
  },
  driver: (history, observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const files = filesOf(history);
        const source = yield* readSong({
          path: `${history.home}main.fumx`,
          read: (path) => {
            const text = Rec.get(files, path);
            return Effect.fromOption(text);
          },
        });
        if (source.status === "invalid") {
          observe("song", { files, issues: source.issues });
          return;
        }
        observe("song", factsOf(history.home, source.song));
      }),
    ),
  check: (_history, observations, expected) =>
    differs("song", "an import brings what it lists and what that needs", observations, [
      { checkpoint: "song", value: expected },
    ]) ?? pass,
});

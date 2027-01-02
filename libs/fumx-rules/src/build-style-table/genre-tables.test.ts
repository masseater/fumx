import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import {
  Array as Arr,
  Effect,
  Option,
  Order,
  Record as Rec,
  Schema,
  Stream,
  String as Str,
  pipe,
} from "effect";
import { array, constantFrom, record } from "fast-check";

import type { Transitions } from "#/style-table.ts";

import { tokenReader } from "./chordonomicon.ts";
import { genreTablesOf } from "./genre-tables.ts";

/** @hime5 fumx-rules.build-style-table.genre-tables-test.runs */
const RUNS = 200;

/** @hime5 fumx-rules.build-style-table.genre-tables-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx-rules.build-style-table.genre-tables-test.shortest-context */
const SHORTEST_CONTEXT = 1;

/** @hime5 fumx-rules.build-style-table.genre-tables-test.lone-change */
const LONE_CHANGE = 1;

/** @hime5 fumx-rules.build-style-table.genre-tables-test.all-genres-table */
const ALL_GENRES_TABLE = 1;

/** @hime5 fumx-rules.build-style-table.genre-tables-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx-rules.build-style-table.genre-tables-test.most */
const MOST = { songs: 5, chords: 7 };

/** @hime5 fumx-rules.build-style-table.genre-tables-test.header */
const HEADER =
  "id,chords,release_date,genres,decade,rock_genre,artist_id,main_genre,spotify_song_id,spotify_artist_id";

/** @hime5 fumx-rules.build-style-table.genre-tables-test.genres */
const GENRES = { pop: "pop", rock: "rock", jazz: "jazz", unknown: "" };

/** @hime5 fumx-rules.build-style-table.genre-tables-test.tags */
const TAGS = { none: "", quoted: "\"['rock', 'pop']\"" };

/** @hime5 fumx-rules.build-style-table.genre-tables-test.chords */
const CHORDS = ["C", "F", "G", "Amin"] as const;

/** @hime5 fumx-rules.build-style-table.genre-tables-test.orders */
const ORDERS = { shortest: 1, middle: 2, longest: 3 };

/** @hime5 fumx-rules.build-style-table.genre-tables-test.counts */
const COUNTS = { any: 1, twice: 2, often: 3 };

/** @hime5 fumx-rules.build-style-table.genre-tables-test.pieces */
const PIECES = { byte: 1, few: 17, whole: 100_000 };

/** @hime5 fumx-rules.build-style-table.genre-tables-test.corpus-song */
interface CorpusSong {
  readonly genre: string;
  readonly tags: string;
  readonly chords: readonly string[];
}

/** @hime5 fumx-rules.build-style-table.genre-tables-test.plan */
interface Plan {
  readonly songs: readonly CorpusSong[];
  readonly order: number;
  readonly minCount: number;
  readonly piece: number;
}

/** @hime5 fumx-rules.build-style-table.genre-tables-test.change */
interface Change {
  readonly context: string;
  readonly next: string;
}

/** @hime5 fumx-rules.build-style-table.genre-tables-test.tokens-schema */
const TokensSchema = Schema.String.pipe(Schema.Array, Schema.Array);

const rowOf = ({ genre, tags, chords }: CorpusSong): string =>
  `1,<verse_1> ${Arr.join(chords, " ")},,${tags},,,artist_1,${genre},,`;

const bytesOf = ({ songs, piece }: Plan): readonly Uint8Array[] => {
  const text = Arr.join([HEADER, ...pipe(songs, Arr.map(rowOf))], "\n");
  return pipe(
    Arr.fromIterable(new TextEncoder().encode(text)),
    Arr.chunksOf(piece),
    Arr.map((bytes) => Uint8Array.from(bytes)),
  );
};

const changesIn =
  (order: number) =>
  (tokens: readonly string[]): readonly Change[] =>
    pipe(
      Arr.range(SHORTEST_CONTEXT, order),
      Arr.flatMap((length) =>
        pipe(
          tokens,
          Arr.map((next, index) => ({
            index,
            context: pipe(tokens, Arr.take(index), Arr.takeRight(length), Arr.join(" ")),
            next,
          })),
          Arr.filter(({ index }) => index >= length),
        ),
      ),
    );

const tallyOf = (
  { order, minCount }: Plan,
  songs: readonly (readonly string[])[],
): readonly string[] => {
  const made = pipe(songs, Arr.flatMap(changesIn(order)));
  return pipe(
    made,
    Arr.dedupeWith((one, other) => one.context === other.context && one.next === other.next),
    Arr.sortBy(
      Order.mapInput(Order.String, ({ context }: Change) => context),
      Order.mapInput(Order.String, ({ next }: Change) => next),
    ),
    Arr.map(({ context, next }) => ({
      name: `${context} → ${next}`,
      count: Arr.countBy(made, (change) => change.context === context && change.next === next),
    })),
    Arr.filter(({ count }) => count >= minCount),
    Arr.map(({ name, count }) => `${name}: ${String(count)}`),
  );
};

const tokensIn = (trace: readonly Observation[]): readonly (readonly string[])[] =>
  pipe(
    trace,
    Arr.map(({ value }) => value),
    Arr.findFirst(Schema.is(TokensSchema)),
    Option.getOrElse(() => []),
  );

const linesOf = (transitions: Transitions): readonly string[] =>
  pipe(
    Rec.toEntries(transitions),
    Arr.flatMap(([context, following]) =>
      pipe(
        Rec.toEntries(following),
        Arr.map(([next, count]) => `${context} → ${next}: ${String(count)}`),
      ),
    ),
  );

/** @hime5 fumx-rules.build-style-table.genre-tables-test.corpus-song-arbitrary */
const corpusSong = record({
  genre: constantFrom(...Rec.values(GENRES)),
  tags: constantFrom(...Rec.values(TAGS)),
  chords: array(constantFrom(...CHORDS), { maxLength: MOST.chords }),
});

/** @hime5 fumx-rules.build-style-table.genre-tables-test.given-limits */
const givenLimits = {
  order: constantFrom(...Rec.values(ORDERS)),
  minCount: constantFrom(...Rec.values(COUNTS)),
  piece: constantFrom(...Rec.values(PIECES)),
};

oracleProperty({
  id: "fumx-rules.genre-tables.counts",
  owns: ["src/build-style-table/genre-tables.ts#genreTablesOf"],
  law: {
    statement:
      "The tables of all songs and of each main genre, in the order of their names, hold how often each chord follows each context of up to the given number of chords, without the changes that are seen too seldom",
    authority: "libs/fumx-rules/AGENTS.md",
    limits: "the degrees of the chords are the ones that the corpus reader finds",
  },
  histories: {
    arbitrary: record({
      songs: array(corpusSong, { maxLength: MOST.songs }),
      ...givenLimits,
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["a counted change", "a genre"],
    fixed: [
      {
        name: "a genre whose only song has one chord",
        history: {
          songs: [
            { genre: GENRES.pop, tags: TAGS.none, chords: ["C", "F", "G", "C"] },
            { genre: GENRES.rock, tags: TAGS.quoted, chords: ["C", "F", "G", "C", "F"] },
            { genre: GENRES.jazz, tags: TAGS.none, chords: ["C"] },
          ],
          order: ORDERS.middle,
          minCount: COUNTS.twice,
          piece: PIECES.few,
        },
      },
    ],
  },
  model: (plan: Plan, trace) => {
    const tokens = tokensIn(trace);
    const named = pipe(
      plan.songs,
      Arr.map(({ genre }) => genre),
      Arr.filter(Str.isNonEmpty),
    );
    const genres = Arr.sort(Arr.dedupe(named), Order.String);
    const ofGenre = (genre: string): readonly (readonly string[])[] =>
      pipe(
        Arr.zip(plan.songs, tokens),
        Arr.filter(([song]) => song.genre === genre),
        Arr.map(([, read]) => read),
      );
    return {
      songs: plan.songs.length,
      tables: [
        { genre: "all", name: "Chordonomicon", changes: tallyOf(plan, tokens) },
        ...pipe(
          genres,
          Arr.map((genre) => ({
            genre,
            name: `Chordonomicon ${genre}`,
            changes: tallyOf(plan, ofGenre(genre)),
          })),
        ),
      ],
    };
  },
  reached: (_plan, _trace, { tables }) => {
    const states = [
      {
        name: "a counted change",
        isEntered: pipe(
          tables,
          Arr.some(({ changes }) => changes.length > LONE_CHANGE),
        ),
      },
      { name: "a genre", isEntered: tables.length > ALL_GENRES_TABLE },
    ];
    return pipe(
      states,
      Arr.filter(({ isEntered }) => isEntered),
      Arr.map(({ name }) => name),
    );
  },
  driver: (plan: Plan, observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const tokens = pipe(
          plan.songs,
          Arr.map(({ chords }) => tokenReader()(Arr.join(chords, " "))),
        );
        observe("tokens", tokens);
        const built = yield* genreTablesOf(Stream.fromIterable(bytesOf(plan)), plan);
        observe("built", {
          songs: built.songs,
          tables: pipe(
            built.tables,
            Arr.map(({ genre, table }) => ({
              genre,
              name: table.name,
              changes: linesOf(table.transitions),
            })),
          ),
        });
      }),
    ),
  check: (_plan, observations, expected) => {
    const built = pipe(
      observations,
      Arr.filter(({ checkpoint }) => checkpoint === "built"),
      Arr.map(({ value }) => value),
    );
    return differs("built", "each table holds these counts", built, [expected]) ?? pass;
  },
});

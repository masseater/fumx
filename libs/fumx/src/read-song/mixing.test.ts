import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Effect, Option, Record as Rec, String as Str, pipe } from "effect";
import { array, boolean, constantFrom, record, uniqueArray } from "fast-check";
import type { Arbitrary } from "fast-check";

import type { Hit, Song, Track } from "#/song/index.ts";

import { readSong } from "./read-song.ts";

/** @hime5 fumx.read-song.mixing-test.path */
const PATH = "/song.fumx";

/** @hime5 fumx.read-song.mixing-test.runs */
const RUNS = 100;

/** @hime5 fumx.read-song.mixing-test.unset-amount */
const UNSET_AMOUNT = 0;

/** @hime5 fumx.read-song.mixing-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx.read-song.mixing-test.fewest-fields */
const FEWEST_FIELDS = 1;

/** @hime5 fumx.read-song.mixing-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx.read-song.mixing-test.most */
const MOST = { digits: 7, numbers: 6, kinds: 5 };

/** @hime5 fumx.read-song.mixing-test.unset */
const UNSET = "none";

/** @hime5 fumx.read-song.mixing-test.unit */
interface Unit {
  readonly suffix: string;
  readonly whole: string;
  readonly signed: boolean;
}

/** @hime5 fumx.read-song.mixing-test.field */
interface Field {
  readonly before: string;
  readonly unit: Unit;
  readonly keys: Readonly<Record<string, number>>;
  readonly optional: boolean;
}

/** @hime5 fumx.read-song.mixing-test.entry */
interface Entry {
  readonly rest: Readonly<Record<string, unknown>>;
  readonly fields: readonly Field[];
}

/** @hime5 fumx.read-song.mixing-test.written-decimal */
interface WrittenDecimal {
  readonly sign: string;
  readonly whole: string;
  readonly fraction: readonly string[];
}

/** @hime5 fumx.read-song.mixing-test.chosen */
interface Chosen {
  readonly kind: string;
  readonly isWhole: boolean;
  readonly numbers: readonly WrittenDecimal[];
}

/** @hime5 fumx.read-song.mixing-test.written */
interface Written {
  readonly text: string;
  readonly means: Readonly<Record<string, unknown>>;
}

const unit = (suffix: string): Unit => ({ suffix, whole: "", signed: false });

const signed = (suffix: string): Unit => ({ ...unit(suffix), signed: true });

/** @hime5 fumx.read-song.mixing-test.plain-number */
const PLAIN_NUMBER = unit("");

/** @hime5 fumx.read-song.mixing-test.share */
const SHARE = unit("%");

/** @hime5 fumx.read-song.mixing-test.milliseconds */
const MILLISECONDS = unit("ms");

/** @hime5 fumx.read-song.mixing-test.hertz */
const HERTZ = unit("Hz");

/** @hime5 fumx.read-song.mixing-test.kilohertz */
const KILOHERTZ = unit("kHz");

/** @hime5 fumx.read-song.mixing-test.decibels */
const DECIBELS = signed("dB");

/** @hime5 fumx.read-song.mixing-test.semitones */
const SEMITONES = signed("st");

const VELOCITY: Unit = { ...PLAIN_NUMBER, whole: "0." };

/** @hime5 fumx.read-song.mixing-test.plain */
const PLAIN = 0;

/** @hime5 fumx.read-song.mixing-test.hundredths */
const HUNDREDTHS = 2;

/** @hime5 fumx.read-song.mixing-test.thousandths */
const THOUSANDTHS = 3;

/** @hime5 fumx.read-song.mixing-test.thousands */
const THOUSANDS = -3;

const needed = (before: string, of: Unit, keys: Field["keys"]): Field => ({
  before,
  unit: of,
  keys,
  optional: false,
});

const optional = (before: string, of: Unit, keys: Field["keys"]): Field => ({
  ...needed(before, of, keys),
  optional: true,
});

const entry = (...fields: readonly Field[]): Entry => ({ rest: {}, fields });

const lasting = (word: string): Entry =>
  entry(needed(word, MILLISECONDS, { milliseconds: PLAIN, seconds: THOUSANDTHS }));

/** @hime5 fumx.read-song.mixing-test.highpass */
const HIGHPASS = entry(
  needed("highpass", HERTZ, { hertz: PLAIN }),
  optional("q", PLAIN_NUMBER, { resonance: PLAIN }),
);

/** @hime5 fumx.read-song.mixing-test.lowpass */
const LOWPASS = entry(
  needed("lowpass", KILOHERTZ, { hertz: THOUSANDS }),
  optional("->", HERTZ, { targetHertz: PLAIN }),
  optional("q", PLAIN_NUMBER, { resonance: PLAIN }),
);

/** @hime5 fumx.read-song.mixing-test.gain */
const GAIN = entry(needed("gain", DECIBELS, { decibels: PLAIN }));

/** @hime5 fumx.read-song.mixing-test.drive */
const DRIVE = entry(needed("drive", PLAIN_NUMBER, { amount: PLAIN }));

const PARAMS: Readonly<Record<string, Entry>> = {
  semi: entry(needed("semi", SEMITONES, { semitones: PLAIN })),
  amp: entry(needed("amp", PLAIN_NUMBER, { ratio: PLAIN })),
  rate: entry(needed("rate", PLAIN_NUMBER, { ratio: PLAIN })),
  length: lasting("length"),
  attack: lasting("attack"),
  release: lasting("release"),
  decay: lasting("decay"),
  offset: lasting("offset"),
  highpass: HIGHPASS,
  lowpass: LOWPASS,
  gain: GAIN,
  pan: entry(needed("pan", signed("%"), { amount: HUNDREDTHS })),
  drive: DRIVE,
  send: { ...entry(needed("send room", SHARE, { amount: HUNDREDTHS })), rest: { bus: "room" } },
  reverse: entry(
    needed("reverse", { ...PLAIN_NUMBER, suffix: UNSET }, {}),
    optional("from", MILLISECONDS, { fromSeconds: THOUSANDTHS }),
  ),
};

const EFFECTS: Readonly<Record<string, Entry>> = {
  highpass: HIGHPASS,
  lowpass: LOWPASS,
  gain: GAIN,
  drive: DRIVE,
  reverb: {
    rest: { left: "room.flac", right: UNSET },
    fields: [
      needed('reverb ir "room.flac"', { ...PLAIN_NUMBER, suffix: UNSET }, {}),
      optional("predelay", MILLISECONDS, { predelayMilliseconds: PLAIN }),
      optional("mix", SHARE, { mix: HUNDREDTHS }),
    ],
  },
  comp: entry(
    needed("comp", DECIBELS, { thresholdDecibels: PLAIN }),
    needed("", unit(":1"), { ratio: PLAIN }),
    optional("attack", MILLISECONDS, { attackMilliseconds: PLAIN }),
    optional("release", MILLISECONDS, { releaseMilliseconds: PLAIN }),
    optional("makeup", DECIBELS, { makeupDecibels: PLAIN }),
  ),
  chorus: entry(
    needed("chorus", MILLISECONDS, { depthMilliseconds: PLAIN }),
    needed("", HERTZ, { rateHertz: PLAIN }),
    needed("", SHARE, { mix: HUNDREDTHS }),
    optional("base", MILLISECONDS, { baseMilliseconds: PLAIN }),
  ),
  width: entry(
    needed("width", SHARE, { amount: HUNDREDTHS }),
    optional("mono-below", HERTZ, { monoBelowHertz: PLAIN }),
  ),
  limit: entry(
    needed("limit", DECIBELS, { ceilingDecibels: PLAIN }),
    optional("lookahead", MILLISECONDS, { lookaheadMilliseconds: PLAIN }),
    optional("release", MILLISECONDS, { releaseMilliseconds: PLAIN }),
  ),
  phaser: entry(
    needed("phaser", HERTZ, { rateHertz: PLAIN }),
    needed("from", HERTZ, { lowHertz: PLAIN }),
    needed("to", KILOHERTZ, { highHertz: THOUSANDS }),
    optional("feedback", SHARE, { feedback: HUNDREDTHS }),
    optional("mix", SHARE, { mix: HUNDREDTHS }),
  ),
  tremolo: entry(
    needed("tremolo", HERTZ, { rateHertz: PLAIN }),
    needed("", SHARE, { depth: HUNDREDTHS }),
  ),
};

/** @hime5 fumx.read-song.mixing-test.hit */
const HIT = entry(
  needed("vel", VELOCITY, { velocity: PLAIN }),
  needed("nudge", signed("ms"), { nudgeMilliseconds: PLAIN, nudgeSeconds: THOUSANDTHS }),
);

/** @hime5 fumx.read-song.mixing-test.bend */
const BEND = entry(
  needed("bend 0ms:0st", unit("ms:-2st"), { milliseconds: PLAIN, seconds: THOUSANDTHS }),
);

/** @hime5 fumx.read-song.mixing-test.mixer */
const MIXER = entry(
  needed("volume", DECIBELS, { volumeDecibels: PLAIN }),
  needed("pan", signed("%"), { pan: HUNDREDTHS }),
);

/** @hime5 fumx.read-song.mixing-test.tail */
const TAIL = entry(needed("master tail", MILLISECONDS, { tailSeconds: THOUSANDTHS }));

const meaning = ({ sign, whole, fraction }: WrittenDecimal, places: number): number =>
  Number(`${sign}${whole}${Arr.join(fraction, "")}e${String(-fraction.length - places)}`);

const pointed = ({ whole, fraction }: WrittenDecimal): string =>
  Arr.join([whole, ...pipe([Arr.join(fraction, "")], Arr.filter(Str.isNonEmpty))], ".");

const decimalIn = ({ whole, signed: isSigned }: Unit, decimal: WrittenDecimal): WrittenDecimal => {
  if (whole !== "") {
    return {
      sign: "",
      whole: "0",
      fraction: [...Str.split(decimal.whole, ""), ...decimal.fraction],
    };
  }
  if (isSigned) {
    return decimal;
  }
  return { ...decimal, sign: "" };
};

const fieldWritten = ({ before, unit: of, keys }: Field, chosen: WrittenDecimal): Written => {
  const decimal = decimalIn(of, chosen);
  if (of.suffix === UNSET) {
    return { text: before, means: {} };
  }
  return {
    text: Str.trim(`${before} ${decimal.sign}${pointed(decimal)}${of.suffix}`),
    means: pipe(
      keys,
      Rec.map((places) => meaning(decimal, places)),
    ),
  };
};

const written = ({ rest, fields }: Entry, { isWhole, numbers }: Omit<Chosen, "kind">): Written => {
  const unset = pipe(
    fields,
    Arr.flatMap(({ keys }) => Rec.keys(keys)),
    Arr.map((key) => [key, UNSET] as const),
    Rec.fromEntries,
  );
  const used = pipe(
    Arr.zip(fields, numbers),
    Arr.filter(([field]) => isWhole || !field.optional),
    Arr.map(([field, decimal]) => fieldWritten(field, decimal)),
  );
  return {
    text: pipe(
      used,
      Arr.map(({ text }) => text),
      Arr.join(" "),
    ),
    means: pipe(
      [
        { ...rest, ...unset },
        ...pipe(
          used,
          Arr.map(({ means }) => means),
        ),
      ],
      Arr.flatMap(Rec.toEntries),
      Rec.fromEntries,
    ),
  };
};

const chosenFrom =
  (table: Readonly<Record<string, Entry>>) =>
  (chosen: Chosen): Written => {
    const { text, means } = pipe(
      Rec.get(table, chosen.kind),
      Option.getOrElse(() => entry()),
      (one) => written(one, chosen),
    );
    return { text, means: { kind: chosen.kind, ...means } };
  };

/** @hime5 fumx.read-song.mixing-test.mixed */
interface Mixed {
  readonly params: readonly Chosen[];
  readonly effects: readonly Chosen[];
  readonly numbers: readonly WrittenDecimal[];
}

const textsOf = (parts: readonly Written[], between: string): string =>
  pipe(
    parts,
    Arr.map(({ text }) => text),
    Arr.join(between),
  );

const meansOf = (parts: readonly Written[]): readonly Written["means"][] =>
  pipe(
    parts,
    Arr.map(({ means }) => means),
  );

const partsOf = ({
  params,
  effects,
  numbers,
}: Mixed): Readonly<Record<string, readonly Written[]>> => {
  const wholly = { isWhole: true, numbers };
  return {
    hit: [written(HIT, wholly)],
    bend: [written(BEND, wholly)],
    mixer: [written(MIXER, wholly)],
    tail: [written(TAIL, wholly)],
    params: pipe(params, Arr.map(chosenFrom(PARAMS))),
    effects: pipe(effects, Arr.map(chosenFrom(EFFECTS))),
  };
};

const textOf = (mixed: Mixed): string => {
  const { hit = [], bend = [], mixer = [], tail = [], params = [], effects = [] } = partsOf(mixed);
  return `song "test"
kit studio { kick "kick.flac" }
bus room
track drums kit studio ${textsOf(mixer, " ")} fx [${textsOf(effects, ", ")}]
${textsOf(tail, " ")}
bar meter 4/4 tempo 120bpm {
  drums: kick 1/1 ${textsOf([...hit, ...bend, ...params], " ")}
}
`;
};

const plainOf = (value: object): Readonly<Record<string, unknown>> =>
  pipe(
    { ...value },
    Rec.map((content: unknown) => {
      if (Option.isOption(content)) {
        return Option.getOrElse(content, () => UNSET);
      }
      return content;
    }),
  );

const hitFacts = ({ velocity, nudgeMilliseconds, nudgeSeconds, bend, params }: Hit): object => ({
  hit: { velocity, nudgeMilliseconds, nudgeSeconds },
  bend,
  params: pipe(params, Arr.map(plainOf)),
});

const trackFacts = ({ mixer, fx }: Track): object => ({
  mixer,
  effects: pipe(fx, Arr.map(plainOf)),
});

const factsOf = ({ hits, tracks, tailSeconds }: Song): object => ({
  hits: pipe(hits, Arr.map(hitFacts)),
  tracks: pipe(tracks, Arr.map(trackFacts)),
  tail: Option.getOrElse(tailSeconds, () => UNSET_AMOUNT),
});

/** @hime5 fumx.read-song.mixing-test.digit */
const digit = constantFrom(...Str.split("0123456789", ""));

/** @hime5 fumx.read-song.mixing-test.decimals */
const decimals = record({
  sign: constantFrom("", "-", "+"),
  whole: constantFrom("1", "9", "35", "12", "99"),
  fraction: array(digit, { maxLength: MOST.digits }),
});

/** @hime5 fumx.read-song.mixing-test.numbers */
const numbers = array(decimals, { minLength: MOST.numbers, maxLength: MOST.numbers });

const chosenOf = (table: Readonly<Record<string, Entry>>): Arbitrary<readonly Chosen[]> => {
  const kind = constantFrom(...Rec.keys(table));
  return uniqueArray(record({ kind, isWhole: boolean(), numbers }), {
    minLength: FEWEST_FIELDS,
    maxLength: MOST.kinds,
    selector: (chosen) => chosen.kind,
  });
};

oracleProperty({
  id: "fumx.read-song.decimals",
  owns: [
    "src/read-song/units.ts#shareOf",
    "src/read-song/units.ts#secondsOf",
    "src/read-song/units.ts#hertzOf",
  ],
  law: {
    statement:
      "Every amount of a song reads as the number closest to the decimal that is written, in the unit the song keeps it in, and an amount left out stays unset",
    authority: "libs/fumx/src/song/sound.ts",
    limits: "up to two digits before the point and seven after it",
  },
  histories: {
    arbitrary: record({ params: chosenOf(PARAMS), effects: chosenOf(EFFECTS), numbers }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["a frequency in kilohertz", "an amount left out", "a time with a fraction"],
  },
  model: (mixed): object => {
    const {
      hit = [],
      bend = [],
      mixer = [],
      tail = [],
      params = [],
      effects = [],
    } = partsOf(mixed);
    const [start] = [{ milliseconds: 0, seconds: 0, semitones: 0 }];
    const bends = pipe(
      meansOf(bend),
      Arr.map((means) => ({ ...means, semitones: -2 })),
    );
    const mixers = pipe(
      meansOf(mixer),
      Arr.map((means) => ({ ...means, muted: false })),
    );
    return {
      hits: pipe(
        meansOf(hit),
        Arr.map((means) => ({ hit: means, bend: [start, ...bends], params: meansOf(params) })),
      ),
      tracks: pipe(
        mixers,
        Arr.map((means) => ({ mixer: means, effects: meansOf(effects) })),
      ),
      tail: pipe(
        meansOf(tail),
        Arr.map(({ tailSeconds }) => tailSeconds),
        Arr.head,
        Option.getOrElse(() => UNSET_AMOUNT),
      ),
    };
  },
  reached: (mixed) => {
    const text = textOf(mixed);
    return pipe(
      {
        "a frequency in kilohertz": Str.includes("kHz")(text),
        "an amount left out": pipe(
          [...mixed.params, ...mixed.effects],
          Arr.some(({ isWhole }) => !isWhole),
        ),
        "a time with a fraction": /\.\d+ms/u.test(text),
      },
      Rec.filter(Boolean),
      Rec.keys,
    );
  },
  driver: (mixed, observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const text = textOf(mixed);
        const source = yield* readSong({ path: PATH, read: () => Effect.succeed(text) });
        if (source.status === "invalid") {
          observe("song", { text, issues: source.issues });
          return;
        }
        observe("song", factsOf(source.song));
      }),
    ),
  check: (_mixed, observations, expected) =>
    differs("song", "every amount reads as the decimal that is written", observations, [
      { checkpoint: "song", value: expected },
    ]) ?? pass,
});

import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, Effect, Option, Record as Rec, String as Str, pipe } from "effect";
import { array, constantFrom, record } from "fast-check";
import type { Arbitrary } from "fast-check";

import { readSong } from "./read-song.ts";
import type { SongSource } from "./song-source.ts";

/** @hime5 fumx.read-song.refused-test.runs */
const RUNS = 100;

/** @hime5 fumx.read-song.refused-test.no-text */
const NO_TEXT = 0;

/** @hime5 fumx.read-song.refused-test.first-seed */
const FIRST_SEED = 1;

/** @hime5 fumx.read-song.refused-test.lone-message */
const LONE_MESSAGE = 1;

/** @hime5 fumx.read-song.refused-test.first-place */
const FIRST_PLACE = 1;

/** @hime5 fumx.read-song.refused-test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fumx.read-song.refused-test.most-fillers */
const MOST_FILLERS = 4;

/** @hime5 fumx.read-song.refused-test.deep */
const DEEP = 5000;

/** @hime5 fumx.read-song.refused-test.folder */
const FOLDER = "/songs/";

/** @hime5 fumx.read-song.refused-test.main */
const MAIN = "main.fumx";

/** @hime5 fumx.read-song.refused-test.fault */
interface Fault {
  readonly entry: string;
  readonly files: Readonly<Record<string, string>>;
  readonly says: readonly string[];
}

/** @hime5 fumx.read-song.refused-test.head */
const HEAD = `song "t"
kit studio { kick "kick.flac" snare "snare.flac" }
instrument keys sample "keys.flac" root C4
sample break "break.flac" slices 16
sample whole "whole.flac"
track drums kit studio
track keys instrument keys fx [chorus 3ms 0.5Hz 40%]
track loop audio
`;

/** @hime5 fumx.read-song.refused-test.plugins */
const PLUGINS = `song "t"
plugin ott from "./ott.ts" {
  depth: percent = 50%
  time: time = 10ms
}
plugin surge from "./surge.ts" {
  patch: string
  cutoff: hertz = 800Hz
}
`;

/** @hime5 fumx.read-song.refused-test.kit */
const KIT = `kit studio { kick "kick.flac" }
instrument keys sample "keys.flac" root C4
track keys instrument keys
`;

const lowFrom = (sample: string): string => `instrument tone sample "${sample}" root C2
track low instrument tone
`;

/** @hime5 fumx.read-song.refused-test.riff */
const RIFF = `import { low } from "./deep.fumx"
fn riff() { bar meter 4/4 tempo 120bpm { low: C2 1/1 } }
`;

/** @hime5 fumx.read-song.refused-test.walk */
const WALK = `import { low } from "./far.fumx"
fn walk() { bar meter 4/4 tempo 120bpm { low: D2 1/1 } }
`;

/** @hime5 fumx.read-song.refused-test.lows */
const LOWS = {
  "riff.fumx": RIFF,
  "walk.fumx": WALK,
  "deep.fumx": lowFrom("deep.flac"),
  "far.fumx": lowFrom("far.flac"),
};

const among = (files: Readonly<Record<string, string>>, ...says: readonly string[]): Fault => ({
  entry: `${FOLDER}${MAIN}`,
  files,
  says,
});

const inSong = (body: string, ...says: readonly string[]): Fault =>
  among({ [MAIN]: `${HEAD}${body}\n` }, ...says);

const bar = (...lines: readonly string[]): string =>
  Arr.join(["bar meter 4/4 tempo 120bpm {", ...lines, "}"], "\n");

const inBar = (line: string, ...says: readonly string[]): Fault => inSong(bar(line), ...says);

const withPlugins = (body: string, ...says: readonly string[]): Fault =>
  among({ [MAIN]: `${PLUGINS}${body}\n` }, ...says);

const importing = (names: string, more: string): string =>
  `import { ${names} } from "./kit.fumx"
song "t"
track drums kit studio
${more}${bar("drums: kick 1/1", "keys: C4 1/1")}
`;

const VALUES: Readonly<Record<string, Fault>> = {
  "a tempo of 0": inSong(
    "bar meter 4/4 tempo 0bpm { }",
    "main.fumx:9:21 0bpm は使えません。0 より大きい値を書きます",
  ),
  "a meter of 0 beats": inSong(
    "bar meter 0/4 tempo 120bpm { }",
    "main.fumx:9:11 0/4 は使えません。0 より大きい値を書きます",
  ),
  "a frequency of 0": inSong(
    "bus low fx [lowpass 0Hz]",
    "main.fumx:9:21 0Hz は使えません。0 より大きい値を書きます",
  ),
  "a pan beyond the side": inSong(
    "bus wide pan 500%",
    "main.fumx:9:14 500% は使えません。-100% から 100% で書きます",
  ),
  "a sample cut into 0 slices": inSong(
    'sample cut "cut.flac" slices 0',
    "main.fumx:9:30 0 は使えません。1 以上の整数を書きます",
  ),
  "a slice past the last one": inBar(
    "loop: break.slice(16) 1/1",
    "main.fumx:10:19 16 は使えません。break のスライスは 0 から 15 です",
  ),
  "a slice of a sample that is not cut": inBar(
    "loop: whole.slice(0) 1/1",
    "main.fumx:10:7 whole に slices がありません",
  ),
  "a pitch above the highest MIDI note": inBar(
    "keys: G#9 1/1",
    "main.fumx:10:7 G#9 は音名として読めません",
  ),
  "a pitch below the lowest MIDI note": inBar(
    "keys: Cb-1 1/1",
    "main.fumx:10:7 Cb-1 は音名として読めません",
  ),
  "a pitch twice in a chord": inBar(
    "keys: [C4 E4 C4] 1/1",
    "main.fumx:10:14 C4 と同じ高さの音が和音にもうあります",
  ),
  "a pitch spelled two ways in a chord": inBar(
    "keys: [C4 B#3] 1/1",
    "main.fumx:10:11 B#3 と同じ高さの音が和音にもうあります",
  ),
  "a velocity above 1": inBar(
    "keys: C4 1/2 vel 1.5, D4 1/2",
    "main.fumx:10:18 vel は 0 より大きく 1 以下で書きます",
  ),
  "a velocity of 0, which MIDI reads as a note off": inBar(
    "keys: C4 1/1 vel 0",
    "main.fumx:10:18 vel は 0 より大きく 1 以下で書きます",
  ),
  "a computed velocity above 1": inBar(
    "keys: C4 1/1 vel (2)",
    "main.fumx:10:14 vel は 0 より大きく 1 以下で書きます",
  ),
  "a gate above 100%": inBar(
    "keys: C4 1/1 gate 150%",
    "main.fumx:10:19 gate は 0% より大きく 100% 以下で書きます",
  ),
  "a gate of 0%": inBar(
    "keys: C4 1/1 gate 0%",
    "main.fumx:10:19 gate は 0% より大きく 100% 以下で書きます",
  ),
  "a release velocity above 1": inBar(
    "keys: C4 1/1 off 2",
    "main.fumx:10:18 off は 0 から 1 で書きます",
  ),
  "bend points out of order": inBar(
    "keys: C4 1/1 bend 20ms:1st 10ms:0st",
    "main.fumx:10:19 bend の点は時刻の早い順に書きます",
  ),
  "a number in the wrong unit": inSong(
    'bus room fx [reverb ir "room.flac" mix 30Hz]',
    "main.fumx:9:40 Expecting token of type 'PERCENT' but found `30Hz`.",
  ),
  "a controller number above 127": inBar(
    "keys.cc 128: 1 1/1",
    "main.fumx:10:9 cc の番号は 0 から 127 の整数で書きます",
  ),
  "a controller value above 127": inBar(
    "keys.cc 7: 200 1/1",
    "main.fumx:10:12 cc の値は 0 から 127 の整数で書きます",
  ),
  "a pitch bend without its unit": inBar(
    "keys.bend: 3 1/1",
    "main.fumx:10:12 bend の値は半音（例: +0.5st）で書きます",
  ),
  "a program that slides": inBar(
    "keys.program: 1 -> 2 1/1",
    "main.fumx:10:20 program は -> で変化させられません",
  ),
  "an automation in the wrong unit": inBar(
    "automate keys.pan -12dB -> 50% over 2bar",
    "main.fumx:10:19 pan は % で書きます",
  ),
};

const LENGTHS: Readonly<Record<string, Fault>> = {
  "a line shorter than the bar": inBar(
    "keys: C4 1/4, D4 1/4",
    "main.fumx:10:7 keys の合計は 1/2 で、この小節の 1/1 に 1/2 足りません",
  ),
  "a line longer than the bar": inBar(
    "keys: C4 1/1, D4 1/4",
    "main.fumx:10:7 keys の合計は 5/4 で、この小節の 1/1 に 1/4 多すぎます",
  ),
  "a controller line shorter than the bar": inBar(
    "keys.cc 1: 3 1/2",
    "main.fumx:10:12 keys.cc 1 の合計は 1/2 で、この小節の 1/1 に 1/2 足りません",
  ),
  "a value over 0": inBar(
    "keys: C4 1/0",
    "main.fumx:10:10 1/0 は細かすぎて表せません",
    "main.fumx:10:7 keys の合計は 0 で、この小節の 1/1 に 1/1 足りません",
  ),
  "values too fine to place": inBar(
    "keys: C4 1/11, rest 10/11",
    "main.fumx:10:10 1/11 は細かすぎて表せません",
    "main.fumx:10:21 10/11 は細かすぎて表せません",
    "main.fumx:10:7 keys の合計は 0 で、この小節の 1/1 に 1/1 足りません",
  ),
  "a tuplet of nothing": inBar(
    "keys: tuplet 0:2 { C4 1/4 }, rest 3/4",
    "main.fumx:10:14 0:2 は連符の比として読めません",
    "main.fumx:10:7 keys の合計は 3/4 で、この小節の 1/1 に 1/4 足りません",
  ),
  "a control that lasts 0": inBar(
    "keys.cc 1: 64 0/1, 1 1/1",
    "main.fumx:10:15 0/1 は使えません。0 より大きい値を書きます",
  ),
  "a tie with nothing to continue into": inBar(
    "keys: C4 1/1 tie",
    "main.fumx:10:14 tie の続きの音が次の小節の頭にありません",
  ),
  "a tie on a note of no length": inBar(
    "keys: C4 0/1 tie, C4 1/1",
    "main.fumx:10:14 tie の続きの音が次の小節の頭にありません",
  ),
  "a grouping that does not add up to the meter": inSong(
    "bar meter 7/8 (2+2+2) tempo 120bpm { }",
    "main.fumx:9:16 拍の区切りの合計は 6 で、7/8 の 7 と合いません",
  ),
  "a first bar without meter and tempo": inSong(
    "bar { }",
    "main.fumx:9:1 最初の小節には meter を書きます",
    "main.fumx:9:1 最初の小節には tempo を書きます",
  ),
};

const PLACES: Readonly<Record<string, Fault>> = {
  "a voice the kit does not have": inBar(
    "drums: clap 1/1",
    "main.fumx:10:8 clap は kit studio にありません。あるのは kick, snare です",
  ),
  "a pitch on a kit": inBar("drums: C4 1/1", "main.fumx:10:8 音高はこのトラックに書けません"),
  "a voice on an instrument": inBar(
    "keys: kick 1/1",
    "main.fumx:10:7 kick はこのトラックに書けません",
  ),
  "a lyric on a hit": inBar(
    'drums: kick 1/1 lyric "a"',
    "main.fumx:10:17 この音にはこの指定を書けません",
  ),
  "a tie on a slice": inBar(
    "loop: break.slice(0) 1/1 tie",
    "main.fumx:10:26 この音にはこの指定を書けません",
  ),
  "a repeat on a note": inBar(
    "keys: C4 1/1 every 1/32",
    "main.fumx:10:14 音符にはこの指定を書けません",
  ),
  "an attribute given twice": inBar(
    "keys: C4 1/1 vel 0.5 vel 0.7",
    "main.fumx:10:22 同じ指定は 1 つの音に 1 つだけ書きます",
  ),
  "two articulations on a note": inBar(
    "keys: C4 1/1 staccato accent",
    "main.fumx:10:23 staccato、legato、accent は 1 つの音にどれか 1 つだけ書きます",
  ),
  "two lines of one controller": inSong(
    bar("keys.cc 1: 64 1/1", "keys.cc 1: 1 1/1"),
    "main.fumx:11:6 keys.cc 1 の行は 1 小節に 1 つだけ書きます",
  ),
  "two tempo lines in a bar": inSong(
    "bar meter 4/4 {\n  tempo: 120bpm 1/1\n  tempo: 120bpm 1/1\n}",
    "main.fumx:11:10 tempo の行は 1 小節に 1 つだけ書きます",
  ),
  "a tempo in the header and in a line": inSong(
    "bar meter 4/4 tempo 120bpm {\n  tempo: 120bpm 1/2, 130bpm 1/2\n}",
    "main.fumx:9:21 小節の頭の tempo と tempo の行は片方だけ書きます",
  ),
  "two grooves": inSong(
    "groove swing 1/8 20%\ngroove swing 1/16 20%",
    "main.fumx:10:1 groove は 1 曲に 1 つだけ書きます",
  ),
  "automation of a parameter the track does not have": inBar(
    "automate keys.gian -12dB -> 0dB over 2bar",
    "main.fumx:10:15 keys の gian は自動化できません。できるのは volume, pan, chorus です",
  ),
  "automation of a value the plugin does not have": withPlugins(
    `instrument lead sample "lead.flac" root C4
track lead instrument lead fx [ott]
${bar("automate lead.ott.size 10 -> 80 over 1bar")}`,
    "main.fumx:13:15 lead の ott.size は自動化できません。できるのは volume, pan, ott.depth, ott.time です",
  ),
  "values a plugin does not take": withPlugins(
    `plugin broken from "./broken.ts" {
  mix: percent = 3dB
}
instrument lead plugin surge cutoff 3dB
track lead instrument lead fx [ott depth 30% size 2, ott depth 1/4]`,
    "main.fumx:11:18 mix には percent を渡します。decibels は渡せません",
    "main.fumx:13:24 patch を渡します",
    "main.fumx:13:37 cutoff には hertz を渡します。decibels は渡せません",
    "main.fumx:14:46 ott の size は無いか、2 回渡しています",
    "main.fumx:14:64 depth には percent を渡します。duration は渡せません",
  ),
  "a ducked track without a depth": inSong(
    "duck keys, loop by drums hold 1ms release 2ms depth keys 40%",
    "main.fumx:9:6 loop の depth がありません",
  ),
  "buses that send to each other": inSong(
    "bus one send two 10%\nbus two send one 10%",
    "main.fumx:9:9 send をたどると one に戻るので、音が鳴り止みません",
    "main.fumx:10:9 send をたどると two に戻るので、音が鳴り止みません",
  ),
};

const NAMES: Readonly<Record<string, Fault>> = {
  "a bus nobody declared": inSong(
    "bus one send hall 20%",
    "main.fumx:9:14 Could not resolve reference to Bus named 'hall'. Buses here: one.",
  ),
  "a kit nobody declared, once": inSong(
    `track toms kit missing\n${bar("toms: kick 1/1")}`,
    "main.fumx:9:16 Could not resolve reference to Kit named 'missing'. Kits here: studio.",
  ),
  "a value nobody declared, once": inBar(
    "keys: C4 (long / 2), C4 1/2",
    "main.fumx:10:11 Could not resolve reference to Binding named 'long'. No Bindings here.",
  ),
  "a part nobody declared": inBar(
    "leed: C4 1/1",
    "main.fumx:10:1 Could not resolve reference to Track named 'leed'. Tracks here: drums, keys, loop.",
  ),
  "an effect that does not exist": inSong(
    "track lead audio fx [revrb]",
    "main.fumx:9:22 Could not resolve reference to Plugin named 'revrb'. Effects here: highpass, lowpass, reverb, delay, comp, chorus, width, limit, phaser, tremolo, drive, gain.",
  ),
  "two tracks under one name": inSong(
    "track keys instrument keys",
    "main.fumx:9:7 keys という名前はすでに使われています",
  ),
  "a voice declared twice": inSong(
    'kit more { kick "a.flac" kick "b.flac" }',
    "main.fumx:9:26 kick という名前はすでに使われています",
  ),
  "two values under one name": inSong(
    "let size = 1\nlet size = 2",
    "main.fumx:10:5 size という名前はすでに使われています",
  ),
  "two functions under one name": inSong(
    "fn up(): number { return 1 }\nfn up(): number { return 2 }",
    "main.fumx:10:4 up という名前はすでに使われています",
  ),
  "a value named as a parameter": inSong(
    "fn up(size: number): number {\n  let size = 2\n  return size\n}",
    "main.fumx:10:7 size という名前はすでに使われています",
  ),
  "values that need each other": inSong(
    "let one = two\nlet two = one",
    "main.fumx:10:1 two の値を決めるのに two の値が要ります",
  ),
  "a name the imported file does not have": among(
    { [MAIN]: importing("studio, keys, organ", ""), "kit.fumx": KIT },
    "main.fumx:1:24 Could not resolve reference to Exportable named 'organ'. Exportables here: studio, keys.",
  ),
  "a name that is not imported, once": among(
    { [MAIN]: importing("keys", ""), "kit.fumx": KIT },
    "main.fumx:3:17 Could not resolve reference to Kit named 'studio'. No Kits here.",
  ),
  "a declaration that clashes with an imported name": among(
    { [MAIN]: importing("studio, keys", 'kit studio { kick "k.flac" }\n'), "kit.fumx": KIT },
    "main.fumx:4:5 studio は import した名前と重なっています",
  ),
  "one name from two imported files": among(
    {
      ...LOWS,
      [MAIN]: `import { low } from "./deep.fumx"
import { low } from "./far.fumx"
song "t"
bar meter 4/4 tempo 120bpm { low: C2 1/1 }
`,
    },
    "main.fumx:2:21 far.fumx の low は deep.fumx の low と重なっています",
    "main.fumx:2:21 far.fumx の tone は deep.fumx の tone と重なっています",
  ),
  "an imported name that an imported function finds in another file": among(
    {
      ...LOWS,
      [MAIN]: `import { riff } from "./riff.fumx"
import { low } from "./far.fumx"
song "t"
riff()
bar { low: C2 1/1 }
`,
    },
    "main.fumx:2:21 far.fumx の low は deep.fumx の low と重なっています",
    "main.fumx:2:21 far.fumx の tone は deep.fumx の tone と重なっています",
  ),
  "a name that two imported functions find in two files": among(
    {
      ...LOWS,
      [MAIN]: `import { riff } from "./riff.fumx"
import { walk } from "./walk.fumx"
song "t"
riff()
walk()
`,
    },
    "main.fumx:2:22 far.fumx の low は deep.fumx の low と重なっています",
    "main.fumx:2:22 far.fumx の tone は deep.fumx の tone と重なっています",
  ),
  "a clash inside an imported file, once": among(
    {
      ...LOWS,
      [MAIN]: `import { both } from "./both.fumx"
song "t"
both()
`,
      "both.fumx": `import { riff } from "./riff.fumx"
import { walk } from "./walk.fumx"
fn both() {
  riff()
  walk()
}
`,
    },
    "both.fumx:2:22 far.fumx の low は deep.fumx の low と重なっています",
    "both.fumx:2:22 far.fumx の tone は deep.fumx の tone と重なっています",
  ),
  "an import of a file that is not there": among(
    { [MAIN]: `import { studio } from "./kit.fumx"\n${HEAD}` },
    "main.fumx:1:10 Could not resolve reference to Exportable named 'studio'. No Exportables here.",
    "main.fumx:1:24 ./kit.fumx というファイルがありません",
  ),
  "a path that is not absolute": {
    ...among({}, "main.fumx / から始まる絶対パスを渡します"),
    entry: MAIN,
  },
};

const PROGRAMS: Readonly<Record<string, Fault>> = {
  "a value of another type": inSong(
    "let count: number = C4",
    "main.fumx:9:21 number が要るところに pitch があります",
  ),
  "a sum of a pitch and a duration": inSong(
    "fn up(note: pitch): pitch { return note + 1/4 }",
    "main.fumx:9:41 pitch と duration に + は使えません",
  ),
  "a condition that is a number": inSong(
    "if 3 { }",
    "main.fumx:9:4 bool が要るところに number があります",
  ),
  "a string where a pitch is played": inBar(
    'keys: ("C2") 1/1',
    "main.fumx:10:8 音高か音高のリストが要るところに string があります",
  ),
  "the wrong number of arguments": inSong(
    "let size = len([1], [2])",
    "main.fumx:9:12 len にはリストか文字列を 1 つ渡します",
  ),
  "the length of a number": inSong(
    "let size = len(5)",
    "main.fumx:9:12 len にはリストか文字列を 1 つ渡します",
  ),
  "a place past the end of a list": inSong(
    "let one = [1][3]",
    "main.fumx:9:11 リストの範囲の外を引きました",
  ),
  "a division by 0": inSong("let one = 1 / 0", "main.fumx:9:11 計算の結果が数になりません"),
  "a repeat below 0": inSong(
    "repeat 0 - 1 { }",
    "main.fumx:9:8 repeat には 0 以上の整数を渡します",
  ),
  "a return outside a function": inSong(
    `${bar("keys: C4 1/1")}\nreturn 1\n${bar("keys: D4 1/1")}`,
    "main.fumx:12:1 return は fn の中に書きます",
  ),
  "a loop that never ends": inSong(
    "let going = true\nwhile going { going = true }",
    "main.fumx:10:1 評価が手数の上限（1000000）を超えました。止まらない繰り返しか再帰がないか確かめてください",
  ),
  "a loop that is too long": inSong(
    "repeat 1000000000 { }",
    "main.fumx:9:1 評価が手数の上限（1000000）を超えました。止まらない繰り返しか再帰がないか確かめてください",
  ),
  "a function that calls itself forever": inSong(
    "fn forever(count: number): number { return forever(count + 1) }\nlet never = forever(0)",
    "main.fumx:9:44 呼び出しの深さが上限（256）を超えました",
  ),
  "a list that is too long": inSong(
    "let many = range(1000000000)",
    "main.fumx:9:12 リストや文字列が長すぎます。長さの上限は 100000 です",
  ),
  "a list that doubles too often": inSong(
    "let many = [1]\nrepeat 64 { many = many + many }",
    "main.fumx:10:20 リストや文字列が長すぎます。長さの上限は 100000 です",
  ),
  "a problem of an imported function, once": among(
    {
      [MAIN]: `import { loud } from "./theory.fumx"
${HEAD}repeat 5 { ${bar("keys: C4 1/1 vel (loud(2))")} }
`,
      "theory.fumx": "fn loud(size: number): number {\n  return [size][3]\n}\n",
    },
    "theory.fumx:2:10 リストの範囲の外を引きました",
  ),
};

const SYNTAX: Readonly<Record<string, Fault>> = {
  "a word that cannot start a line": among(
    { [MAIN]: "track {{{" },
    "main.fumx:1:1 Unexpected `track`.",
  ),
  "a sign outside the language": inSong("bar { ¤ }", "main.fumx:9:7 Unexpected character `¤`."),
  "a name in capitals": inSong("track Lead audio", "main.fumx:9:7 Unexpected character `L`."),
  "a role that does not exist": inSong(
    "track lead audio role leed",
    "main.fumx:9:23 Unexpected `leed`. Words here: melody, countermelody, bass, harmony, drums, texture.",
  ),
  "a role left out at the end": among(
    {
      [MAIN]: `import { lead } from "./parts.fumx"\n${HEAD}`,
      "parts.fumx": "track lead audio role\n",
    },
    "parts.fumx:1:22 Unexpected end of file. Words here: melody, countermelody, bass, harmony, drums, texture.",
  ),
  "a misspelled word right after bar": inSong(
    "bar mete 4/4 { keys: C4 1/1 }",
    "main.fumx:9:1 Unexpected `mete`. Words here: meter, tempo, section, mark.",
  ),
  "a misspelled word later in the head of a bar": inSong(
    "bar meter 4/4 tmpo 120bpm { keys: C4 1/1 }",
    "main.fumx:9:15 Expecting token of type '{' but found `tmpo`. Words before it, in this order: meter, tempo, section, mark.",
  ),
  "a misspelled statement, where a new name may stand": inSong(
    "bbar { keys: C4 1/1 }",
    "main.fumx:9:1 Unexpected `bbar`.",
  ),
  "a dot after a value": inBar(
    "keys: C4 1/2.",
    "main.fumx:10:13 Expecting token of type '}' but found `.`.",
  ),
  "two values on a note, and nothing that follows from it": inSong(
    `bar {\nkeys: C4 1/4 1/4\n}\n${bar("keys: C4 1/1")}`,
    "main.fumx:10:14 Expecting token of type '}' but found `1/4`.",
  ),
  "nesting that is too deep": inSong(
    `let deep = ${Str.repeat(DEEP)("(")}1${Str.repeat(DEEP)(")")}`,
    "main.fumx 入れ子が深すぎて読めません",
  ),
  "an imported file that is unfinished, and nothing that follows from it": among(
    {
      [MAIN]: `import { low } from "./notes.fumx"\n${HEAD}${bar("keys: (low) 1/1")}\n`,
      "notes.fumx": "let low =\n",
    },
    "notes.fumx:1:10 Unexpected end of file.",
  ),
};

const ACCEPTED: Readonly<Record<string, Fault>> = {
  "nothing in one track that two imports reach": among({
    ...LOWS,
    [MAIN]: `import { riff } from "./riff.fumx"
import { low } from "./deep.fumx"
song "t"
riff()
bar { low: C2 1/1 }
`,
  }),
  "nothing in two loops over the same name": inSong(
    "for step in [1] { let one = step }\nfor step in [2] { let two = step }",
  ),
  "nothing in two passes over the same name in one line": inBar(
    "keys: each step in [1, 2] { C4 1/4 }, each step in [1, 2] { D4 1/4 }",
  ),
  "nothing in one name in both branches": inSong(
    "let up = true\nif up { let step = 1 } else { let step = 2 }",
  ),
  "nothing in a note of no length": inBar("keys: C4 0/1, D4 1/1"),
  "nothing in an automation past the last bar": inBar(
    "automate keys.volume -12dB -> 0dB over 2bar",
  ),
  "nothing in a note held for thousands of bars": inSong(
    `${bar("keys: C4 1/1 tie")}
${Str.repeat(DEEP)("bar { keys: C4 1/1 tie }\n")}bar { keys: C4 1/1 }`,
  ),
};

const FAULTS: Readonly<Record<string, Fault>> = {
  ...VALUES,
  ...LENGTHS,
  ...PLACES,
  ...NAMES,
  ...PROGRAMS,
  ...SYNTAX,
  ...ACCEPTED,
};

/** @hime5 fumx.read-song.refused-test.fillers */
const FILLERS = ["", "// a note", "/* over\n   two lines */"] as const;

/** @hime5 fumx.read-song.refused-test.following */
const FOLLOWING = [...FILLERS, "bar meter 3/4 tempo 90bpm { }"] as const;

const linesIn = (texts: readonly string[]): number =>
  pipe(texts, Arr.flatMap(Str.split("\n"))).length;

const placedAfter =
  (lines: number) =>
  (issue: string): string => {
    const [place, ...words] = Str.split(issue, " ");
    const [path, ...position] = Str.split(place, ":");
    const [line = FIRST_PLACE - lines, column = FIRST_PLACE] = pipe(position, Arr.map(Number));
    return `${path}:${String(line + lines)}:${String(column)} ${Arr.join(words, " ")}`;
  };

/** @hime5 fumx.read-song.refused-test.reading */
interface Reading {
  readonly fault: string;
  readonly before: readonly string[];
  readonly after: readonly string[];
}

/** @hime5 fumx.read-song.refused-test.fault-arbitrary */
const fault = constantFrom(...Rec.keys(FAULTS));

/** @hime5 fumx.read-song.refused-test.filler */
const filler = constantFrom(...FILLERS);

/** @hime5 fumx.read-song.refused-test.following-arbitrary */
const following = constantFrom(...FOLLOWING);

const readings: Arbitrary<Reading> = record({
  fault,
  before: array(filler, { maxLength: MOST_FILLERS }),
  after: array(following, { maxLength: MOST_FILLERS }),
});

const faultOf = (name: string): Fault => Option.getOrElse(Rec.get(FAULTS, name), () => among({}));

const shortPath = Str.replace(FOLDER, "");

const textsOf = ({ fault: name, before, after }: Reading): Fault["files"] =>
  pipe(
    faultOf(name).files,
    Rec.map((text, path) => {
      const ending = pipe(
        after,
        Arr.filter(() => path === MAIN),
        Arr.join("\n"),
      );
      return Arr.join([...before, `${text}${ending}`], "\n");
    }),
  );

const opensBar = Str.startsWith("bar");

const plainly = (name: string): Reading => ({ fault: name, before: [], after: [] });

const issuesOf = (source: SongSource): readonly string[] => {
  if (source.status === "valid") {
    return [];
  }
  return pipe(
    source.issues,
    Arr.map(
      ({ path, line, column, message }) =>
        `${shortPath(path)}:${String(line)}:${String(column)} ${message}`,
    ),
  );
};

oracleProperty({
  id: "fumx.read-song.refused",
  owns: ["src/read-song/read-song.ts#readSong"],
  law: {
    statement:
      "A song with a mistake is refused with one message at the place of the mistake, however many lines stand before it and whatever follows it, and a song without one is read",
    authority: "libs/fumx/skills/write-songs/SKILL.md",
    limits: "one mistake in a song, or one that shows in several places of it",
  },
  histories: {
    arbitrary: readings,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
    measured: ["lines before the mistake", "a bar after the mistake", "more than one message"],
    fixed: pipe(
      Rec.keys(FAULTS),
      Arr.map((name) => ({ name, history: plainly(name) })),
    ),
  },
  model: ({ fault: name, before }): readonly string[] => {
    const placed = placedAfter(linesIn(before));
    return pipe(faultOf(name).says, Arr.map(placed));
  },
  reached: ({ before, after }, _trace, expected: readonly string[]) =>
    pipe(
      {
        "lines before the mistake": before.length > NO_TEXT,
        "a bar after the mistake": pipe(after, Arr.some(opensBar)),
        "more than one message": expected.length > LONE_MESSAGE,
      },
      Rec.filter(Boolean),
      Rec.keys,
    ),
  driver: (reading, observe) =>
    Effect.runPromise(
      Effect.gen(function* observed() {
        const texts = textsOf(reading);
        const source = yield* readSong({
          path: faultOf(reading.fault).entry,
          read: (path) => {
            const text = Rec.get(texts, shortPath(path));
            return Effect.fromOption(text);
          },
        });
        observe("issues", issuesOf(source));
      }),
    ),
  check: (_history, observations, expected) =>
    differs(
      "issues",
      "each mistake is reported once, at its place, and nothing else is",
      observations,
      [{ checkpoint: "issues", value: expected }],
    ) ?? pass,
});

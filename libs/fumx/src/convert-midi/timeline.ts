import { Array as Arr, Option, Order, Record as Rec, pipe } from "effect";
import type { MidiData, MidiEvent } from "midi-file";

import type { From } from "#/from.ts";
import { NO_MIX, sortedByTick, summedOf } from "#/timeline/index.ts";
import type {
  Meter,
  Part,
  TempoChange,
  Text,
  Timed,
  Timeline,
  Unwritten,
} from "#/timeline/index.ts";

import { channelReadOf } from "./channel.ts";
import type { ChannelRead } from "./channel.ts";
import { handedTo } from "./lyrics.ts";
import type { Handed } from "./lyrics.ts";
import { isChannelEvent, placedOf } from "./placed.ts";
import type { Placed, PlacedEvent } from "./placed.ts";
import { isPlayableMeter } from "./playable-meter.ts";
import { textsIn, textsOf } from "./texts.ts";
import type { Texts } from "./texts.ts";
import { replacedIn, unwrittenIn } from "./unwritten.ts";

/** @hime5 fumx.midi-timeline.song-start */
const SONG_START = 0;

/** @hime5 fumx.midi-timeline.no-ticks */
const NO_TICKS = 0;

/** @hime5 fumx.midi-timeline.no-duration */
const NO_DURATION = 0;

/** @hime5 fumx.midi-timeline.all-on-grid */
const ALL_ON_GRID = 0;

/** @hime5 fumx.midi-timeline.one-tick */
const ONE_TICK = 1;

const channelEventOf: From<Placed, Option.Option<PlacedEvent>> = ({ tick, event }) => {
  if (isChannelEvent(event)) {
    return Option.some({ tick, event });
  }
  return Option.none();
};

/** @hime5 fumx.midi-timeline.track-read */
interface TrackRead {
  readonly names: readonly string[];
  readonly end: number;
  readonly offGrid: number;
  readonly channels: readonly ChannelRead[];
  readonly texts: Texts;
  readonly tempos: readonly TempoChange[];
  readonly meters: readonly Meter[];
  readonly unwritten: Unwritten;
}

const tempoOf: From<Placed, Option.Option<TempoChange>> = ({ tick, event }) => {
  if (event.type !== "setTempo" || event.microsecondsPerBeat === NO_DURATION) {
    return Option.none();
  }
  return Option.some({ tick, microseconds: event.microsecondsPerBeat, target: Option.none() });
};

const meterOf: From<Placed, Option.Option<Meter>> = ({ tick, event }) => {
  if (event.type !== "timeSignature" || !isPlayableMeter(event)) {
    return Option.none();
  }
  return Option.some({ tick, numerator: event.numerator, denominator: event.denominator });
};

const byChannel = Order.mapInput(Order.Number, (read: ChannelRead) => read.channel);

const isUsed: From<ChannelRead, boolean> = (read) =>
  Arr.isReadonlyArrayNonEmpty(read.notes) ||
  Arr.isReadonlyArrayNonEmpty(read.controls) ||
  Option.isSome(read.program);

const channelsOf =
  (end: number): From<readonly Placed[], readonly ChannelRead[]> =>
  (placed) => {
    const reads = pipe(
      placed,
      Arr.map(channelEventOf),
      Arr.getSomes,
      Arr.groupBy((item) => String(item.event.channel)),
      Rec.toEntries,
      Arr.map(channelReadOf(end)),
      Arr.filter(isUsed),
    );
    return Arr.sort(reads, byChannel);
  };

const readTrack =
  (ppq: number): From<readonly MidiEvent[], TrackRead> =>
  (events) => {
    const placed = placedOf(ppq)(events);
    const end = pipe(
      Arr.last(placed),
      Option.match({ onNone: () => SONG_START, onSome: (last) => last.tick }),
    );
    const texts = textsOf(placed);
    const channels = channelsOf(end)(placed);
    return {
      names: pipe(
        textsIn("name")({ texts }),
        Arr.map((text) => text.text),
      ),
      end,
      offGrid: Arr.countBy(placed, (item) => !item.exact),
      channels,
      texts,
      tempos: pipe(placed, Arr.map(tempoOf), Arr.getSomes),
      meters: pipe(placed, Arr.map(meterOf), Arr.getSomes),
      unwritten: summedOf([
        unwrittenIn(events),
        ...pipe(
          channels,
          Arr.map((channel) => replacedIn(channel.controls)),
        ),
      ]),
    };
  };

const partsOf = (read: TrackRead, track: number): readonly Part[] =>
  pipe(
    read.channels,
    Arr.map((channel) => ({ ...channel, track, name: Arr.head(read.names), lyrics: [] })),
  );

const withLyrics = (
  handed: Handed,
  [track, lyrics]: readonly [number, readonly Text[]],
): Handed => {
  const sung = pipe(
    { parts: handed.parts, left: lyrics },
    handedTo((part) => part.track === track),
    handedTo(() => true),
  );
  return { parts: sung.parts, left: [...handed.left, ...sung.left] };
};

const sungPartsOf: From<readonly TrackRead[], Handed> = (reads) =>
  Arr.reduce(
    pipe(
      reads,
      Arr.map((read, index) => [index, textsIn("lyric")(read)] as const),
    ),
    {
      parts: pipe(
        reads,
        Arr.flatMap((read, index) => partsOf(read, index)),
      ),
      left: [],
    },
    withLyrics,
  );

const titleOf: From<readonly TrackRead[], Option.Option<string>> = (reads) =>
  pipe(
    Arr.head(reads),
    Option.filter((read) => !Arr.isReadonlyArrayNonEmpty(read.channels)),
    Option.flatMap((read) => Arr.head(read.names)),
  );

const pointsOf: From<TrackRead, readonly Timed[]> = (read) => [
  ...textsIn("marker")(read),
  ...read.tempos,
  ...read.meters,
  ...pipe(
    read.channels,
    Arr.flatMap((channel) => channel.controls),
  ),
];

const endsOf: From<TrackRead, readonly number[]> = (read) => [
  read.end,
  ...pipe(
    pointsOf(read),
    Arr.map((point) => point.tick + ONE_TICK),
  ),
  ...pipe(
    read.channels,
    Arr.flatMap((channel) => channel.notes),
    Arr.map((note) => Math.max(note.end, note.tick + ONE_TICK)),
  ),
];

const sortedFrom =
  <Item extends Timed>(
    pick: From<TrackRead, readonly Item[]>,
  ): From<readonly TrackRead[], readonly Item[]> =>
  (reads) =>
    sortedByTick(pipe(reads, Arr.flatMap(pick)));

export const timelineOf: From<MidiData, Timeline> = (midi) => {
  const reads = pipe(midi.tracks, Arr.map(readTrack(midi.header.ticksPerBeat ?? NO_TICKS)));
  const sung = sungPartsOf(reads);
  return {
    title: titleOf(reads),
    end: Arr.reduce(pipe(reads, Arr.flatMap(endsOf)), SONG_START, (latest, tick) =>
      Math.max(latest, tick),
    ),
    offGrid: Arr.reduce(reads, ALL_ON_GRID, (total, read) => total + read.offGrid),
    unwritten: summedOf([
      ...pipe(
        reads,
        Arr.map((read) => read.unwritten),
      ),
      { lyrics: sung.left.length },
    ]),
    tempos: sortedFrom((read) => read.tempos)(reads),
    meters: sortedFrom((read) => read.meters)(reads),
    markers: sortedFrom(textsIn("marker"))(reads),
    parts: sung.parts,
    mix: NO_MIX,
  };
};

import { Array as Arr, Match, Option, Record as Rec, pipe } from "effect";

import type { From } from "#/from.ts";
import { sortedNotes } from "#/timeline/index.ts";
import type { TimelineControl, TimelineNote } from "#/timeline/index.ts";

import type { ChannelEvent, PlacedEvent } from "./placed.ts";

/** @hime5 fumx.channel.silent-velocity */
const SILENT_VELOCITY = 0;

/** @hime5 fumx.channel.no-notes */
const NO_NOTES = 0;

/** @hime5 fumx.channel.no-cents */
const NO_CENTS = 0;

/** @hime5 fumx.channel.one-note */
const ONE_NOTE = 1;

/** @hime5 fumx.channel.default-release */
const DEFAULT_RELEASE = 64;

/** @hime5 fumx.channel.default-bend-range */
const DEFAULT_BEND_RANGE = 2;

/** @hime5 fumx.channel.cents-per-semitone */
const CENTS_PER_SEMITONE = 100;

/** @hime5 fumx.channel.bend-half */
const BEND_HALF = 8192;

/** @hime5 fumx.channel.rpn-msb */
const RPN_MSB = 101;

/** @hime5 fumx.channel.rpn-lsb */
const RPN_LSB = 100;

/** @hime5 fumx.channel.data-msb */
const DATA_MSB = 6;

/** @hime5 fumx.channel.data-lsb */
const DATA_LSB = 38;

/** @hime5 fumx.channel.pitch-bend-rpn */
const PITCH_BEND_RPN = 0;

/** @hime5 fumx.channel.unset */
const UNSET = 127;

/** @hime5 fumx.channel.edge */
interface Edge {
  readonly midi: number;
  readonly on: boolean;
  readonly velocity: number;
}

/** @hime5 fumx.channel.placed-edge */
interface PlacedEdge extends Edge {
  readonly tick: number;
}

const edgeIn = Match.type<ChannelEvent>().pipe(
  Match.withReturnType<Option.Option<Edge>>(),
  Match.discriminators("type")({
    noteOn: ({ noteNumber, velocity }) =>
      Option.some({ midi: noteNumber, on: velocity > SILENT_VELOCITY, velocity }),
    noteOff: ({ noteNumber, velocity }) => Option.some({ midi: noteNumber, on: false, velocity }),
  }),
  Match.orElse(() => Option.none()),
);

const edgeOf: From<PlacedEvent, Option.Option<PlacedEdge>> = ({ tick, event }) =>
  pipe(
    edgeIn(event),
    Option.map(({ midi, on, velocity }) => ({ tick, midi, on, velocity })),
  );

const releaseOf: From<Edge, number> = (edge) => {
  if (edge.velocity === SILENT_VELOCITY) {
    return DEFAULT_RELEASE;
  }
  return edge.velocity;
};

const endingsIn: From<readonly PlacedEdge[], readonly PlacedEdge[]> = (edges) => {
  let open = NO_NOTES;
  return pipe(
    edges,
    Arr.filter((edge) => {
      if (edge.on) {
        open += ONE_NOTE;
        return false;
      }
      const ends = open > NO_NOTES;
      open = Math.max(NO_NOTES, open - ONE_NOTE);
      return ends;
    }),
  );
};

const pairedOf =
  (end: number): From<readonly PlacedEdge[], readonly TimelineNote[]> =>
  (edges) => {
    const endings = endingsIn(edges);
    return pipe(
      edges,
      Arr.filter((edge) => edge.on),
      Arr.map((started, index) => {
        const ending = Arr.get(endings, index);
        return {
          tick: started.tick,
          end: Option.match(ending, { onNone: () => end, onSome: ({ tick }) => tick }),
          midi: started.midi,
          velocity: started.velocity,
          release: Option.match(ending, { onNone: () => DEFAULT_RELEASE, onSome: releaseOf }),
        };
      }),
    );
  };

const notesOf =
  (end: number): From<readonly PlacedEvent[], readonly TimelineNote[]> =>
  (events) => {
    const notes = pipe(
      events,
      Arr.map(edgeOf),
      Arr.getSomes,
      Arr.groupBy(({ midi }) => String(midi)),
      Rec.values,
      Arr.flatMap(pairedOf(end)),
    );
    return sortedNotes(notes);
  };

/** @hime5 fumx.channel.rpn */
interface Rpn {
  readonly msb: number;
  readonly lsb: number;
  readonly semitones: number;
  readonly cents: number;
}

/** @hime5 fumx.channel.start-rpn */
const START_RPN: Rpn = { msb: UNSET, lsb: UNSET, semitones: DEFAULT_BEND_RANGE, cents: NO_CENTS };

const isBendRange: From<Rpn, boolean> = (rpn) =>
  rpn.msb === PITCH_BEND_RPN && rpn.lsb === PITCH_BEND_RPN;

type ControllerEvent = Extract<ChannelEvent, { readonly type: "controller" }>;

const rpnAfter =
  (rpn: Rpn): From<ControllerEvent, Rpn> =>
  ({ controllerType, value }) => {
    if (controllerType === RPN_MSB) {
      return { ...rpn, msb: value };
    }
    if (controllerType === RPN_LSB) {
      return { ...rpn, lsb: value };
    }
    if (isBendRange(rpn) && controllerType === DATA_MSB) {
      return { ...rpn, semitones: value };
    }
    if (isBendRange(rpn) && controllerType === DATA_LSB) {
      return { ...rpn, cents: value };
    }
    return rpn;
  };

const rpnStep = (rpn: Rpn, { event }: PlacedEvent): Rpn => {
  if (event.type !== "controller") {
    return rpn;
  }
  return rpnAfter(rpn)(event);
};

const bendRangeOf: From<Rpn, number> = ({ semitones, cents }) =>
  semitones + cents / CENTS_PER_SEMITONE;

type Control = Omit<TimelineControl, "tick">;

const controlIn = Match.type<ChannelEvent>().pipe(
  Match.withReturnType<From<Rpn, Option.Option<Control>>>(),
  Match.discriminators("type")({
    controller: (cc) => (): Option.Option<Control> =>
      Option.some({ controller: { kind: "cc", number: cc.controllerType }, value: cc.value }),
    programChange: (change) => (): Option.Option<Control> =>
      Option.some({ controller: { kind: "program" }, value: change.programNumber }),
    channelAftertouch: (pressure) => (): Option.Option<Control> =>
      Option.some({
        controller: { kind: "pressure", midi: Option.none() },
        value: pressure.amount,
      }),
    noteAftertouch: (pressure) => (): Option.Option<Control> =>
      Option.some({
        controller: { kind: "pressure", midi: Option.some(pressure.noteNumber) },
        value: pressure.amount,
      }),
    pitchBend:
      (bend) =>
      (rpn): Option.Option<Control> =>
        Option.some({
          controller: { kind: "bend" },
          value: (bend.value * bendRangeOf(rpn)) / BEND_HALF,
        }),
  }),
  Match.orElse(() => (): Option.Option<Control> => Option.none()),
);

const controlOf = (rpn: Rpn, { tick, event }: PlacedEvent): Option.Option<TimelineControl> =>
  pipe(
    controlIn(event)(rpn),
    Option.map(({ controller, value }) => ({ tick, controller, value })),
  );

const controlsOf: From<readonly PlacedEvent[], readonly TimelineControl[]> = (events) => {
  const [, controls] = Arr.mapAccum(events, START_RPN, (rpn, placed) => [
    rpnStep(rpn, placed),
    controlOf(rpn, placed),
  ]);
  return Arr.getSomes(controls);
};

/** @hime5 fumx.channel.channel-read */
export interface ChannelRead {
  readonly channel: number;
  readonly notes: readonly TimelineNote[];
  readonly controls: readonly TimelineControl[];
  readonly program: Option.Option<number>;
}

const isProgram: From<TimelineControl, boolean> = (control) =>
  control.controller.kind === "program";

const initialProgramOf: From<Omit<ChannelRead, "program">, Option.Option<TimelineControl>> = (
  read,
) =>
  pipe(
    Arr.findFirst(read.controls, isProgram),
    Option.filter((program) =>
      pipe(
        Arr.head(read.notes),
        Option.match({ onNone: () => true, onSome: (note) => program.tick <= note.tick }),
      ),
    ),
  );

export const channelReadOf =
  (end: number): From<readonly [string, readonly PlacedEvent[]], ChannelRead> =>
  ([channel, events]) => {
    const read = {
      channel: Number(channel),
      notes: notesOf(end)(events),
      controls: controlsOf(events),
    };
    const program = initialProgramOf(read);
    return {
      ...read,
      program: pipe(
        program,
        Option.map((control) => control.value),
      ),
      controls: Option.match(program, {
        onNone: () => read.controls,
        onSome: (first) =>
          pipe(
            read.controls,
            Arr.filter((control) => control !== first),
          ),
      }),
    };
  };

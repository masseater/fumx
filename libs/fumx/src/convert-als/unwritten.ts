import { Array as Arr, Number as Num, Option, Record as Rec, Schema, pipe } from "effect";

import type { From } from "#/from.ts";
import type { Unwritten } from "#/timeline/index.ts";

import type { AlsMidiTrack, LiveSet } from "./live-set.ts";
import { automationEnvelopesOf, eventsOf } from "./tempo-map.ts";

/** @hime5 fumx.als-unwritten.none */
const NONE = 0;

/** @hime5 fumx.als-unwritten.always */
const ALWAYS = 1;

/** @hime5 fumx.als-unwritten.single */
const SINGLE = 1;

/** @hime5 fumx.als-unwritten.frozen */
const FROZEN = "FreezeSequencer";

/** @hime5 fumx.als-unwritten.session */
const SESSION = "ClipSlotList";

/** @hime5 fumx.als-unwritten.arranged-names */
const ARRANGED: Readonly<Record<string, string>> = {
  AudioClip: "audioClip",
  ClipEnvelope: "clipEnvelope",
  PerNoteEventList: "noteExpression",
};

/** @hime5 fumx.als-unwritten.session-names */
const IN_SESSION: Readonly<Record<string, string>> = {
  AudioClip: "sessionClip",
  MidiClip: "sessionClip",
};

const isElement = Schema.is(Schema.Record(Schema.String, Schema.Unknown));

/** @hime5 fumx.als-unwritten.visit */
interface Visit {
  readonly node: unknown;
  readonly names: Readonly<Record<string, string>>;
}

/** @hime5 fumx.als-unwritten.child */
interface Child extends Visit {
  readonly element: string;
}

const childrenOf: From<Visit, readonly Child[]> = ({ node, names }) => {
  if (!isElement(node)) {
    return [];
  }
  return pipe(
    Rec.toEntries(node),
    Arr.filter(([element]) => element !== FROZEN),
    Arr.flatMap(([element, nested]) =>
      pipe(
        Arr.ensure(nested),
        Arr.map((child) => ({ element, node: child, names })),
      ),
    ),
  );
};

const below: From<Child, Visit> = ({ element, node, names }) => {
  if (element === SESSION) {
    return { node, names: IN_SESSION };
  }
  return { node, names };
};

export const unreadElementsOf: From<unknown, Unwritten> = (root) => {
  const found: string[] = [];
  const waiting: Visit[] = [{ node: root, names: ARRANGED }];
  for (const visit of waiting) {
    for (const child of childrenOf(visit)) {
      found.push(...Option.toArray(Rec.get(child.names, child.element)));
      waiting.push(below(child));
    }
  }
  return pipe(
    found,
    Arr.groupBy((name) => name),
    Rec.map((same) => same.length),
  );
};

const writtenTargetsOf: From<AlsMidiTrack, ReadonlySet<number>> = (track) => {
  const parameters = pipe(
    Option.toArray(Option.fromUndefinedOr(track.DeviceChain.Mixer)),
    Arr.flatMap((mixer) => [mixer.Volume, mixer.Pan]),
  );
  return new Set(
    pipe(
      parameters,
      Arr.flatMap((parameter) =>
        Option.toArray(Option.fromUndefinedOr(parameter.AutomationTarget)),
      ),
      Arr.map((target) => target.Id),
    ),
  );
};

const automationIn: From<AlsMidiTrack, number> = (track) => {
  const written = writtenTargetsOf(track);
  return Arr.countBy(
    automationEnvelopesOf(track),
    ({ EnvelopeTarget, Automation }) =>
      eventsOf(Automation.Events).length > SINGLE && !written.has(EnvelopeTarget.PointeeId.Value),
  );
};

export const unwrittenIn: From<LiveSet, Unwritten> = (liveSet) => {
  const tracks = liveSet.Tracks.MidiTrack ?? [];
  const notes = pipe(
    tracks,
    Arr.flatMap(
      (track) =>
        track.DeviceChain.MainSequencer.ClipTimeable.ArrangerAutomation.Events.MidiClip ?? [],
    ),
    Arr.flatMap((clip) => clip.Notes.KeyTracks.KeyTrack ?? []),
    Arr.flatMap((keyTrack) => keyTrack.Notes.MidiNoteEvent ?? []),
  );
  return {
    automation: Num.sumAll(pipe(tracks, Arr.map(automationIn))),
    noteProbability: Arr.countBy(notes, (note) => (note.Probability ?? ALWAYS) < ALWAYS),
    velocityDeviation: Arr.countBy(notes, (note) => (note.VelocityDeviation ?? NONE) !== NONE),
  };
};

import { Array as Arr, Number as Num, Option, pipe } from "effect";

import type { From } from "#/from.ts";
import type { Unwritten } from "#/timeline/index.ts";

import type { AlsMidiTrack, LiveSet } from "./live-set.ts";
import { automationEnvelopesOf, eventsOf } from "./tempo-map.ts";

/** @hime5 fumx.als-unwritten.no-deviation */
const NO_DEVIATION = 0;

/** @hime5 fumx.als-unwritten.always */
const ALWAYS = 1;

/** @hime5 fumx.als-unwritten.resting-points */
const RESTING_POINTS = 1;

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
      eventsOf(Automation.Events).length > RESTING_POINTS &&
      !written.has(EnvelopeTarget.PointeeId.Value),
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
    velocityDeviation: Arr.countBy(
      notes,
      (note) => (note.VelocityDeviation ?? NO_DEVIATION) !== NO_DEVIATION,
    ),
  };
};

import { expect, it } from "@effect/vitest";

import { unreadElementsOf } from "./unwritten.ts";

it("counts the clips and expression that have no place in a song", () => {
  const set = {
    AudioTrack: {
      Events: { AudioClip: [{ Name: "a" }, { Name: "b" }] },
      FreezeSequencer: { AudioClip: { Name: "frozen copy" } },
    },
    MidiTrack: [
      { ClipSlotList: { ClipSlot: [{ MidiClip: { Name: "c" } }, { AudioClip: { Name: "d" } }] } },
      { Events: { MidiClip: { Envelopes: { ClipEnvelope: { Id: 1 } } } } },
    ],
  };

  expect(unreadElementsOf(set)).toStrictEqual({ audioClip: 2, sessionClip: 2, clipEnvelope: 1 });
});

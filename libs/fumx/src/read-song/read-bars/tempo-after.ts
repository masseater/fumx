import { Option } from "effect";

import type { From } from "#/read-song/problem.ts";
import type { Tempo } from "#/song/index.ts";

/** @hime5 fumx.tempo-after.last-bar */
const LAST_BAR = 1;

export const tempoAfter: From<Tempo, Tempo> = (tempo) =>
  Option.match(tempo.ramp, {
    onNone: () => tempo,
    onSome: (ramp): Tempo => {
      if (ramp.bars <= LAST_BAR) {
        return { bpm: ramp.bpm, ramp: Option.none() };
      }
      return {
        bpm: tempo.bpm + (ramp.bpm - tempo.bpm) / ramp.bars,
        ramp: Option.some({ bpm: ramp.bpm, bars: ramp.bars - LAST_BAR }),
      };
    },
  });

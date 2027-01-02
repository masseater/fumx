import type { From } from "#/from.ts";
import { TICKS_PER_WHOLE } from "#/ticks.ts";

/** @hime5 fumx.playable-meter.no-beats */
const NO_BEATS = 0;

/** @hime5 fumx.playable-meter.signature */
interface Signature {
  readonly numerator: number;
  readonly denominator: number;
}

export const isPlayableMeter: From<Signature, boolean> = ({ numerator, denominator }) =>
  numerator > NO_BEATS && denominator > NO_BEATS && Number.isInteger(TICKS_PER_WHOLE / denominator);

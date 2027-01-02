import { Array as Arr, String as Str, pipe } from "effect";
import { Midi } from "tonal";

import type { From } from "#/from.ts";
import { fractionOf } from "#/ticks.ts";

/** @hime5 fumx.cells.no-length */
const NO_LENGTH = 0;

/** @hime5 fumx.cells.full-velocity */
const FULL = 127;

/** @hime5 fumx.cells.share-decimals */
const SHARE_DECIMALS = 3;

/** @hime5 fumx.cells.semitone-decimals */
const SEMITONE_DECIMALS = 12;

/** @hime5 fumx.cells.cell */
export interface Cell {
  readonly head: string;
  readonly attributes: readonly string[];
  readonly length: number;
}

export const durationText: From<number, string> = (length) => {
  if (length === NO_LENGTH) {
    return "0/1";
  }
  return fractionOf(length);
};

const restCell: From<number, Cell> = (length) => ({ head: "rest", attributes: [], length });

export const restsOf: From<number, readonly Cell[]> = (length) => {
  if (length > NO_LENGTH) {
    return [restCell(length)];
  }
  return [];
};

const cellText: From<Cell, string> = (cell) =>
  Arr.join([cell.head, durationText(cell.length), ...cell.attributes], " ");

export const cellsText: From<readonly Cell[], string> = (cells) =>
  pipe(cells, Arr.map(cellText), Arr.join(", "));

export const quoted: From<string, string> = (text) =>
  `"${pipe(
    text,
    Str.replaceAll("\\", String.raw`\\`),
    Str.replaceAll('"', String.raw`\"`),
    Str.replaceAll("\n", String.raw`\n`),
    Str.replaceAll("\r", String.raw`\r`),
    Str.replaceAll("\t", String.raw`\t`),
  )}"`;

export const shareText: From<number, string> = (value) =>
  String(Number((value / FULL).toFixed(SHARE_DECIMALS)));

export const writtenValueOf: From<number, number> = (value) =>
  Number(value.toFixed(SEMITONE_DECIMALS));

export const semitoneText: From<number, string> = (value) => {
  const text = String(writtenValueOf(value));
  if (value > NO_LENGTH) {
    return `+${text}st`;
  }
  return `${text}st`;
};

export const pitchText: From<number, string> = (midi) =>
  Midi.midiToNoteName(midi, { sharps: true });

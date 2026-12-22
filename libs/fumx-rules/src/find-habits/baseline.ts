import BACH_CHORALES from "#/check-style/data/bach-chorales.json" with { type: "json" };
import type { StyleTable } from "#/style-table.ts";

/** @hime5 fumx-rules.habits.bach-table */
export const BACH_TABLE: StyleTable = BACH_CHORALES;

export const bachTable = (): typeof BACH_TABLE => BACH_TABLE;

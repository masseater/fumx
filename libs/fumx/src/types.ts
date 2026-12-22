import type { defineLinter } from "@r_masseater/vpa-lintframe";
import type { Effect } from "effect";

import type { Sounding } from "#/analyze-song/index.ts";
import type { Song } from "#/song/index.ts";

import type { OwnSchema } from "./own-schema.ts";

type RuleMeta = Parameters<ReturnType<typeof defineLinter>["defineRule"]>[0];

export type RuleOptions = Effect.Success<
  ReturnType<ReturnType<typeof defineLinter>["resolve"]>
>[number]["options"];

/** @hime5 fumx.types.report */
export interface Report {
  readonly message: string;
  readonly line: number;
  readonly column?: number;
  readonly detail?: string;
}

/** @hime5 fumx.types.rule-context */
export interface RuleContext {
  readonly filename: string;
  readonly song: Song;
  readonly soundings: readonly Sounding[];
  readonly options: RuleOptions;
  readonly report: (report: Report) => void;
}

/** @hime5 fumx.types.rule */
export interface Rule extends RuleMeta {
  readonly check: (context: RuleContext) => void;
}

type Frame = ReturnType<typeof defineLinter<Rule, typeof OwnSchema.fields>>;

export type Plugin = ReturnType<Frame["definePlugin"]>;

export type FumxSettings = Frame["settings"]["Type"];

/** @hime5 fumx.types.diagnostic */
export interface Diagnostic {
  readonly path: string;
  readonly line: number;
  readonly column?: number;
  readonly rule: string;
  readonly message: string;
  readonly detail?: string;
}

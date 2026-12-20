import type {
  LintSettings,
  Plugin as FramePlugin,
  RuleMeta,
  RuleOptions,
} from "@r_masseater/vpa-lintframe";

import type { Sounding } from "#/analyze-song/index.ts";
import type { Song } from "#/song/index.ts";

export type { RuleEntry, RuleOptions } from "@r_masseater/vpa-lintframe";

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

/** @hime5 fumx.types.plugin */
export type Plugin = FramePlugin<Rule>;

/** @hime5 fumx.types.own */
export type Own = unknown;

/** @hime5 fumx.types.settings */
export type FumxSettings = LintSettings<Rule, Own>;

/** @hime5 fumx.types.diagnostic */
export interface Diagnostic {
  readonly path: string;
  readonly line: number;
  readonly column?: number;
  readonly rule: string;
  readonly message: string;
  readonly detail?: string;
}

import type { defineLinter } from "@r_masseater/vpa-lintframe";
import type { Schema } from "effect";

import type { Sounding } from "#/analyze-song/index.ts";
import type { Song } from "#/song/index.ts";

import type { OwnSchema } from "./own-schema.ts";

type RuleMeta = Parameters<ReturnType<typeof defineLinter>["defineRule"]>[0];

type OptionFields = NonNullable<RuleMeta["options"]>["fields"];

/** @hime5 fumx.types.report */
export interface Report {
  readonly message: string;
  readonly line: number;
  readonly column?: number;
  readonly detail?: string;
}

export interface RuleContext<Options> {
  readonly filename: string;
  readonly song: Song;
  readonly soundings: readonly Sounding[];
  readonly options: Options;
  readonly report: (report: Report) => void;
}

/** @hime5 fumx.types.rule */
export interface Rule extends RuleMeta {
  readonly check: (context: RuleContext<never>) => void;
}

export interface WrittenRule<Own extends OptionFields> extends RuleMeta {
  readonly options?: Schema.Struct<Own>;
  readonly check: (context: RuleContext<Schema.Struct.Type<Own>>) => void;
}

/** @hime5 fumx.types.define-rule */
export type DefineRule = <Own extends OptionFields>(rule: WrittenRule<Own>) => Rule;

type Frame = ReturnType<typeof defineLinter<Rule, typeof OwnSchema.fields>>;

export type Plugin = ReturnType<Frame["definePlugin"]>;

export type FumxSettings = Frame["settings"]["Type"];

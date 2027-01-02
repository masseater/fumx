import type { definePlugin, fumx } from "@r_masseater/fumx";

export type Plugin = ReturnType<typeof definePlugin>;

export type FumxSettings = ReturnType<typeof fumx>["settings"]["Type"];

export type RuleEntry = NonNullable<FumxSettings["rules"]>[string];

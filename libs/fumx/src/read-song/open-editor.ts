import { Effect } from "effect";

/** @hime5 fumx.open-editor.editor */
export const editorOnDemand = Effect.promise(() => import("./edit-songs/index.ts"));

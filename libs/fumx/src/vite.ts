import type { Plugin } from "vite-plus";

import { songFormat } from "./song-format.ts";

/** @hime5 fumx.vite.fumx */
export const fumx: () => Plugin = songFormat.vite;

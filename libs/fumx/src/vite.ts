import type { Plugin } from "vite-plus";

import { songFormat } from "./song-format.ts";

export const fumx: () => Plugin = songFormat.vite;

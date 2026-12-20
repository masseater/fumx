import { contentImport } from "@r_masseater/node-repo/mapped-import/vite";
import type { Plugin } from "vite-plus";

import { fumxContent } from "./content.ts";

export const fumx = (): Plugin => contentImport(fumxContent);

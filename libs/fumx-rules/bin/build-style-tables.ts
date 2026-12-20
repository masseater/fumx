import { enableCompileCache } from "node:module";

enableCompileCache();

const { runMain } = await import("@r_masseater/node-repo/node-main");
const { writeStyleTables } = await import("#/build-style-table/index.ts");

/** @hime5 fumx-rules.build-style-tables.output */
const output = new URL("../src/check-style/data", import.meta.url).pathname;
runMain("build-style-tables")(writeStyleTables(output));

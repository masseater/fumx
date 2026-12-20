import manifest from "@r_masseater/fumx/package.json" with { type: "json" };
import { runMain } from "@r_masseater/node-repo/node-main";
import { checksFailed, summaryOf } from "@r_masseater/vpa";
import { checkTool, renderFindings } from "@r_masseater/vpa/run";
import { Array as Arr, Console, Effect, Path, String as Str, pipe } from "effect";
import { Argument, Command } from "effect/cli";

import { convertCommand } from "./convert-command.ts";
import { fumx } from "./fumx.ts";
import { languageServerCommand } from "./language-server.ts";
import { reportCommand } from "./song-report-command.ts";

/** @hime5 fumx.cli.root-command */
const command = Command.make(
  "fumx",
  {
    given: Argument.String("pathspec").pipe(
      Argument.withDescription(
        "Git pathspecs of the songs to lint, in place of the configured ones",
      ),
      Argument.variadic(),
    ),
  },
  ({ given }) =>
    Effect.gen(function* lintSongs() {
      const root = (yield* Path.Path).resolve(".");
      const outcome = yield* checkTool(fumx, root, given);
      const text = yield* renderFindings(root, outcome.findings);
      const output = pipe(
        [text, summaryOf("fumx", outcome)],
        Arr.filter(Str.isNonEmpty),
        Arr.join("\n\n"),
      );
      return yield* Arr.match(outcome.findings, {
        onEmpty: () => Console.log(output),
        onNonEmpty: () => Effect.fail(checksFailed(output)),
      });
    }),
).pipe(
  Command.withDescription(manifest.description),
  Command.withSubcommands([reportCommand, convertCommand, languageServerCommand]),
);

/** @internal */
export const runCli = (): void => {
  command.pipe(Command.run({ version: manifest.version }), runMain("fumx"));
};

import { toolFailed } from "@r_masseater/vpa";
import { Effect, Schema } from "effect";
import { Command, Flag } from "effect/cli";

const taggedError = Schema.TaggedError;

class MissingTransport extends taggedError<MissingTransport, { readonly brand: unique symbol }>()(
  "MissingTransport",
  { message: Schema.String },
) {}

/** @hime5 fumx.language-server.serve */
const serve = Effect.promise(() => import("./start-server.ts")).pipe(
  Effect.flatMap(({ startServer }) => startServer),
  Effect.andThen(Effect.never),
);

/**
 * @hime5 fumx.language-server.command
 * @internal
 */
export const languageServerCommand = Command.make(
  "language-server",
  {
    stdio: Flag.Boolean("stdio").pipe(
      Flag.withDescription("Speak the Language Server Protocol over standard input and output"),
      Flag.withDefault(false),
    ),
    clientProcessId: Flag.Int("clientProcessId").pipe(
      Flag.withDescription("The editor's process id, which the editor passes on its own"),
      Flag.optional,
    ),
  },
  ({ stdio }) => {
    if (!stdio) {
      return Effect.fail(
        MissingTransport.make({ message: "start it with --stdio, the way an editor does" }),
      ).pipe(Effect.mapError(toolFailed("fumx")));
    }
    return serve;
  },
).pipe(
  Command.withDescription("Serves the .fumx language to an editor over standard input and output"),
);

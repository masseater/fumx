import { toolFailed } from "@r_masseater/vpa";
import { Console, Effect, FileSystem, Option, Path, Schema, String as Str } from "effect";
import { Argument, Command, Flag } from "effect/cli";

import { refuseLoss } from "./refuse-loss.ts";

/** @hime5 fumx.convert-command.indent */
const INDENT = 2;

const taggedError = Schema.TaggedError;

class Mismatch extends taggedError<Mismatch, { readonly brand: unique symbol }>()(
  "Mismatch",
  { message: Schema.String },
  { identifier: "Mismatch" },
) {}

const encodeSummary = Schema.encodeUnknownEffect(
  Schema.fromJsonString(Schema.Unknown, { space: INDENT }),
);

/** @hime5 fumx.convert-command.source */
interface Source {
  readonly bytes: Uint8Array;
  readonly title: string;
  readonly path: string;
}

/** @hime5 fumx.convert-command.live-set-extension */
const LIVE_SET = ".als";

const convertSource = Effect.fn(function* convertSource(input: string, source: Source) {
  if (Str.endsWith(LIVE_SET)(Str.toLowerCase(input))) {
    const { convertLiveSetFile } = yield* Effect.promise(() => import("./als-to-fumx.ts"));
    return { converted: yield* convertLiveSetFile(source), from: "Live Set" };
  }
  const { convertMidiFile } = yield* Effect.promise(() => import("./midi-to-fumx.ts"));
  return { converted: yield* convertMidiFile(source), from: "MIDI file" };
});

/** @hime5 fumx.convert-command.request */
interface Request {
  readonly file: string;
  readonly out: Option.Option<string>;
  readonly force: boolean;
}

const convertFile = Effect.fn(function* convertFile({ file, out, force }: Request) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const input = path.resolve(file);
  const parsed = path.parse(input);
  const target = Option.match(out, {
    onNone: () => path.join(parsed.dir, `${parsed.name}.fumx`),
    onSome: (given) => path.resolve(given),
  });
  const bytes = yield* fileSystem.readFile(input);
  const { converted, from } = yield* convertSource(input, {
    bytes,
    title: parsed.name,
    path: target,
  });
  yield* refuseLoss(target, converted.text).pipe(Effect.when(Effect.succeed(!force)));
  yield* fileSystem.writeFileString(target, converted.text);
  return {
    from,
    summary: {
      output: target,
      comparison: converted.comparison,
      adjustments: converted.adjustments,
    },
  };
});

/**
 * @hime5 fumx.convert-command.command
 * @internal
 */
export const convertCommand = Command.make(
  "convert",
  {
    file: Argument.String("file").pipe(
      Argument.withDescription(
        "A Standard MIDI File (.mid) or an Ableton Live Set (.als); writes it as .fumx, reads it back and fails if any event differs",
      ),
    ),
    out: Flag.String("out").pipe(
      Flag.withDescription(
        "Where to write the .fumx file; defaults to the input's name with .fumx",
      ),
      Flag.optional,
    ),
    force: Flag.Boolean("force").pipe(
      Flag.withDescription("Replace a .fumx file that is already there with other content"),
      Flag.withDefault(false),
    ),
  },
  (request) =>
    convertFile(request).pipe(
      Effect.tap(({ summary }) => Effect.flatMap(encodeSummary(summary), Console.log)),
      Effect.filterOrFail(
        ({ summary }) => summary.comparison.matches,
        ({ from }) =>
          Mismatch.make({
            message: `The written .fumx does not reproduce every event of the ${from}`,
          }),
      ),
      Effect.asVoid,
      Effect.mapError(toolFailed("fumx")),
    ),
).pipe(
  Command.withDescription(
    "Converts a MIDI file or an Ableton Live Set to .fumx and checks the result against the original",
  ),
);

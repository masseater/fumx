import { Array as Arr, Option, Record as Rec, Schema, pipe } from "effect";

import type { From } from "#/from.ts";
import type { Unwritten } from "#/timeline/index.ts";

/** @hime5 fumx.unread-elements.frozen */
const FROZEN = "FreezeSequencer";

/** @hime5 fumx.unread-elements.session */
const SESSION = "ClipSlotList";

/** @hime5 fumx.unread-elements.arranged-names */
const ARRANGED: Readonly<Record<string, string>> = {
  AudioClip: "audioClip",
  ClipEnvelope: "clipEnvelope",
  PerNoteEventList: "noteExpression",
};

/** @hime5 fumx.unread-elements.session-names */
const IN_SESSION: Readonly<Record<string, string>> = {
  AudioClip: "sessionClip",
  MidiClip: "sessionClip",
};

const isElement = Schema.is(Schema.Record(Schema.String, Schema.Unknown));

/** @hime5 fumx.unread-elements.visit */
interface Visit {
  readonly node: unknown;
  readonly names: Readonly<Record<string, string>>;
}

/** @hime5 fumx.unread-elements.child */
interface Child extends Visit {
  readonly element: string;
}

const childrenOf: From<Visit, readonly Child[]> = ({ node, names }) => {
  if (!isElement(node)) {
    return [];
  }
  return pipe(
    Rec.toEntries(node),
    Arr.filter(([element]) => element !== FROZEN),
    Arr.flatMap(([element, nested]) =>
      pipe(
        Arr.ensure(nested),
        Arr.map((child) => ({ element, node: child, names })),
      ),
    ),
  );
};

const below: From<Child, Visit> = ({ element, node, names }) => {
  if (element === SESSION) {
    return { node, names: IN_SESSION };
  }
  return { node, names };
};

export const unreadElementsOf: From<unknown, Unwritten> = (root) => {
  const found: string[] = [];
  const waiting: Visit[] = [{ node: root, names: ARRANGED }];
  for (const visit of waiting) {
    for (const child of childrenOf(visit)) {
      found.push(...Option.toArray(Rec.get(child.names, child.element)));
      waiting.push(below(child));
    }
  }
  return pipe(
    found,
    Arr.groupBy((name) => name),
    Rec.map((same) => same.length),
  );
};

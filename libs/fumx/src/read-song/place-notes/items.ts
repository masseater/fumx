import type { Option } from "effect";
import type { AstNode } from "langium";

import type { Edit, Hit, Note, Slice } from "#/song/index.ts";

import type { SourcePosition } from "./source.ts";

/** @hime5 fumx.items.line-kind */
export type LineKind =
  | {
      readonly kind: "kit";
      readonly voices: Option.Option<readonly string[]>;
      readonly kit: string;
    }
  | { readonly kind: "instrument" }
  | { readonly kind: "audio" }
  | { readonly kind: "master" };

/** @hime5 fumx.items.placed */
export interface Placed {
  readonly offset: number;
  readonly length: number;
  readonly nudgeMilliseconds: number;
  readonly nudgeSeconds: number;
}

/** @hime5 fumx.items.note-fields */
export type NoteFields = Pick<
  Note,
  "velocity" | "releaseVelocity" | "gate" | "articulation" | "lyric" | "bend" | "params" | "args"
> & { readonly tie: Option.Option<AstNode> };

/** @hime5 fumx.read-song.items.placed-at */
type PlacedAt = Placed & SourcePosition;

/** @hime5 fumx.items.note-item */
export type NoteItem = PlacedAt &
  NoteFields &
  Pick<Note, "midi" | "cents" | "spelling"> & { readonly kind: "note" };

/** @hime5 fumx.items.line-item */
export type LineItem =
  | NoteItem
  | (PlacedAt &
      Pick<Hit, "voice" | "velocity" | "releaseVelocity" | "bend" | "params" | "args"> & {
        readonly kind: "hit";
        readonly tie: Option.Option<AstNode>;
      })
  | (PlacedAt &
      Pick<Slice, "sample" | "index" | "velocity" | "params"> & { readonly kind: "slice" })
  | (PlacedAt & Pick<Edit, "edit" | "every" | "fadeMilliseconds"> & { readonly kind: "edit" });

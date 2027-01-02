import type { LangiumDocument } from "langium";
import type { Diagnostic } from "vscode-languageserver";

import type { From } from "./problem.ts";

/** @hime5 fumx.issue.opening-place */
const OPENING_PLACE = 1;

/** @hime5 fumx.issue.source-issue */
export interface SourceIssue {
  readonly path: string;
  readonly line: number;
  readonly column: number;
  readonly start: number;
  readonly end: number;
  readonly message: string;
}

/** @hime5 fumx.issue.ranged */
interface Ranged {
  readonly document: LangiumDocument;
  readonly range: Diagnostic["range"];
  readonly message: string;
}

export const issueIn: From<Ranged, SourceIssue> = ({ document, range, message }) => ({
  path: document.uri.fsPath,
  line: range.start.line + OPENING_PLACE,
  column: range.start.character + OPENING_PLACE,
  start: document.textDocument.offsetAt(range.start),
  end: document.textDocument.offsetAt(range.end),
  message,
});

export const issueAtTop: From<Pick<SourceIssue, "path" | "message">, SourceIssue> = (what) => ({
  ...what,
  line: OPENING_PLACE,
  column: OPENING_PLACE,
  start: 0,
  end: 0,
});

export const issueText: From<SourceIssue, string> = ({ path, line, column, message }) =>
  `${path}:${String(line)}:${String(column)} ${message}`;

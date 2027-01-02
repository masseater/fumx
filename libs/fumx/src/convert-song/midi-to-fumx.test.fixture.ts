/** @hime5 fumx.midi-to-fumx-fixture.voices */
export const VOICES: Readonly<Record<string, string>> = {
  "0": "note-0",
  "36": "bass-drum-1",
  "38": "acoustic-snare",
  "60": "hi-bongo",
  "127": "note-127",
};

/** @hime5 fumx.midi-to-fumx-fixture.programs */
export const PROGRAMS: Readonly<Record<string, string>> = {
  "0": "acoustic-grand-piano",
  "19": "church-organ",
  "48": "string-ensemble-1",
};

/** @hime5 fumx.midi-to-fumx-fixture.words */
export interface Words {
  readonly written: string;
  readonly read: string;
}

/** @hime5 fumx.midi-to-fumx-fixture.label */
export interface Label extends Words {
  readonly slug: string;
  readonly isUsable: boolean;
}

export const LABELS: readonly Label[] = [
  { written: "Grand Piano", read: "Grand Piano", slug: "grand-piano", isUsable: true },
  { written: "x8 lead", read: "x8 lead", slug: "x8-lead", isUsable: true },
  { written: "caf\u{E9} 1", read: "caf\u{E9} 1", slug: "cafe-1", isUsable: true },
  { written: "Mute", read: "Mute", slug: "mute", isUsable: false },
  { written: "\u{E3}\u{81}\u{8B}", read: "\u{304B}", slug: "", isUsable: false },
  { written: "\u{82}\u{A9}", read: "\u{304B}", slug: "", isUsable: false },
];

export const WORDS: readonly Words[] = [
  { written: "la", read: "la" },
  { written: "", read: "" },
  { written: 'Odd "meter" \\', read: 'Odd "meter" \\' },
  { written: "two\r\nlines\tof {}", read: "two\r\nlines\tof {}" },
  { written: "end\0", read: "end" },
  { written: "\u{E3}\u{81}\u{8B}", read: "\u{304B}" },
  { written: "\u{82}\u{A9}", read: "\u{304B}" },
];

/** @hime5 fumx.midi-to-fumx-fixture.places */
export const PLACES: Readonly<Record<string, number>> = {
  start: 0,
  third: 4,
  half: 6,
  beat: 12,
  offbeat: 18,
  second: 24,
  bar: 48,
  later: 54,
  end: 96,
};

/** @hime5 fumx-rules.test.skill-tasks.follow-song-style.expected */
export const EXPECTED: readonly string[] = [
  "dusk/fix IV → V is a habit dusk is fixing [fewer cadences]",
  "dusk/suggest V → VIm would fit dusk here [deceptive turns]",
];

/** @hime5 fumx-rules.test.skill-tasks.follow-song-style.habits */
export const HABITS = [
  {
    habit: { type: "chord", context: "I", next: "IV" },
    kind: "keep",
    aim: "softer turns",
  },
  {
    habit: { type: "chord", context: "IV", next: "V" },
    kind: "fix",
    aim: "fewer cadences",
  },
  {
    habit: { type: "chord", context: "V", next: "VIm" },
    kind: "suggest",
    aim: "deceptive turns",
  },
] as const;

// V6.6b (P308, v6.6bimplementation D-678, §13): the names of the six caption
// styles of the finished look, and one line each, as the Style tab's cards
// show them. Named by us; approved or renamed at CP 2. A build without the
// `finished_look` flag shows none of them (`ui/components/style-cards.ts`).

export const lookCopy = {
  // V6.6b (P313, F-2, §13): the Style tab's switch, under the cards, with the flag only.
  progressBar: { label: "Progress bar", hint: "A thin line that fills as the short plays." },
  styles: {
    punch: { name: "Punch", line: "Heavy and loud: capitals, three words at a time, each popping as it is said." },
    solo: { name: "Solo", line: "One word at a time: big, glowing, swapped on the beat." },
    comic: { name: "Comic", line: "Playful and bold: comic capitals that slam in, three at a time." },
    editorial: { name: "Editorial", line: "Calm and refined: the keyword in an italic serif." },
    neon: { name: "Neon", line: "Bright and electric: words that glow in colour as they rise in." },
    type: { name: "Type", line: "Typed on: each word arrives letter by letter as it is said." },
    // V6.6b (P311h, D-701): the eleventh style, offered as the six are.
    silk: { name: "Silk", line: "Soft and elegant: thin capitals stacked a word a line, the key word in script." },
  },
} as const;

/**
 * V6.6b (Entry 303, known issue 1): the Visuals panel's line about the AI plan
 * asked for again after a clip opened on the built-in plan, and the reasons
 * "Regenerate plan" gives with the finished look. The founder chose the
 * behaviour (N1-Q2, N1-Q3, 2026-12-13); the words are drafts.
 */
export const latePlanCopy = {
  trying: "The AI plan didn't load yet. Trying again…",
  failed: "The AI plan didn't load.",
  tryAgain: "Try again",
  ready: "AI plan ready.",
  offered: "AI plan ready. Your edits are kept until you use it.",
  use: "Use the AI plan",
  regenerateTimeout: "Couldn't make a new plan: it took too long. Your edit is unchanged.",
  regenerateBusy: (seconds: number): string =>
    `Couldn't make a new plan: too many requests in a minute. Try again in ${String(seconds)} s. Your edit is unchanged.`,
} as const;

/**
 * V6.6b (QT21, known issue 3): the export's second choice, for a Creator, with
 * the finished look (the founder's Q6, 2026-12-12: inside Export, not
 * remembered; 1080p stays the main button).
 */
export const fasterCopy = {
  button: "Faster: 720p",
} as const;

/**
 * V6.6b (QT30, known issue 4): an AV1 or VP9 clip converted to H.264 in the
 * browser before it is used, with the finished look (the founder's decision C
 * and Q1, 2026-12-12: MP4 and MOV; WebM stays refused). The refusal's words
 * are the founder's (N2-Q1, 2026-12-13: name yt-dlp).
 */
export const convertCopy = {
  converting: (percent: number): string => `Converting your video so Offcut can edit it… ${String(percent)}%`,
  left: (seconds: number): string =>
    seconds < 60 ? "Less than a minute left." : `About ${String(Math.round(seconds / 60))} min left.`,
  unconvertible: (codec: "AV1" | "VP9") => ({
    title: `This video is ${codec}`,
    body: `This video is ${codec}, common in YouTube downloads. Your browser can't convert it.`,
    action: 'Download it as H.264 (for example yt-dlp -S "vcodec:h264,acodec:aac" <link>) and drop it again.',
  }),
} as const;

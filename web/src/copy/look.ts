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

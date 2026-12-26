// App (docs/app §12): the words only a phone's own screens say. What a reused screen says differently on a phone is in
// `phone-overlay.ts`. No word of §12.5's list, and no price (AP-1). The founder reads them all at CP B.

export const phoneWords = {
  sheet: {
    larger: "Show more of this panel",
    smaller: "Show more of the video",
  },
  /** §12.3c. */
  ask: {
    startOver: {
      title: "Start over?",
      body: "Your edits to this video are removed.",
      yes: "Start over",
      no: "Keep editing",
    },
    stopExport: {
      title: "Stop the export?",
      body: "The export starts from the beginning next time.",
      yes: "Stop",
      no: "Keep going",
    },
    newPlan: {
      title: "Make a new plan?",
      body: "The AI's choices are replaced. Your caption edits stay.",
      yes: "Make a new plan",
      no: "Cancel",
    },
    lastExport: {
      title: "This is your last free export this month",
      body: "They come back on the 1st.",
      yes: "Export it",
      no: "Not now",
    },
  },
} as const;

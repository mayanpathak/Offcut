// V6.7 (v6.7implementation §12): the sound's words. P344b writes the
// export's; P351 adds the rest of §12 (the Enhance panel's rows, the track
// list, the states, "What we changed") and the Vitest that holds them.

export const soundCopy = {
  export: {
    /** The export's stage before rendering, while the track and the sounds are got (D-759). */
    gettingMusic: "Getting the music…",
    /** A short with sound that went out with the voice alone (D-772). */
    voiceAlone: "The music could not be added; the short was exported with the voice alone.",
  },
} as const;

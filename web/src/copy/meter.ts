// V6.9 (D-917): the meter's words. They are apart from the flag's words: the
// meter can be on while `shorts_control` is off, so this file is loaded then too.

/** The month's hours of video do not hold this video (plan §12; no number, AB-14). */
export const audioQuotaCard = {
  title: "This video does not fit in this month's hours of video",
  body: "They start again on the 1st.",
  action: "",
} as const;

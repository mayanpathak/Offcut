// App (docs/app §12.5, P493): the words that belong to a computer and never stand on a phone screen. Read by the test of
// the copy (`phone-banned.test.ts`) and by the scan of the drawn screens (`tests-e2e/helpers/phone.ts`); no page loads it.
// "tab" alone is right on a phone (the Style tab), and so is "download" (D-1036).

export const PHONE_BANNED = [
  "drop", "drops", "dropped", "dropping", "click", "clicks", "clicked", "clicking", "press", "pressed", "pressing", "computer", "computers",
  "browser", "browsers", "this tab", "tabs", "keyboard", "shortcut", "shortcuts", "reload", "reloaded", "editor window", "windows", "macos",
  "chrome or edge",
] as const;

/** The one section that keeps its words: it is about a program on the person's computer (docs/app §6.9). */
export const KEEPS_ITS_WORDS = "YouTube links";

// App (docs/app P492; D-1029, D-1230): Google refuses the app if a price can be reached. Six files of the page read one,
// and each asks first whether it may show it. The sixth is `/plans`, where a phone's own browser pays (D-1235). A seventh fails here: it needs its own guard, and its place in this list.
//
// The search is for the object, not for its last name: `const { monthly } = messages.upgrade` takes the words apart.
import { expect, it } from "vitest";

const FILES = import.meta.glob<string>(["/src/**/*.{ts,tsx}", "!/src/**/*.test.{ts,tsx}", "!/src/gen/**"], {
  query: "?raw",
  import: "default",
  eager: true,
});
const READS = [
  /\bPRICES_USD\b/u,
  /\bmessages\s*\.\s*(?:upgrade|pricing)\b/u,
  /\bsignIn\s*\.\s*limits\b/u,
  // The same objects under a name of their own.
  /\b(?:const|let)\s*\{[^}=]*\b(?:upgrade|pricing)\b[^}=]*\}\s*=\s*messages\b/u,
  /\b(?:const|let)\s*\{[^}=]*\blimits\b[^}=]*\}\s*=\s*messages\s*\.\s*signIn\b/u,
  /\bimport\s*\{[^;}]*\bpricing\b[^;]*from\s*"[^"]*copy\/landing"/u,
  /from\s*"[^"]*config\/pricing"/u,
];
/** Where the prices and the words are, and nothing is drawn. */
const SOURCES = ["config/pricing.ts", "copy/landing.ts", "copy/messages.ts"];
const GUARDED: Readonly<Record<string, string>> = {
  "ui/components/AllowanceLine.tsx": "pricesHidden()",
  "ui/components/SignInDialog.tsx": "pricesHidden()",
  "ui/components/UpgradePrompt.tsx": "pricesHidden()",
  "ui/landing/Pricing.tsx": "landingPricesHidden()",
  "ui/pages/AccountPage.tsx": "pricesHidden()",
  "ui/pages/PlansPage.tsx": "return plansHere() ? <Plans /> : <Navigate",
};

const readsOne = (text: string) => READS.some((read) => read.test(text));

it("the files that read a price are the six that are guarded", () => {
  expect(Object.keys(FILES).length).toBeGreaterThan(400);
  const readers = Object.entries(FILES).filter(([, text]) => readsOne(text)).map(([file]) => file.replace("/src/", "")).filter((file) => !SOURCES.includes(file));
  expect(readers.sort()).toEqual(Object.keys(GUARDED).sort());
});

it.each(Object.entries(GUARDED))("%s asks %s", (file, guard) => {
  expect(FILES[`/src/${file}`]).toContain(guard);
});

it.each([
  "messages.upgrade.monthly",
  "const { monthly } = messages.upgrade;",
  "const { upgrade: offers } = messages;",
  "messages\n  .pricing",
  "messages.signIn.limits(3, 15)",
  "const { limits } = messages.signIn;",
  'import { hero, pricing } from "../../copy/landing";',
  'import * as money from "../config/pricing";',
])("a reader is found however it is written: %s", (line) => {
  expect(readsOne(line)).toBe(true);
});

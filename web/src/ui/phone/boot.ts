// App (docs/app §6.3): the first of the phone's own files, fetched by `main.tsx` on a phone only, before the app
// starts. No top-level `await` here or in `main.tsx`: this file imports from the entry's, which would be waiting for it.

import "../styles/phone-tokens.css";

import { layPhoneWords } from "../../copy/phone-overlay";
import { soundFirst } from "../../usecases/phone-video";
import { setPhoneRoot } from "../../usecases/start-phone";
import { PhoneRoot } from "./PhoneRoot";

/** Makes the page a phone's. If it throws, `main.tsx` starts the app as on any phone today. */
export function bootPhone(): void {
  layPhoneWords();
  setPhoneRoot(PhoneRoot);
  if (window.location.pathname.startsWith("/app")) {
    void soundFirst();
  }
}

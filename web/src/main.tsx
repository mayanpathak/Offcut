// The entry point: the global styles, the start of the app, the first render.

import "./ui/styles/tokens.css";

import { createRoot } from "react-dom/client";

import { App } from "./App";
import { ROUTES } from "./routes";
import { startApp } from "./usecases/start-app";
import { FEATURES } from "./config/features";
import { decidePhone, denyPhone, PHONE_OFF } from "./usecases/start-phone";

// App (docs/app §6.3, D-1050): the start itself, unchanged; a phone fetches its own files before it.
function start(): void {
// Not awaited: the page renders at once and fills in as the start proceeds.
void startApp({ restoreSession: window.location.pathname !== ROUTES.authCallback });

const root = document.getElementById("root");
if (root !== null) {
  createRoot(root).render(<App />);
}
}

const phone = FEATURES.phone ? decidePhone() : PHONE_OFF;
if (phone.phone) {
  // No top-level `await`: the boot imports from this file's own bundle, and would wait for it for ever.
  void import("./ui/phone/boot").then((boot) => { boot.bootPhone(); }).catch(denyPhone).finally(start);
} else {
  start();
}

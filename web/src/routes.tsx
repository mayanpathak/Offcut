// The routes of the app (TS §13.1). Any other path goes to the landing page.

import { createBrowserRouter, generatePath, Navigate } from "react-router";

import { FEATURES } from "./config/features";
import { lazy, Suspense } from "react"; // App (P525b)
import { CapabilityGate } from "./ui/components/CapabilityGate";
import { AccountPage } from "./ui/pages/AccountPage";
import { AuthCallbackPage } from "./ui/pages/AuthCallbackPage";
import { EditorPage } from "./ui/pages/EditorPage";
import { LandingPage } from "./ui/pages/LandingPage";
import { LegalPage } from "./ui/pages/LegalPage";
import { LongPage } from "./ui/pages/LongPage";
import { SettingsPage } from "./ui/pages/SettingsPage";

export const ROUTES = {
  landing: "/",
  app: "/app",
  authCallback: "/auth/callback",
  account: "/account",
  settings: "/settings",
  legal: "/legal/:doc",
  /** V6.1 (D-422): "Make shorts from a long video"; with `long_video` off it leads to `/app`. */
  long: "/app/long",
} as const;

// App (docs/app P525b, D-1235): where a person who has only a phone pays and cancels; a file of its own, fetched there alone.
const PlansPage = FEATURES.phone ? lazy(() => import("./ui/pages/PlansPage").then((file) => ({ default: file.PlansPage }))) : null;

// App (docs/app P529a, D-1272): where a person asks for their account to be deleted without the app; a file of its own, fetched there alone.
const DeleteAccountPage = FEATURES.phone ? lazy(() => import("./ui/pages/DeleteAccountPage").then((file) => ({ default: file.DeleteAccountPage }))) : null;

export const router = createBrowserRouter([
  {
    path: ROUTES.landing,
    element: (
      <LandingPage
        settingsPath={ROUTES.settings}
        appPath={ROUTES.app}
        accountPath={ROUTES.account}
        longPath={ROUTES.long}
        legalPath={(doc) => generatePath(ROUTES.legal, { doc })}
      />
    ),
  },
  {
    path: ROUTES.app,
    element: (
      <CapabilityGate>
        {/* V6.4 (P263): "Back to all shorts" leads to the long page. */}
        <EditorPage accountPath={ROUTES.account} longPath={ROUTES.long} />
      </CapabilityGate>
    ),
  },
  {
    path: ROUTES.long,
    element: FEATURES.long_video ? (
      <CapabilityGate>
        <LongPage appPath={ROUTES.app} accountPath={ROUTES.account} />
      </CapabilityGate>
    ) : (
      <Navigate to={ROUTES.app} replace />
    ),
  },
  { path: ROUTES.authCallback, element: <AuthCallbackPage appPath={ROUTES.app} /> },
  { path: ROUTES.account, element: <AccountPage homePath={ROUTES.landing} /> },
  { path: ROUTES.settings, element: <SettingsPage homePath={ROUTES.landing} /> },
  { path: ROUTES.legal, element: <LegalPage homePath={ROUTES.landing} /> },
  ...(PlansPage === null ? [] : [{ path: "/plans", element: <Suspense fallback={null}><PlansPage accountPath={ROUTES.account} /></Suspense> }]), // App (D-1235)
  ...(DeleteAccountPage === null ? [] : [{ path: "/delete-account", element: <Suspense fallback={null}><DeleteAccountPage homePath={ROUTES.landing} /></Suspense> }]), // App (D-1272)
  { path: "*", element: <Navigate to={ROUTES.landing} replace /> },
]);

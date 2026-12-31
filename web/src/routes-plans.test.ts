// @vitest-environment jsdom
// App (docs/app P525b, D-1235; plan §6.8c): `/plans` is an address of a build with `phone` on alone; without it, it is an unknown
// one, which leads to the landing page as today.
import { matchRoutes } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";

import manifest from "../../android/app/src/release/AndroidManifest.xml?raw";

const m = vi.hoisted(() => ({ phone: false }));
vi.mock("./config/features", async (real) => {
  const { FEATURES } = await real<typeof import("./config/features")>();
  return { FEATURES: { ...FEATURES, get phone() { return m.phone; } } };
});

beforeEach(() => { vi.resetModules(); });

it.each([[false, "*"], [true, "/plans"]])("phone %s: /plans is answered by the row %s", async (phone, row) => {
  m.phone = phone;
  const { router } = await import("./routes");
  expect(matchRoutes(router.routes, "/plans")?.at(-1)?.route.path).toBe(row);
  // The row of an unknown address stays the last.
  expect(router.routes.at(-1)?.path).toBe("*");
}, 30_000);

// P529a (D-1272): the address for deleting an account without the app, in the same builds.
it.each([[false, "*"], [true, "/delete-account"]])("phone %s: /delete-account is answered by the row %s", async (phone, row) => {
  m.phone = phone;
  const { router } = await import("./routes");
  expect(matchRoutes(router.routes, "/delete-account")?.at(-1)?.route.path).toBe(row);
  expect(router.routes.at(-1)?.path).toBe("*");
}, 30_000);

it("the package opens every page of the site but /plans and /delete-account (D-1237, D-1272)", async () => {
  m.phone = true;
  const whole = [...manifest.matchAll(/android:path="([^"]+)"/gu)].map(([, at]) => at);
  const begins = [...manifest.matchAll(/android:pathPrefix="([^"]+)"/gu)].map(([, at]) => at ?? "");
  const claims = (at: string) => whole.includes(at) || begins.some((prefix) => prefix !== "" && at.startsWith(prefix));
  const { router } = await import("./routes");
  const pages = router.routes.map((route) => route.path ?? "").filter((at) => at !== "*");
  expect(pages.length).toBeGreaterThan(6);
  // Both open in the phone's own browser, never in the app: one pays there, the other must work without the app.
  expect(pages.filter((at) => !claims(at))).toEqual(["/plans", "/delete-account"]);
  // Android reads these as patterns too, and none may stand here: they could take in more than they say.
  expect(manifest).not.toMatch(/pathPattern|pathAdvancedPattern|pathSuffix/u);
}, 30_000);

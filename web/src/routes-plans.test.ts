// @vitest-environment jsdom
// App (docs/app P525b, D-1235; plan §6.8c): `/plans` is an address of a build with `phone` on alone; without it, it is an unknown
// one, which leads to the landing page as today.
import { matchRoutes } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";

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

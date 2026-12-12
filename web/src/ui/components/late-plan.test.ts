// V6.6b (Entry 303): the toast of "Regenerate plan" with the finished look:
// the two reasons it now says (too long; the minute's requests, with the
// seconds), and every other reason in the words of before. The line and its
// buttons run in `ai-plan-late.spec.ts`.

import { describe, expect, it } from "vitest";

import { latePlanCopy } from "../../copy/look";
import { messages } from "../../copy/messages";
import { regenerateLineLook } from "./LatePlan";

describe("regenerateLineLook", () => {
  it("a timeout says it took too long", () => {
    expect(regenerateLineLook({ ok: false, why: "timeout" })).toBe(latePlanCopy.regenerateTimeout);
    expect(latePlanCopy.regenerateTimeout).toBe("Couldn't make a new plan: it took too long. Your edit is unchanged.");
  });

  it("a 429 with its wait says the seconds", () => {
    expect(regenerateLineLook({ ok: false, why: "unavailable", retryAfterSecs: 12 })).toBe(
      "Couldn't make a new plan: too many requests in a minute. Try again in 12 s. Your edit is unchanged.",
    );
  });

  it("every other reason is the line of before", () => {
    for (const why of ["unavailable", "quota", "signed_out", "offline", "invalid", "catalog", "busy", "failed"] as const) {
      expect(regenerateLineLook({ ok: false, why })).toBe(messages.plan.regenerateLine(why));
    }
  });
});

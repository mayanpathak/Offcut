// C-1: what happens once, when the app starts. V1 has the first steps; the
// later versions add theirs at the marked places, in this order.

import { initAnalytics, track } from "../analytics/client";
import { env } from "../config/env";
import { FEATURES } from "../config/features";
import type { AnonId } from "../gen/domain";
import * as modelManager from "../models/model-manager";
import { checkHealth } from "../net/api-client";
import { metaGet, metaSet } from "../persistence/db";
import { getAiPlanSwitch, getTranscriptionChoice } from "../persistence/prefs-repo";
import { META_KEYS } from "../persistence/schema";
import { runCapabilityCheck } from "../platform/capability";
import { beginCheck, setSupported, setUnsupported } from "../state/capability-store";
import { setAvailability, setChoice } from "../state/cloud-store";
import { setIllegalTransitionReporter } from "../state/machines/transition";
import { setPlanSwitch } from "../state/plan-store";
import { preload } from "../workers/pool";
import { restoreSource } from "./continue-source";
import { connectAccount, restoreSession } from "./restore-session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** An anonymous id is a UUID: the server refuses a batch whose id is anything else. */
function isAnonId(value: unknown): value is AnonId {
  return typeof value === "string" && UUID.test(value);
}

function newAnonId(): AnonId {
  const id: string = crypto.randomUUID();
  if (!isAnonId(id)) {
    throw new Error("crypto.randomUUID() did not return a UUID");
  }
  return id;
}

/**
 * The anonymous id kept in this browser, made on the first visit. If storage
 * cannot be used, the id lasts for this page load only: a browser that
 * cannot run Offcut must still be able to report why.
 */
async function anonymousId(): Promise<AnonId> {
  try {
    const stored = await metaGet<unknown>(META_KEYS.anonId);
    if (isAnonId(stored)) {
      return stored;
    }
    const fresh = newAnonId();
    await metaSet(META_KEYS.anonId, fresh);
    return fresh;
  } catch {
    return newAnonId();
  }
}

async function run(options: StartOptions): Promise<void> {
  // Before anything else can ask: the callback page verifies as soon as it mounts.
  connectAccount();

  // 1. An illegal state transition throws in development and in tests. In a
  //    production build it is reported, and the state stays as it was.
  if (!env.dev) {
    setIllegalTransitionReporter(() => {
      track({ name: "client_error", props: { error_code: "E_INTERNAL", stage: "import" } });
    });
  }

  // 2, 3. Analytics. The id is handed over: analytics reads no store.
  initAnalytics({ anonId: await anonymousId() });

  // 4. Only "outcome" until the headline experiment (E-6) starts.
  track({ name: "landing_view", props: { hero_variant: "outcome" } });

  // 5. Can this browser run Offcut? The report is also the E-8 measurement.
  beginCheck();
  const report = await runCapabilityCheck();
  const reason = report.unsupported_reason;
  if (reason === undefined || reason === null) {
    setSupported(report);
  } else {
    setUnsupported(reason, report);
  }
  track({ name: "capability_check", props: report });

  // 6. Start waking a sleeping API now. Nothing waits for the answer, which
  //    also says whether cloud transcription will try (cloudimplementation
  //    D-366); the choice this device made is read beside it (D-367).
  void checkHealth().then((health) => {
    setAvailability(health.ok && health.data.cloud_transcribe === true ? "available" : "unavailable");
  });
  void getTranscriptionChoice().then(setChoice);
  // V6.2 (P193): the settings switch "AI edit plan", only where the flag is on.
  if (FEATURES.ai_plan) {
    void getAiPlanSwitch().then(setPlanSwitch);
  }

  // The session this browser may hold. Nothing waits for it (INV-3, D-289).
  if (options.restoreSession) {
    void restoreSession();
  }

  // 7. Fetch and compile the WASM bundle, where it will be used.
  if (reason === undefined || reason === null) {
    const preloaded = await preload();
    if (!preloaded.ok) {
      track({ name: "client_error", props: { error_code: preloaded.failure.code, stage: preloaded.failure.stage } });
    }

    // 8. What of the speech model is on this device. Nothing waits for the
    //    answer, and a storage that cannot be read counts as no model.
    void modelManager.inspect();
  }

  // V6.10 (P544, D-1148): whose brand this browser holds, before the first short is prepared or drawn. From the
  //    device only, 2 s at most; what fails here is a page without a brand, never a page that does not start.
  if (FEATURES.brand_kit) {
    await import("./device-account").then((brand) => brand.deviceAccount()).catch(() => undefined);
    void import("./brand-account").then((brand) => brand.followAccount()).catch(() => undefined);
  }

  // 9. V6.1 (D-419): a long source a reload left. Only with `long_video` on, so a
  //    build with it off never opens the source stores (D-414).
  if (FEATURES.long_video && (reason === undefined || reason === null)) {
    void restoreSource();
  }

  // V7: restoreClip()
}

export type StartOptions = {
  /** False on the callback page: a refresh answered after verify's cookie could overwrite the new session (D-296). */
  restoreSession: boolean;
};

let started: Promise<void> | undefined;

/** Starts the app. A second call returns the promise of the first. */
export function startApp(options: StartOptions): Promise<void> {
  started ??= run(options);
  return started;
}

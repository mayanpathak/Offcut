// What this device chose in the drop zone's transcription card
// (cloudimplementation D-367), in the `meta` store under `transcription`.
// Nothing here leaves the device. Absent or unreadable means "cloud".

import type { Enhance } from "../gen/domain";
import { metaDelete, metaGet, metaSet } from "./db";
import { META_KEYS } from "./schema";

/** The same two values as `TranscriptionChoice` of `state/cloud-store.ts`. */
export type StoredChoice = "cloud" | "device";

export async function getTranscriptionChoice(): Promise<StoredChoice> {
  try {
    const stored = await metaGet<unknown>(META_KEYS.transcription);
    return stored === "device" ? "device" : "cloud";
  } catch {
    // A storage that cannot be read: the default, as for a first visit.
    return "cloud";
  }
}

/** Kept for the next page load. A failed write keeps the choice for this page only. */
export async function setTranscriptionChoice(choice: StoredChoice): Promise<void> {
  await metaSet(META_KEYS.transcription, choice).catch(() => undefined);
}

// V6.2 (v6.2implementation §8, P193): the settings switch "AI edit plan", under
// `aiPlan`. Absent or unreadable means on (TS §40.8): only `false` turns it off.

export async function getAiPlanSwitch(): Promise<boolean> {
  try {
    return (await metaGet<unknown>(META_KEYS.aiPlan)) !== false;
  } catch {
    // A storage that cannot be read: the default, as for a first visit.
    return true;
  }
}

/** Kept for the next page load. A failed write keeps the choice for this page only. */
export async function setAiPlanSwitch(on: boolean): Promise<void> {
  await metaSet(META_KEYS.aiPlan, on).catch(() => undefined);
}

// V6.2 (v6.2implementation D-486, P208): the Enhance panel's last state, under
// `enhanceDefault`, the start of the next clip. Nothing here leaves the device.
// Absent, unreadable or not an `Enhance` reads as none: the recommended start.

function isEnhance(value: unknown): value is Enhance {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const { voice, motion } = value as Record<string, unknown>;
  return (voice === "clean" || voice === "level") && typeof motion === "boolean";
}

export async function getEnhanceDefault(): Promise<Enhance | undefined> {
  try {
    const stored = await metaGet<unknown>(META_KEYS.enhanceDefault);
    return isEnhance(stored) ? { voice: stored.voice, motion: stored.motion } : undefined;
  } catch {
    return undefined;
  }
}

/** Kept for the next clip. A failed write keeps the choice for this clip only. */
export async function setEnhanceDefault(enhance: Enhance): Promise<void> {
  await metaSet(META_KEYS.enhanceDefault, enhance).catch(() => undefined);
}

/** "Back to recommended": the next clip starts from the defaults again. */
export async function clearEnhanceDefault(): Promise<void> {
  await metaDelete(META_KEYS.enhanceDefault).catch(() => undefined);
}

// V6.6b (v6.6bimplementation F-2, D-673, P313): the progress bar's last state,
// under `lookDefault` as `{ progress_bar }`, the start of the next clip. The
// look's other switches are not remembered: a new clip takes their defaults.
// Absent, unreadable or not that shape reads as none: the bar off.

export async function getLookDefault(): Promise<{ progress_bar: boolean } | undefined> {
  try {
    const stored = await metaGet<unknown>(META_KEYS.lookDefault);
    if (typeof stored !== "object" || stored === null) {
      return undefined;
    }
    const { progress_bar } = stored as Record<string, unknown>;
    return typeof progress_bar === "boolean" ? { progress_bar } : undefined;
  } catch {
    return undefined;
  }
}

/** Kept for the next clip. A failed write keeps the choice for this clip only. */
export async function setLookDefault(remembered: { progress_bar: boolean }): Promise<void> {
  await metaSet(META_KEYS.lookDefault, remembered).catch(() => undefined);
}

/** "Back to recommended": the next clip starts with the bar off again. */
export async function clearLookDefault(): Promise<void> {
  await metaDelete(META_KEYS.lookDefault).catch(() => undefined);
}

// --- V6.7 (F-2, D-748, P349b): the sound's two switches -----------------------
//
// The music and sound-effect switches' last state, kept under `soundDefault`
// as `{ music, effects }`, the start of the next clip. Absent, unreadable or
// not that shape reads as none: both on (F-2). The track is never
// remembered: a new clip takes its own suggestion.

export async function getSoundDefault(): Promise<{ music: boolean; effects: boolean } | undefined> {
  try {
    const stored = await metaGet<unknown>(META_KEYS.soundDefault);
    if (typeof stored !== "object" || stored === null) {
      return undefined;
    }
    const { music, effects } = stored as Record<string, unknown>;
    return typeof music === "boolean" && typeof effects === "boolean" ? { music, effects } : undefined;
  } catch {
    return undefined;
  }
}

/** Kept for the next clip. A failed write keeps the choice for this clip only. */
export async function setSoundDefault(remembered: { music: boolean; effects: boolean }): Promise<void> {
  await metaSet(META_KEYS.soundDefault, remembered).catch(() => undefined);
}

/** "Back to recommended": the next clip starts with both switches on again. */
export async function clearSoundDefault(): Promise<void> {
  await metaDelete(META_KEYS.soundDefault).catch(() => undefined);
}

// --- App (D-1257): "Remove filler words" as last left --------------------------
//
// Under `fillerDefault`, a boolean. Absent or unreadable reads as none: on.

export async function getFillerDefault(): Promise<boolean | undefined> {
  try {
    const stored = await metaGet<unknown>(META_KEYS.fillerDefault);
    return typeof stored === "boolean" ? stored : undefined;
  } catch {
    return undefined;
  }
}

/** Kept for the next clip. A failed write keeps the choice for this clip only. */
export async function setFillerDefault(on: boolean): Promise<void> {
  await metaSet(META_KEYS.fillerDefault, on).catch(() => undefined);
}

export async function clearFillerDefault(): Promise<void> {
  await metaDelete(META_KEYS.fillerDefault).catch(() => undefined);
}

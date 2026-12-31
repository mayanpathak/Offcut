// App (docs/app §6.5; D-992, D-993, D-1002, D-1075, D-1089): the way in on a phone, one for every length. The file goes to
// the long page's intake, which finds out how long it is; a short one is handed on to the clip editor from here. The choice
// comes first, then the sign-in: until it is done the file is held here, and nothing is read of it but its first picture.

import { FEATURES } from "../config/features";
import { checkHealth, refresh } from "../net/api-client";
import * as sources from "../persistence/sources-repo";
import { useAuthStore } from "../state/auth-store";
import { forImport, forSource } from "../state/blockers";
import { setChoice, settledAvailability, setAvailability } from "../state/cloud-store";
import type { AuthStatus } from "../state/machines/auth-machine";
import type { SourceStatus } from "../state/machines/source-machine";
import { type PhoneIntake, useIntakeStore } from "../state/phone-intake-store";
import { useClipStore } from "../state/clip-store";
import { useShortsStore } from "../state/shorts-store";
import { useSourceStore } from "../state/source-store";
import { restoreSource } from "./continue-source";
import { importClip, importSampleClip } from "./import-clip";
import { dropSource, SOURCE_WAKE_WAIT_MS, takeHandOff } from "./import-source";
import { backToShorts } from "./open-short";
import { marked, setMark, unmark } from "./phone-marks";
import { firstPicture } from "./phone-picture";
import { dropWaiting, dropWhenRead, findWaiting, keepWaiting, takenWaiting } from "./phone-waiting";
import { runPipeline } from "./run-pipeline";

export type IntakeRefusal = "signed_out" | "busy" | "no_file" | "no_captions" | "refused";

const say = (change: Partial<PhoneIntake>): void => { useIntakeStore.setState(change); };

/** A long video in one of these is work that a new one would throw away. */
const IN_WORK: readonly SourceStatus[] = ["probing", "extracting_audio", "transcribing", "paused", "directing", "copying_parts", "preparing_shorts"];

/** Asked before the chooser opens and again before the file is handed on (D-1075). */
export function canTake(): "busy" | null {
  const { later, exporting } = useShortsStore.getState();
  const batch = exporting !== null && exporting.phase !== "done" && exporting.phase !== "confirm";
  return forSource() !== null || forImport() !== null || IN_WORK.includes(useSourceStore.getState().status) || later === true || batch ? "busy" : null;
}

// --- The sign-in and the captions service ------------------------------------

/** The session once it is known; a server that cannot be reached is asked once more. */
async function session(): Promise<"signed_in" | "signed_out" | "unreachable"> {
  const known = await new Promise<AuthStatus>((resolve) => {
    const now = useAuthStore.getState().status;
    if (now !== "unknown") {
      resolve(now);
      return;
    }
    const stop = useAuthStore.subscribe(({ status }) => { if (status !== "unknown") done(status); });
    const timer = setTimeout(() => { done("anonymous_offline"); }, SOURCE_WAKE_WAIT_MS);
    const done = (status: AuthStatus) => { clearTimeout(timer); stop(); resolve(status); };
  });
  if (known === "signed_in") {
    return "signed_in";
  }
  if (known === "anonymous_offline") {
    const again = await refresh();
    if (!again.ok && again.failure.code !== "E_AUTH_SESSION_EXPIRED") {
      return "unreachable";
    }
    return again.ok ? "signed_in" : "signed_out";
  }
  return "signed_out";
}

/** Captions come from the cloud only (D-1031). The page asks for it once, at its start; a phone may have been offline then. */
async function captionsReachable(): Promise<boolean> {
  // "On this device" may have been chosen in Chrome before: a phone has no such way (D-994).
  setChoice("cloud");
  if ((await settledAvailability(SOURCE_WAKE_WAIT_MS)) === "available") {
    return true;
  }
  const health = await checkHealth();
  const there = health.ok && health.data.cloud_transcribe === true;
  setAvailability(there ? "available" : "unavailable");
  return there;
}

// --- The list a short clip hides ---------------------------------------------

/** Finished work of a long video, which `dropSource` takes off the page before it knows a file's length. */
let hidden = false;
/** The person let go of a long video: what the device still has of it does not come back by itself (D-1252). */
let left = false;
export function longLeft(): void {
  left = true;
}
/** The list that was hidden is being read again. */
let returning = false;
const FINISHED: readonly SourceStatus[] = ["shorts_ready", "transcribed", "awaiting_file"];

function listStands(): boolean {
  const { status, resumable } = useSourceStore.getState();
  return FINISHED.includes(status) || (status === "idle" && resumable !== null);
}

/** Home is shown and no clip is open: a list that a short clip hid is there again. Called often, works once. */
export async function homeShown(): Promise<void> {
  if (hidden && useSourceStore.getState().status === "idle") {
    hidden = false;
    returning = true;
    await restoreSource().finally(() => { returning = false; });
  }
}

/** Whether this device has a long video's work, so that Home keeps its place free while it is being read. */
export async function workIsKept(): Promise<boolean> {
  if (left && !hidden && !returning) return false;
  return FEATURES.long_video && (await sources.newest().catch(() => undefined)) !== undefined;
}

// --- The video ---------------------------------------------------------------

/** `copied`: a copy of it lies in the browser's storage already. */
type Held = { file: File; copied?: true } | "sample";
let held: Held | undefined;
/** The open clip's own picture, while another video is on its way in: given back when that one is not taken (AP-26). */
let clipPicture: Blob | null = null;
const clipsOwnPicture = (): Partial<PhoneIntake> => (useClipStore.getState().status === "idle" ? {} : { picture: clipPicture });
/** One try at a time; a newer choice takes the place of an older one that still waits. */
let turn = 0;

/** Takes the held video on. It stops, still holding it, where a person has to do something. */
export async function goOn(): Promise<"clip" | "long" | IntakeRefusal> {
  const mine = (turn += 1);
  const what = held;
  if (what === undefined) {
    return "no_file";
  }
  say({ step: "opening", code: null });
  const who = await session();
  if (mine !== turn) {
    return "no_file";
  }
  if (who === "signed_out") {
    say({ step: "sign_in" });
    if (what !== "sample" && what.copied !== true) {
      what.copied = true;
      void keepWaiting(what.file, useIntakeStore.getState().picture);
    }
    return "signed_out";
  }
  if (who === "unreachable" || !(await captionsReachable())) {
    if (mine === turn) say({ step: "no_captions" });
    return "no_captions";
  }
  if (mine !== turn) {
    return "no_file";
  }
  if (canTake() !== null) {
    letGo();
    return "busy";
  }
  held = undefined;
  return what === "sample" ? sample() : hand(what.file);
}

async function sample(): Promise<"clip"> {
  await importSampleClip();
  say({ step: "none", away: null });
  return "clip";
}

async function hand(file: File): Promise<"clip" | "long" | "busy" | "refused"> {
  await takenWaiting();
  // One video may stand behind Home (D-1041): it is let go of first, its edits kept, as a short is when its list comes back.
  if (useShortsStore.getState().open !== null) await backToShorts();
  // A list the start of the page has not read yet is hidden as well.
  hidden = hidden || listStands() || (useSourceStore.getState().status === "idle" && (await workIsKept()));
  // A phone almost out of room would else be free to clear a person's shorts (D-1002). Nothing waits for the answer.
  void Promise.resolve(navigator.storage.persist()).catch(() => false);
  const outcome = await dropSource(file);
  if (outcome === "handed_over") {
    const short = takeHandOff("clip");
    say({ away: null });
    // Home says "opening" until the clip's own screen stands.
    if (short !== undefined) await importClip(short, "user");
    void dropWaiting();
    say({ step: "none" });
    return "clip";
  }
  if (outcome === "gated") {
    // A long one stands in the list's place, and its own gate says what it replaces.
    hidden = false;
    say({ step: "long" });
    dropWhenRead();
    return "long";
  }
  if (outcome === "blocked") {
    letGo();
    return "busy";
  }
  const { rejected, failure } = useSourceStore.getState();
  say({ step: "refused", code: rejected ?? failure?.code ?? "E_INTERNAL" });
  return "refused";
}

/** A video from the camera or the gallery. */
export async function takeVideo(file: File): Promise<"clip" | "long" | IntakeRefusal> {
  recordingBack();
  if (canTake() !== null) {
    return "busy";
  }
  const mine = (turn += 1);
  void dropWaiting();
  held = { file };
  // A second choice while the first still waits: the picture that stands is not the clip's any more.
  if (useIntakeStore.getState().step === "none") {
    clipPicture = useIntakeStore.getState().picture;
  }
  say({ step: "opening", code: null, picture: null });
  const picture = await firstPicture(file);
  if (mine !== turn) {
    return "no_file";
  }
  say({ picture });
  return goOn();
}

/** The sample clip, by the same way: its captions too come from the cloud. */
export async function takeSample(): Promise<"clip" | "long" | IntakeRefusal> {
  if (canTake() !== null) {
    return "busy";
  }
  held = "sample";
  say({ picture: null });
  return goOn();
}

/** The long video's own page has it. */
export function wentOn(): void {
  say({ step: "none", ...clipsOwnPicture() });
}

let looked = false;

/** Once a page: the video that waited for the sign-in goes on by itself (D-1089); without a copy Home asks for it again. */
export async function waitedFor(): Promise<void> {
  if (looked) {
    return;
  }
  looked = true;
  const found = await findWaiting();
  if (found === undefined || held !== undefined) {
    return;
  }
  if (found === "not_kept") {
    if ((await session()) === "signed_in" && held === undefined) say({ step: "again" });
    return;
  }
  if (canTake() !== null) {
    await dropWaiting();
    return;
  }
  held = { file: found.file, copied: true };
  say({ picture: found.picture });
  await goOn();
}

/** "Try again" on a clip whose captions could not be made: the service is asked first, or it would fail for ever. */
export async function workAgain(): Promise<void> {
  await session();
  await captionsReachable();
  const { clipId } = useClipStore.getState();
  if (clipId !== undefined) await runPipeline(clipId);
}

/** The person changed their mind, or read why it was refused. */
export function letGo(): void {
  turn += 1;
  held = undefined;
  void dropWaiting();
  const { step } = useIntakeStore.getState();
  if (step === "refused") {
    useSourceStore.getState().clear();
  }
  say({ step: "none", code: null, ...clipsOwnPicture() });
  void homeShown();
}

// --- A recording that did not come back (D-993) ------------------------------

const CAMERA_MARK = "offcut.phone.camera";
/** This very page opened the camera, so it is not the one that was closed. */
let opened = false;

/** Before the camera opens: Android may close this page while a person films. */
export function recordingOpened(): void {
  opened = true;
  setMark(CAMERA_MARK);
}

/** The camera gave its video, or was left without one. */
export function recordingBack(): void {
  opened = false;
  unmark(CAMERA_MARK);
}

/** The camera was opened and the page closed meanwhile: the recording is in the gallery. */
export function recordingLost(): boolean {
  return !opened && marked(CAMERA_MARK);
}

// --- A clip the page was closed over ------------------------------------------

const WORK_MARK = "offcut.phone.work";
const OPEN_MARK = "offcut.phone.open";
/** `null` until it was read, which is before the marks are written again. */
let before: "working" | "open" | undefined | null = null;

/** A single clip does not outlive its page (nothing restores it), so Home says what became of it, until the next one. */
export function closedOver(): "working" | "open" | undefined {
  before = before !== null ? before : marked(WORK_MARK) ? "working" : marked(OPEN_MARK) ? "open" : undefined;
  return before;
}

/** Keeps the marks, from the page's start on. A short of a list needs none: it is there again with its list. */
export function watchClip(): () => void {
  const note = (): void => {
    const { status, short, cancelled } = useClipStore.getState();
    const working = short !== true && cancelled !== true && (status === "importing" || status === "accepted" || status === "processing");
    const open = short !== true && (status === "ready" || status === "updating");
    (working ? setMark : unmark)(WORK_MARK);
    (open ? setMark : unmark)(OPEN_MARK);
  };
  let last = useClipStore.getState().status;
  closedOver();
  note();
  return useClipStore.subscribe(({ status }) => {
    if (status !== last) {
      last = status;
      before = undefined;
      note();
    }
  });
}

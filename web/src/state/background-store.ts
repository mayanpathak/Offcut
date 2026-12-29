// V6.11 (P577, P578; §6.6, D-1178, D-1212): the background that is being made in this tab, what the open clip shows,
// and the backgrounds that could not be opened. Types and zustand only.

import { create } from "zustand";

import type { ClipId, EditState } from "../gen/domain";
import type { RoomRecord, WallRef } from "../persistence/room-files";
import type { BakeFailure, Cutter, Look, Place, TitleRecord } from "../workers/bake/bake-protocol";
import type { AppFailure } from "../workers/protocol";
import type { TitleState } from "../workers/render/with-matte";

/** One bake at a time in a tab. `end` stops it. `swap`: nothing is made, the short is only opened with its other room (P587). */
export type Bake = { clipId: ClipId; stage: "cut" | "compose" | "title" | "swap"; done: number; total: number; leftMs?: number; end: () => void };

/** What a clip was opened with. `background`: the record's, when one is on, drawn or not (D-1176). `owed`: why the own room is drawn in its place. `behind` (P600c): the title's cutouts for what is drawn, for a Creator only (B2-9). `titleOwed`: it is switched on, and in front because there is no Creator plan now. */
export type Shown = { clipId: ClipId; background: { id: string } | null; owed?: "plan" | "gone"; behind?: DrawnBehind; titleOwed?: true };
/** What the worker reads of a title's record. `spans`: what was cut out, against which it checks the scene (A3-6). */
export type DrawnBehind = Omit<TitleRecord, "on">;

export type { Cutter, Place, WallRef };
/** The clip's face is read whole (D-1215), the tool is loaded, the person is cut out. */
export type StillStep = "reading" | { percent: number } | "cutting";
/** The last still: `wall` is what stands in it. */
export type Still = Omit<Look, "still" | "place"> & { picture: ImageBitmap; wall: WallRef; cutter: Cutter };
/** Why this short gets no new background (P588; D-1190, D-1191). `split`: two pictures side by side, or a screen. */
export type Refusal = "split" | "two_people" | "head_cut" | "nobody";
/**
 * How "Apply" ended (P586, §6.9). `held_elsewhere`: made, but another tab has the short, which could not be opened
 * again. `no_space`: the disk ran full in the middle; `no_room` with `needsMb`: it was not begun. `wall`: its picture is gone.
 */
export type ApplyEnd = "done" | "cancelled" | "busy" | "record_gone" | "held_elsewhere" | "no_space" | "wall" | BakeFailure;
/**
 * The panel of one clip (P584). It outlives its job: coming back shows the last still without the model. `wall`: the
 * chosen one; `null` after it was removed. `place`: where the sliders stand; `auto`: where the first still stood.
 * `wall` as a problem: its picture is gone or does not come.
 */
export type Panel = {
  clipId: ClipId;
  wall: WallRef | null;
  cutter: Cutter;
  place?: Place;
  auto?: Place;
  still?: Still;
  step?: StillStep | undefined;
  /** "Save my empty room" runs: how far. */
  saving?: StillStep | undefined;
  problem?: BakeFailure | "wall" | undefined;
  saveProblem?: BakeFailure | undefined;
  /** Nothing is offered for this short, whatever the wall or the cutter: the tool is not asked a second time. */
  refused?: Refusal | undefined;
  /** What the clip's record names, as last read (P586). */
  room?: RoomRecord | undefined;
  /** The last "Apply"; gone at the next one. `needsMb`: what has to be free first. */
  applied?: ApplyEnd | undefined;
  needsMb?: number | undefined;
  /** The page went away while a background was being made (D-1178). */
  unfinished?: true | undefined;
};

/**
 * The opening title of one clip (P601). `on`: the switch, for the room that is shown; `hasCutouts`: they were made for it
 * once. `state`: where the scene has it, or why it is in front. `ended`: why the last cut-out or switch came to nothing.
 * `still`: Free's one picture.
 */
export type Title = { clipId: ClipId; on: boolean; hasCutouts: boolean; state?: TitleState | undefined; ended?: Exclude<ApplyEnd, "done" | "cancelled"> | "too_big" | undefined; still?: ImageBitmap | undefined };

/** What one picture costs here, in milliseconds (P589). `whole`: read off a whole run; else worked out from a still. */
export type Pace = { ms: number; whole: boolean };
/** Of this computer, not of a clip: what the tab has seen so far. */
export type Paces = Partial<Record<Cutter | "compose", Pace>>;

/**
 * `broken`: for as long as the tab lives, the ids that could not be opened or decoded. `roomsLost`: how many videos of
 * the running batch show the own room, because the new one could not be opened; `titlesLost`: how many have the title in
 * front of the person, because it could not stand behind. `titleMs`: how long the last cut-out for a title took here.
 */
export type BackgroundState = {
  bake: Bake | null;
  shown: Shown | null;
  broken: ReadonlySet<string>;
  roomsLost: number;
  titlesLost: number;
  panel: Panel | null;
  paces: Paces;
  title: Title | null;
  titleMs?: number;
};

export const useBackgroundStore = create<BackgroundState>(() => ({ bake: null, shown: null, broken: new Set(), roomsLost: 0, titlesLost: 0, panel: null, paces: {}, title: null }));

/** The bake as it goes; `null`: it is over, and the short is open again. */
export function setBake(bake: Bake | null): void {
  useBackgroundStore.setState({ bake });
}

/** Ends the bake, if one runs: "Cancel", and every way out of the editor (the player's cleanup calls it). */
export function stopBake(): void {
  useBackgroundStore.getState().bake?.end();
}

/** Once no bake runs and the short it was made for is open again, or was left. At once when none runs. */
export function bakeOver(): Promise<void> {
  if (useBackgroundStore.getState().bake === null) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const stop = useBackgroundStore.subscribe(({ bake }) => {
      if (bake === null) {
        stop();
        resolve();
      }
    });
  });
}

/** Set at every opening of a clip; `null` when what it shows is not known to have a background. */
export function show(shown: Shown | null): void {
  useBackgroundStore.setState({ shown });
}

/** Whether the open clip is drawn in its new room: then the crop of the recording is not what is seen (D-1208). */
export const showsNewRoom = ({ shown }: Pick<BackgroundState, "shown"> = useBackgroundStore.getState()): boolean => shown !== null && shown.background !== null && shown.owed === undefined;

/** The background `id` cannot be opened: its clip shows the original from the next opening on. */
export function broke(id: string): void {
  useBackgroundStore.setState(({ broken, shown }) => ({
    broken: new Set([...broken, id]),
    shown: shown?.background?.id === id ? { ...shown, owed: "gone" } : shown,
  }));
}

/** A failure of the open clip's preview: a picture that cannot be decoded, while a finished file is open, is that file's (B2-12). */
export function undecoded(failure: AppFailure | undefined): void {
  const { shown, broken } = useBackgroundStore.getState();
  const id = shown?.owed === undefined ? shown?.background?.id : undefined;
  if (failure?.code === "E_DECODE_VIDEO" && id !== undefined) {
    useBackgroundStore.setState({ broken: new Set([...broken, id]) });
  }
}

/**
 * `edit` on its way to the scene and to the export's key: with the id of the background that is on, drawn or not
 * (D-1176): a saved copy with another room, or with the own one, is then never handed over as this one's; and with the
 * title's cutouts (D-1202). The same object when there is neither.
 */
export function backgroundedEdit(edit: EditState): EditState {
  const { background = null, behind } = useBackgroundStore.getState().shown ?? {};
  if (background === null && behind === undefined) {
    return edit;
  }
  const drawn: EditState & { background?: { id: string }; behind?: DrawnBehind } = { ...edit, ...(background === null ? {} : { background }), ...(behind === undefined ? {} : { behind }) };
  return drawn;
}

/** A whole run says more than a still does: a still never takes its place. */
export function learnPace(what: keyof Paces, pace: Pace): void {
  useBackgroundStore.setState(({ paces }) => (paces[what]?.whole === true && !pace.whole ? {} : { paces: { ...paces, [what]: pace } }));
}

const WALL_AT_FIRST: WallRef = { kind: "ready", name: "shelf" };

/** The panel of the clip, as it is or as it begins. */
export function panelOf(clipId: ClipId, { panel }: Pick<BackgroundState, "panel"> = useBackgroundStore.getState()): Panel {
  return panel?.clipId === clipId ? panel : { clipId, wall: WALL_AT_FIRST, cutter: "best" };
}

/** Changes the clip's panel. Another clip's goes, and a picture that is not shown any more is let go. */
export function setPanel(clipId: ClipId, change: Partial<Omit<Panel, "clipId">>): void {
  const before = useBackgroundStore.getState().panel?.still?.picture;
  const panel = { ...panelOf(clipId), ...change };
  useBackgroundStore.setState({ panel });
  if (before !== panel.still?.picture) {
    before?.close();
  }
}

/** The title of the clip, as it is or as it begins. */
export function titleOf(clipId: ClipId, { title }: Pick<BackgroundState, "title"> = useBackgroundStore.getState()): Title {
  return title?.clipId === clipId ? title : { clipId, on: false, hasCutouts: false };
}

/** Changes what is known of the clip's title. A still that is not shown any more is let go. */
export function setTitle(clipId: ClipId, change: Partial<Omit<Title, "clipId">>): void {
  const before = useBackgroundStore.getState().title?.still;
  const title = { ...titleOf(clipId), ...change };
  useBackgroundStore.setState({ title });
  if (before !== title.still) {
    before?.close();
  }
}

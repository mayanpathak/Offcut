// V6.11 (v6.11implementation §9.1, §10.1 to §10.6, §14): the words of the new background and of the title behind the head.
// Drafts until the founder approves them at CP 2 and CP 3. Loaded only with `new_background` or `words_behind` on.
// No word of these is written in a component, and no use case imports this file at its top: it answers with a reason.

/** "1 minute", "5 minutes". */
const minutes = (n: number): string => (n === 1 ? "1 minute" : `${String(n)} minutes`);
/** "1 second", "8 seconds". */
const seconds = (n: number): string => (n === 1 ? "1 second" : `${String(n)} seconds`);

/** §9.1: the text for ChatGPT; one button copies it. */
export const chatGptText =
  "This is my empty recording spot. Make a tall vertical 9:16 picture of the same place as a tidy creator studio. Keep the camera at the same height and angle as in the photo. Keep the wall in the same colour and brightness. Keep the light coming from the same side. Leave the lower middle empty and plain, because I will sit there. Put one shelf, one plant and one small warm lamp in the upper half, to the sides. No people, no text, no logos, no screens. Realistic photo, natural light.";

/** §10.1: the section "Background" of the Style tab. */
export const backgroundPanel = {
  title: "Background",
  /** A small mark beside the title on Free. */
  plan: "Creator",
  line: "Put a new room behind you. It is made on your computer; your video is not uploaded.",
  walls: {
    own: "Your picture",
    shelf: "Warm shelf",
    bright: "Bright room",
    remove: "Remove",
  },
  refused: {
    heic: "iPhone photo formats do not open here. Save it as JPEG first.",
    kind: "This file is not a picture that opens here. Use JPEG, PNG or WebP.",
    tooLarge: "This picture is over 20 MB. Use a smaller one.",
    unreadable: "This picture could not be read. Try another one.",
  },
  /** Taken, with this line. */
  small: "This picture is small and will look soft.",
  toolFirst: (megabytes: number): string => `To show you, Offcut first loads its cut-out tool (${String(megabytes)} MB).`,
  show: "Show me",
  gettingReady: "Getting ready…",
  loadingTool: (percent: number): string => `Loading the tool… ${String(percent)}%`,
  cutting: "Cutting you out…",
  /** For a screen reader. */
  stillName: "You in the new room",
  stillNote: "Your captions and your title come on top when you apply.",
  sliders: {
    size: "Size",
    side: "Left and right",
    bottom: "Cut at the bottom",
    bottomHint: "Move it up if a table looks strange.",
    automatic: "Back to automatic",
    /** Where the wall of this short was removed. */
    wallGone: "Choose a picture to change this room.",
  },
  /** A finished cut is kept and no background uses it (D-1209). */
  cutKept: {
    line: (about: number): string => `You are already cut out, so this takes about ${minutes(about)}.`,
    remove: (megabytes: number): string => `Delete the cut-out (${String(megabytes)} MB)`,
  },
  cutter: {
    name: "How it is cut out",
    /** Before anything is known of this computer's speed. */
    bestUntimed: "Best edges",
    fasterUntimed: "Faster. Edges are a little weaker.",
    best: (about: number): string => `Best edges, about ${minutes(about)}`,
    faster: (about: number): string => `Faster, about ${minutes(about)}. Edges are a little weaker.`,
    tooSlow: (about: number): string => `Too slow on this computer: about ${minutes(about)}.`,
  },
  apply: "Apply",
  onFree: "Exporting with a new background is part of Creator.",
  /** The button beside it; the page of the plans opens in a new tab, so that nothing of this one is lost. */
  plans: "See Creator",
  /** Before "Apply", on a video that was dropped in. */
  dropped: "Keep this tab open until you have exported. A dropped video is gone after a reload.",
  busy: "This short is busy, here or in another tab. Wait a moment, then press Apply again.",
} as const;

/** §10.1: while it is made, over the player and in the tab's title. */
export const backgroundRun = {
  tab: (percent: number): string => `${String(percent)}% - Offcut`,
  making: "Making your background…",
  left: (about: number): string => `about ${minutes(about)} left`,
  keepOpen: "Keep this tab open.",
  /** Only if a hidden tab passes TE-93 (C3-7). */
  otherTabs: "You can use other tabs.",
  cancel: "Cancel",
  /** Every other control while it runs. */
  locked: "Available when Offcut has finished",
  notFinished: "The background was not finished. Press Show me to start again.",
} as const;

/** §10.1: after it was made. */
export const backgroundDone = {
  done: "Done. Your short has a new room.",
  ownRoom: "Use my own room",
  change: "Change it",
  ownRoomBack: "Your own room is back. The new one is kept.",
  useNew: "Use the new background",
  remove: "Delete the new background",
  /** With its size. */
  removeSized: (megabytes: number): string => `Delete the new background (${String(megabytes)} MB)`,
} as const;

/** §10.2: what is refused, what is warned about. */
export const backgroundNotes = {
  /** More than two warnings: the two most important, then this. */
  more: "More",
  twoPeople: "There are two people in this short. This works with one person.",
  headCut: "Your head touches the top of the picture, so your hair would look cut off. Record with some room above your head.",
  nobody: "We could not find a person in this short.",
  split: "This short shows two pictures or a screen, so the background cannot be changed.",
  farBack: "You are far from the camera. It may look soft.",
  desk: "A table in front of you disappears, so the picture is cut above it. Look at the picture closely.",
  movingCamera: "The camera moves in this video. The new wall stays still, so it may look strange.",
  anotherCamera: "This short uses more than one camera view. You may jump in size.",
  blurry: "This video is low quality, so the edges will be soft.",
  tooSlow: (about: number): string =>
    `This computer would need about ${minutes(about)} for this short. That is too long to be useful, so we do not offer it here.`,
  /** The first picture alone took over 20 seconds. */
  tooSlowAtOnce: "This computer is too slow for this. Nothing was changed.",
  captionsMoved: "You moved your captions. Check that they are not on your face in the new room.",
  noGraphics: "Your browser gives us no graphics chip right now. Restart the browser and try again.",
  noRoom: (megabytes: number): string => `There is not enough free space on this computer. This needs about ${String(megabytes)} MB.`,
  waitFor: {
    export: "Wait until your export is finished.",
    exports: "Wait until your exports are finished.",
    video: "Wait until your video is ready.",
    clip: "Wait until your clip is added.",
  },
} as const;

/** §10.3: beside Export, and where the picture is framed. */
export const backgroundExport = {
  free: "This export shows your own room. New backgrounds are exported with Creator.",
  freeTitle: "This export shows your title in front. Behind you is part of Creator.",
  label: "Some apps ask for a label on a changed scene. Check their rules before you post.",
  /** One export. */
  missing: "The new background could not be opened, so this video shows your own room.",
  /** A batch: how many videos. */
  missingIn: (videos: number): string =>
    `${videos === 1 ? "1 video shows" : `${String(videos)} videos show`} your own room, because the new background could not be opened.`,
  /** A batch: how many videos have the title in front, because it could not stand behind. */
  titleIn: (videos: number): string => `The title stays in front in ${videos === 1 ? "1 video" : `${String(videos)} videos`}. Export ${videos === 1 ? "it" : "them"} again to try once more.`,
  framing: "With a new background you move yourself in Background, not here.",
} as const;

/** §10.4: the empty room. */
export const emptyRoom = {
  title: "Make your own room picture",
  steps: [
    "Take a photo of your empty spot from where your camera stands, or save it from this video.",
    "Give it to ChatGPT with our text.",
    "Upload the picture you get.",
  ],
  copy: "Copy the text",
  copied: "Copied",
  save: "Save my empty room",
  honest: "Offcut sends nothing to ChatGPT. You do that yourself. The saved picture may have smudges where you sat.",
} as const;

/** §10.5: the title behind the head. */
export const titleBehind = {
  label: "Title behind you",
  toolFirst: (megabytes: number): string => `To do this, Offcut first loads its cut-out tool (${String(megabytes)} MB).`,
  once: "Offcut cuts you out for this once.",
  /** Once this computer's speed is known (C3-7). */
  onceIn: (about: number): string => `About ${seconds(about)}, once.`,
  runningFirst: "Cutting you out for the title…",
  running: (about: number): string => `Cutting you out for the title… about ${seconds(about)} left`,
  tooClose: "Too much of this title would be hidden behind you, so it stays in front.",
  nothingToHide: "The title does not reach you here, so it stays in front.",
  /** The progress bar, or a card that a cut has brought under the title (P602). */
  inTheWay: "The progress bar or another visual is in that place, so the title stays in front.",
  otherSeconds: "You changed the start of this short.",
  again: "Put it behind again",
  refusedHere: "This computer cannot put the title behind you, so it stays in front.",
  tooLong: "The start of this short is too long for this, so the title stays in front.",
  see: "See it",
  /** For who cannot see the picture. */
  stillName: "Your title behind you",
  onFree: "Exporting it is part of Creator.",
  shownDifferently: "The title stays in front here, because your picture is shown differently at the start.",
} as const;

/** §10.6: when something goes wrong. */
export const backgroundFailed = {
  tool: "The tool could not be loaded. Check your connection and try again.",
  gpuLost: "Your computer stopped the work. Try again.",
  failed: "The background could not be made. Your short is as it was.",
  noSpace: "This computer ran out of space. Your short is as it was.",
  gone: "The new background could not be opened. Press Show me to start again.",
  otherTab: "This short is open in another tab. Close it there, then open the short again.",
  removed: "This short was removed in another tab, so its background was not kept.",
  title: "The title stays in front. Try again.",
} as const;

/** §14: the row of "What leaves your device", and the privacy page's own words. */
export const backgroundLegal = {
  data: "Your background picture, and the cut-out of you",
  leaves: "Never. Both stay in this browser. The background is part of the videos you export.",
  updated: "Last updated 28 December 2026.",
  page: "Your background picture and the cut-out of you are made and kept in this browser only. They are never uploaded. When you export a video with a new background, that background is part of the video.",
} as const;

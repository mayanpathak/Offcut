// App (docs/app §6.9, D-998, D-1036, D-1053): the words that are wrong on a phone, with their phone wording, keyed as the
// copy files are. The phone's boot lays them over the copy objects before the app starts; a computer never fetches this
// file. A key the copy file does not have fails the type check. Each prompt adds what its screens need (plan §12).
//
// Not reached, because these copy their words when their file is imported, before the boot runs: the five tab names,
// "Start over", the question after an export, the style cards, and `longStorageLowTitle`. `phone-overlay.test.ts`
// holds that no key here is one of them.

import { broll } from "./broll";
import { listNote, meterCopy, moreCard, pickerCopy, wishCard } from "./control";
import { cutsCopy } from "./cuts";
import { longCopy, longErrors, longPageDuration, longRejections } from "./long";
import { convertCopy, fasterCopy, latePlanCopy, lookCopy } from "./look";
import { type LegalDoc, messages } from "./messages";
import { audioQuotaCard } from "./meter";
import { planCopy, planFoundLines, planKindNames } from "./plan";
import { shortsCopy } from "./shorts";
import { soundCopy } from "./sound";
import { transcriptionCopy } from "./transcription";
import { ANALYTICS_EVENT_DOCS } from "../gen/api";

type Overlay<T> = {
  readonly [K in keyof T]?: T[K] extends string
    ? string
    : T[K] extends (...a: infer A) => string
      ? (...a: A) => string
      : // Never by place in a list: the legal sections move when a flag changes, so they have `phoneLegal`.
        T[K] extends readonly unknown[]
        ? never
        : Overlay<T[K]>;
};

/** Every copy object a person can meet in the product; the landing page's and the link's are a computer's. */
const COPY = {
  messages,
  broll,
  wishCard,
  listNote,
  moreCard,
  meterCopy,
  pickerCopy,
  cutsCopy,
  longCopy,
  longErrors,
  longPageDuration,
  longRejections,
  convertCopy,
  fasterCopy,
  latePlanCopy,
  lookCopy,
  audioQuotaCard,
  planCopy,
  planFoundLines,
  planKindNames,
  shortsCopy,
  soundCopy,
  transcriptionCopy,
};

export const phoneOverlay: Overlay<typeof COPY> = {
  messages: {
    // D-1031: only the captions' failure has this code on a phone, which never downloads the model.
    errors: {
      E_MODEL_DOWNLOAD: {
        title: "Offcut could not make captions",
        body: "Check your connection and try again.",
        action: "",
      },
      // P473: a phone has no tabs to close, no page to load again, and nothing is dropped on it.
      E_INTERNAL: { body: "This is a fault in Offcut, not in your video.", action: "If it happens again, close Offcut and open it again." },
      E_WORKER_CRASH: { body: "This is a fault in Offcut, not in your video.", action: "If it happens again, close Offcut and open it again." },
      E_STORAGE_QUOTA: { title: "Your phone is out of space", body: "Offcut keeps your video on this phone, and there is no room left for it.", action: "Free some space, then try again." },
      E_STORAGE_IO: { title: "Offcut could not save on this phone", body: "Offcut could not read or write its files just now.", action: "If it happens again, close Offcut and open it again." },
      E_DECODE_AUDIO: { body: "Part of the sound in this video could not be played on this phone.", action: "If it happens again, choose another video." },
      E_DECODE_VIDEO: { body: "Part of the picture in this video could not be played on this phone.", action: "If it happens again, choose another video." },
      E_DSP: { action: "If it happens again, close Offcut and open it again." },
      E_GPU_INIT: { body: "Offcut could not use this phone's graphics to draw the video.", action: "Close other apps, then try again." },
      E_GPU_LOST: { body: "The phone took its graphics back, which can happen when another app needs them.", action: "Show the video again" },
      E_ENCODE_VIDEO: { body: "The phone stopped while it was turning your edit into a video.", action: "Close other apps, then try again." },
      E_ENCODE_AUDIO: { body: "The phone stopped while it was writing the sound of your video.", action: "If it happens again, close Offcut and open it again." },
      E_MUX: { action: "If it happens again, close Offcut and open it again." },
    },
    // As E_GPU_LOST's action above: the card leaves out a line that only repeats its button (P490).
    recovery: { reloadPreview: "Show the video again" },
    // The link opened in Chrome, beside the app: the video waits in the app.
    callback: {
      returnToTab: "Go back to the Offcut app. Your video is waiting there.",
    },
    signIn: {
      sentBody: (email) => `We sent a sign-in link to ${email}. Open the link on this phone.`,
    },
    editor: { saved: "Saved" },
    // P492 (D-1029): a phone offers no plan, but the event is still sent there; what it says is what it means there.
    settings: { events: { upgrade_prompt: "Free exports" } },
    captions: { hint: "Tap any word to fix it." },
    blockers: {
      B_UNSUPPORTED: "This phone cannot run Offcut, so it cannot take a video.",
      B_STORAGE_LOW: "There is not enough room on this phone for this video. Free some space, then try again.",
    },
    unsupported: {
      title: "Offcut cannot run on this phone yet",
      reasons: {
        // §12.6: what an old Chrome lacks; then what the phone itself lacks.
        UNSUPPORTED_WEBCODECS: "Offcut needs an up-to-date Chrome. Update Chrome and open Offcut again.",
        UNSUPPORTED_THREADS: "Offcut needs an up-to-date Chrome. Update Chrome and open Offcut again.",
        UNSUPPORTED_WASM_SIMD: "Offcut needs an up-to-date Chrome. Update Chrome and open Offcut again.",
        UNSUPPORTED_STORAGE: "Chrome does not let Offcut keep your video on this phone. An incognito tab often does this.",
        UNSUPPORTED_H264_DECODE: "This phone cannot play the videos Offcut works with.",
        UNSUPPORTED_H264_ENCODE: "This phone cannot make the videos Offcut makes.",
        UNSUPPORTED_AAC_DECODE: "This phone cannot play the sound Offcut works with.",
        UNSUPPORTED_AAC_ENCODE: "This phone cannot make the sound of Offcut's videos.",
        UNSUPPORTED_LOW_MEMORY: "This phone has too little memory for Offcut.",
        UNSUPPORTED_WEBGPU: "This phone's graphics are not supported yet.",
      },
    },
    // P476 (D-1087): what this phone's own video hardware cannot play.
    rejections: {
      REJECT_FILE_SIZE: { action: "Trim it in your gallery, then choose it again." },
      REJECT_CONTAINER: { action: "Choose a video filmed with your phone's camera." },
      REJECT_CORRUPT: { action: "Choose another copy of it, or another video." },
      REJECT_NO_VIDEO: { action: "Choose the video itself." },
      REJECT_VIDEO_CODEC: { action: "Choose a video filmed with your phone's camera." },
      REJECT_NO_AUDIO: { action: "Film with the microphone on, then choose the new video." },
      REJECT_MULTI_AUDIO_TRACK: { title: "This video has more than one sound track", body: "Offcut takes videos with one.", action: "Choose another video." },
      REJECT_AUDIO_CODEC: { action: "Choose a video filmed with your phone's camera." },
      REJECT_DURATION: { action: "Trim it in your gallery, then choose it again." },
      REJECT_FRAME_RATE: { action: "In your camera's settings, choose fewer frames per second and film again." },
      REJECT_DECODE_UNSUPPORTED: { title: "This phone cannot play this video", body: "It uses settings this phone cannot decode.", action: "Choose a video filmed with your phone's camera." },
      REJECT_NO_SPEECH: { action: "Choose a video of you talking in English." },
      REJECT_RESOLUTION: {
        title: "This video is too large for this phone",
        body: "Film in 1080p.",
        action: "",
      },
      REJECT_HEVC: {
        title: "This phone cannot play this video",
        body: "It was filmed in HEVC.",
        action: "In your camera's settings, switch HEVC off and film again.",
      },
    },
  },
  convertCopy: { converting: (percent) => `Preparing your video… ${String(percent)}%` },
  // P490: what stops a long video before it is taken; nothing is dropped on a phone.
  longErrors: {
    E_SOURCE_READ: { action: "Choose it again to continue." },
    E_SOURCE_AUDIO: { action: "Choose a video filmed with your phone's camera." },
  },
  longPageDuration: { action: "Trim it in your gallery, then choose it again." },
  longRejections: {
    REJECT_HDR: {
      title: "This phone cannot play this HDR video",
      body: "In your camera's settings, switch HDR off and film again.",
    },
  },
  // P486 (§9.3): your own file.
  soundCopy: {
    states: { ownGone: "Your track is no longer on this phone." },
    own: { staysHere: "Your music stays on this phone.", noRoom: "There is not enough space on this phone for this file." },
  },
};

/** The body of a legal page's section, found by its heading: a section that is not in this build is passed over. */
export const phoneLegal: Partial<Record<LegalDoc, Readonly<Record<string, readonly string[]>>>> = {};

/** What Settings says about an anonymous event, found by the event's own name: the list is made from the server's (P492). */
export const phoneEvents: Partial<Record<(typeof ANALYTICS_EVENT_DOCS)[number]["name"], string>> = {
  upgrade_prompt: "That the month's free exports were used up, or that a free export was made, and whether you closed what was said about it.",
};

/** Three copies are spread into `messages` when that file is imported, so what is laid over them is laid there too. */
const SPREAD: readonly (readonly [from: object | undefined, into: object])[] = [
  [phoneOverlay.planFoundLines, messages.feed.eventFound],
  [phoneOverlay.planKindNames, messages.visuals.kind],
  [phoneOverlay.longRejections, messages.rejections],
];

/** Writes each string and function of `words` over the one of the same name; a name `copy` does not have is a mistake. */
export function layOver(copy: object, words: object): void {
  const target = copy as Record<string, unknown>;
  for (const [name, word] of Object.entries(words) as [string, unknown][]) {
    if (word === undefined) {
      continue;
    }
    const before = target[name];
    if (typeof word === "object" && word !== null && typeof before === "object" && before !== null) {
      layOver(before, word);
    } else if (typeof word === typeof before && (typeof word === "string" || typeof word === "function")) {
      target[name] = word;
    } else {
      throw new Error(`the phone's words name what the copy does not have: ${name}`);
    }
  }
}

/** Lays the phone's words over the copy. Called once, by the phone's boot. */
export function layPhoneWords(): void {
  layOver(COPY, phoneOverlay);
  for (const [from, into] of SPREAD) {
    if (from !== undefined) {
      layOver(into, from);
    }
  }
  for (const doc of ANALYTICS_EVENT_DOCS as readonly { name: keyof typeof phoneEvents; description: string }[]) {
    doc.description = phoneEvents[doc.name] ?? doc.description;
  }
  for (const [doc, bodies] of Object.entries(phoneLegal) as [LegalDoc, Readonly<Record<string, readonly string[]>>][]) {
    for (const section of messages.legal.docs[doc].sections as { heading: string; body: readonly string[] }[]) {
      section.body = bodies[section.heading] ?? section.body;
    }
  }
}

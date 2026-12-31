// App (docs/app §6.9, D-998, D-1036, D-1053): the words that are wrong on a phone, with their phone wording, keyed as the
// copy files are. The phone's boot lays them over the copy objects before the app starts; a computer never fetches this
// file. A key the copy file does not have fails the type check. Each prompt adds what its screens need (plan §12).
//
// Not reached, because these copy their words when their file is imported, before the boot runs: the five tab names,
// "Start over", the question after an export, the style cards, and `longStorageLowTitle`. `phone-overlay.test.ts`
// holds that no key here is one of them.

import { backgroundLegal } from "./background";
import { brandExport, brandForm, brandPrivacy, brandSwitch } from "./brand";
import { broll } from "./broll";
import { controlLegal, listNote, meterCopy, moreCard, pickerCopy, wishCard } from "./control";
import { cutsCopy } from "./cuts";
import { longCopy, longErrors, longPageDuration, longRejections } from "./long";
import { convertCopy, fasterCopy, latePlanCopy, lookCopy } from "./look";
import { type LegalDoc, messages } from "./messages";
import { audioQuotaCard } from "./meter";
import { CHARGED } from "./phone-legal-pay";
import { phoneWords } from "./phone-words";
import { planCopy, planFoundLines, planKindNames } from "./plan";
import { shortsCopy } from "./shorts";
import { soundCopy } from "./sound";
import { transcriptionCopy } from "./transcription";
import { ANALYTICS_EVENT_DOCS } from "../gen/api";

const MS_PER_SECOND = 1_000;

type Overlay<T> = {
  readonly [K in keyof T]?: T[K] extends string
    ? string
    : T[K] extends (...a: infer A) => string
      ? (...a: A) => string
      : // A function that answers a whole card.
        T[K] extends (...a: infer A) => infer R
        ? (...a: A) => { readonly [P in keyof R]: string }
        : // Never by place in a list: the legal sections move when a flag changes, so lists have `phoneLegal` and `phoneLists`.
          T[K] extends readonly unknown[]
          ? never
          : Overlay<T[K]>;
};

/** Every copy object a person can meet in the product; the landing page's and the link's are a computer's. */
const COPY = {
  messages,
  backgroundLegal,
  brandExport,
  brandForm,
  brandPrivacy,
  brandSwitch,
  broll,
  controlLegal,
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
  // B10 (D-1262): made on a computer alone, and said on the legal pages of both: words that are true on either.
  backgroundLegal: {
    leaves: "Never. Both stay on the device you made them on. The background is part of the videos you export.",
    page: "Your background picture and the cut-out of you are made and kept only on the device you make them on. They are never uploaded. When you export a video with a new background, that background is part of the video.",
  },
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
      E_ASR_RUNTIME: { action: "If it happens again, close Offcut and open it again." },
      E_ASR_OOM: { title: "Your phone ran out of memory", body: "Writing the captions needed more memory than this phone could give.", action: "Close other apps, then try again." },
      E_MODEL_STORAGE: { body: "There is no space left on this phone for the model's files.", action: "Free some space and try again." },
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
    settings: { events: { upgrade_prompt: "Free exports", capability_check: "Phone check" } },
    // P493. The month's end alone: what a paid plan has is not said on a phone (AP-1).
    export: { renderingLocally: "Everything is rendering on your phone.", lastFree: { body: "They come back on the 1st." } },
    dropZone: { prompt: (limits) => `Choose a video (up to ${String(limits.MAX_CLIP_DURATION / MS_PER_SECOND)} seconds, in English)` },
    // A phone's captions are always the cloud's (D-1031): that everything runs here would be untrue.
    processing: { reassure: "This usually takes a couple of minutes." },
    account: {
      deleteDialog: { body: phoneWords.account.ask.body },
      deleted: phoneWords.account.deleted,
    },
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
  convertCopy: {
    converting: (percent) => `Preparing your video… ${String(percent)}%`,
    unconvertible: (codec) => ({
      title: `This video is ${codec}`,
      body: `This video is ${codec}, common in YouTube downloads. This phone can't convert it.`,
      action: "Choose a video filmed with your phone's camera.",
    }),
  },
  transcriptionCopy: { processingCloud: "Your captions are being written in the cloud. Your video stays on your phone." },
  // P493 (§12.1): today's words of the long path; its screens are B8's.
  longCopy: {
    // Seen where the same video is asked for again (P507): Home has a button of its own for a new one.
    dropTitle: "Choose the video",
    dropHint: "The video stays on your phone. Its sound is sent to write the transcript.",
    gate: { sends: "Its sound is sent to be transcribed and is not kept. The video stays on your phone." },
    keepOpen: phoneWords.work.keepOpen,
    paused: { wake_lost: "Paused while your phone slept." },
    awaitingFile: "Choose the same video to continue. It was read where it is on your phone, so Offcut needs it again.",
    differentFile: "This is a different file. Choose the video you started with.",
  },
  wishCard: { waiting: "The transcript is ready. Tell us what you want, or tap Make shorts." },
  moreCard: { cut: "Offcut was closed while new shorts were being chosen. Tap Make shorts to go on." },
  pickerCopy: { help: "Tap a sentence to open it, then tap the first word. Do the same for the last word." },
  // What this person has is on the counter; the gate says where a request goes and when it comes back, on either plan.
  meterCopy: { gate: () => "Shorts from a long video use your requests for the month. They come back on the 1st." },
  broll: {
    stay: "Your clips stay on this phone.",
    // The scene says this both for a full video and for words that have a B-roll already (P499).
    noRoom: { too_many: "There is B-roll here already, or this video has all it can hold." },
    stock: {
      where: "Your search goes through our server to Pixabay. The clip comes from Pixabay to this phone, so Pixabay sees your internet address, as any website does.",
      unavailable: "The search got no answer. Tap Search again. Your own clips work.",
    },
    leaves: {
      searches: { leavesAsk: "The search words, to our server and Pixabay, when you search or tap a suggestion. They may start as words from your video. Not stored." },
    },
    legal: {
      searches:
        "When you search for stock video, the search words go through our server to Pixabay. We do not store them. Pixabay's pictures and videos come straight from Pixabay to your phone, so Pixabay sees your internet address, as any website does.",
    },
    // P496 ★: nobody exports a video again on a phone; it is filmed another way.
    box: {
      refused: {
        no_room: "Not enough space on this phone.",
        too_many_pixels: "This clip is too large for B-roll on a phone. Use one filmed in 1080p.",
        hdr: "This video is HDR. Use one filmed without HDR.",
      },
      notLasting: "Your phone may remove these when its storage is full.",
    },
  },
  brandPrivacy: {
    leaves: "Never. They stay on this phone. Your logo is part of the videos you export.",
    page: "Your logo, colours and font are kept on this phone only. They are never uploaded. When you export a video on Creator, your logo and colours are part of that video.",
  },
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

/** A piece of today's text, and what stands in its place on a phone. A piece that is not there is passed over; a test holds that each is. */
type Piece = readonly [today: string, phone: string];

/**
 * D-1234: a legal page's sections, found by their heading, and in each only the words that change. The rest of a section
 * is always the website's own, so a sentence that changes there changes here. The founder approves them at CP B.
 */
export const phoneLegal: Partial<Record<LegalDoc, Readonly<Record<string, readonly Piece[]>>>> = {
  terms: {
    "Your videos": [
      ["on your computer; when cloud captions are on, the sound of a clip is transcribed by our provider.", "on your phone; to make the captions, the sound of a video is transcribed by our provider."],
    ],
    "Plans and payment": [["The plans and prices are on the home page.", "The plans and their prices are on Offcut's website."]],
  },
  privacy: {
    "Your video": [
      ["in your browser, on your computer, and keeps", "on your phone, and keeps"],
      ["in that browser's storage. You can remove them by clearing this site's data in your browser.", "in Chrome's storage on your phone. You can remove them by clearing this site's data in Chrome."],
    ],
    "Cloud captions": [
      [
        'When you are signed in and "Cloud" captions are on, which is the default for an account, the sound of each clip you drop is compressed in your browser and sent',
        "On a phone, captions are written in the cloud, and you sign in for them. The sound of each video you choose is compressed on your phone and sent",
      ],
      // A phone has no such choice (D-1031).
      [
        'Choose "On device" before you drop a clip, and nothing of that clip leaves your computer. Without an account, everything runs on your computer.',
        "On a phone, captions cannot be written without sending the sound.",
      ],
    ],
    "What we collect today": [["kept in your browser.", "kept on your phone."]],
    Changes: [["leaves your computer.", "leaves your phone."]],
  },
  refunds: {
    // On a phone one cancels on `/plans`, in the browser (D-1235); the phone's account has no way to.
    Cancelling: [["from your account page.", "on the plans page of Offcut's website."]],
    // P531: the words that came with Creator's sale (`main`, 2026-12-30) say "when you buy it"; inside the app no
    // sentence names buying (D-996). The fact stays: when it is charged.
    "What you pay": [CHARGED],
  },
};

/** The rows and paragraphs of three other lists, each found by its own words. */
export const phoneLists: readonly Piece[] = [
  ['The sound of a clip, compressed, when "Cloud" captions are on (signed in only)', "The sound of a video, compressed, to write its captions (signed in only)"],
  [' Choose "On device" and nothing of the clip leaves', ""],
  ['when you press "Make shorts". Not stored', 'when you tap "Make shorts". Not stored'],
  ['before you press "Make shorts"', 'before you tap "Make shorts"'],
  ["Stays in this browser.", "Stays on this phone."],
  ["stay in this browser.", "stay on this phone."],
];

/** What Settings says about an anonymous event, found by the event's own name: the list is made from the server's (P492). */
export const phoneEvents: Partial<Record<(typeof ANALYTICS_EVENT_DOCS)[number]["name"], string>> = {
  capability_check: "Whether this phone can run Offcut and, if not, why, with the maker of the graphics chip, a rough memory size and the operating system family.",
  local_data_cleared: "That you cleared the data Offcut keeps on this phone.",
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

const inPlace = (text: string, pieces: readonly Piece[]): string => pieces.reduce((now, [today, phone]) => now.replace(today, () => phone), text);

/** Every string of a list, wherever it stands in it. */
function layPieces(list: object, pieces: readonly Piece[]): void {
  const target = list as Record<string, unknown>;
  for (const [name, value] of Object.entries(target)) {
    if (typeof value === "string") {
      target[name] = inPlace(value, pieces);
    } else if (typeof value === "object" && value !== null) {
      layPieces(value, pieces);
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
  for (const [doc, sections] of Object.entries(phoneLegal) as [LegalDoc, Readonly<Record<string, readonly Piece[]>>][]) {
    for (const { heading, body } of messages.legal.docs[doc].sections) {
      layPieces(body, sections[heading] ?? []);
    }
  }
  for (const list of [messages.settings.rows, controlLegal.rows, broll.legal.privacy.body]) {
    layPieces(list, phoneLists);
  }
}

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
    // An app that starts shows its colour, not a line on what it checks (§5a of B3; D-1088).
    capability: { checking: "" },
    // D-1031: only the captions' failure has this code on a phone, which never downloads the model.
    errors: {
      E_MODEL_DOWNLOAD: {
        title: "Offcut could not make captions",
        body: "Check your connection and try again.",
        action: "",
      },
    },
    // The link opened in Chrome, beside the app: the video waits in the app.
    callback: {
      returnToTab: "Go back to the Offcut app. Your video is waiting there.",
    },
    signIn: {
      sentBody: (email) => `We sent a sign-in link to ${email}. Open the link on this phone.`,
    },
    unsupported: {
      reasons: {
        UNSUPPORTED_LOW_MEMORY: "This phone has too little memory for Offcut.",
        UNSUPPORTED_WEBGPU: "This phone's graphics are not supported yet.",
      },
    },
    // P476 (D-1087): what this phone's own video hardware cannot play.
    rejections: {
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
  longRejections: {
    REJECT_HDR: {
      title: "This phone cannot play this HDR video",
      body: "In your camera's settings, switch HDR off and film again.",
    },
  },
};

/** The body of a legal page's section, found by its heading: a section that is not in this build is passed over. */
export const phoneLegal: Partial<Record<LegalDoc, Readonly<Record<string, readonly string[]>>>> = {};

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
  for (const [doc, bodies] of Object.entries(phoneLegal) as [LegalDoc, Readonly<Record<string, readonly string[]>>][]) {
    for (const section of messages.legal.docs[doc].sections as { heading: string; body: readonly string[] }[]) {
      section.body = bodies[section.heading] ?? section.body;
    }
  }
}

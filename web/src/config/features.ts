// The release's feature flags (TS §41.3.1). Built by the cloud transcription
// release with one flag; V6.1 adds its two (v6.1implementation D-393). A flag
// comes from a build-time define that `vite.config.ts` sets, never from the
// network. **Every flag takes its default unless the build names it:**
// `OFFCUT_FEATURES_ON` (a comma list) turns flags on, `OFFCUT_FEATURES_OFF`
// turns them off. `cloud_transcribe` defaults on, as since the cloud release
// (cloudimplementation D-365): a redeploy with
// `OFFCUT_FEATURES_OFF=cloud_transcribe` removes the cloud card and path. The
// V6.x flags default off, so a merge ships them dark (BP §8A.0 step 5).
// V6.2 adds `ai_plan` and `motion` (v6.2implementation D-443).
// V6.4 adds `opus_audio` (v6.4implementation D-562, F-2), off by default.
// V6.4 adds `director` (v6.4implementation §2.3, D-588), off by default; it needs `cuts`.
// V6.5 adds `vision` (v6.5implementation §2.3, D-624), off by default; it needs no other flag.
// V6.9 adds `shorts_control` (v6.9implementation D-922), off by default; it needs `long_video` and `director`.

export type FeatureFlags = {
  /** The transcription card in the drop zone, and the cloud path of `run-pipeline.ts`. */
  readonly cloud_transcribe: boolean;
  /** V6.1: the long page `/app/long`, its link on `/app`, and "Make shorts from it" (DC-1). */
  readonly long_video: boolean;
  /** V6.1: 4K and decodable HEVC on the clip page, and its 16 GB file limit (DC-2, DC-3). */
  readonly high_res: boolean;
  /** V6.2: the plan request, its settings switch, the text extras panel (v6.2implementation D-443). */
  readonly ai_plan: boolean;
  /** V6.2: the camera drift, the Enhance panel and `lvl48` (D-443). */
  readonly motion: boolean;
  /** V6.3: cuts in the pipeline: the rules' and the model's cuts on a cut map (v6.3implementation §2.3, DC-21). */
  readonly cuts: boolean;
  /** V6.4: an MP4 with Opus sound routes like AAC where the browser can decode it (v6.4implementation D-562, DC-23). */
  readonly opus_audio: boolean;
  /** V6.4: the Director's stages on `/app/long`: a job started at the gate chooses its shorts (v6.4implementation §2.3, D-600). Needs `cuts` (D-588). */
  readonly director: boolean;
  /**
   * V6.5: face-tracked framing: the vision worker, a clip's pass and its framed scene (v6.5implementation §2.3).
   * Off: no vision worker is made, no model or runtime file is fetched, and a stored path is not read.
   */
  readonly vision: boolean;
  /**
   * V6.6b: the finished look: catalog 4's cards, the glass, the caption presets, the big emoji, the reveal,
   * the progress bar, the end card and the shapes (v6.6bimplementation D-658). It needs no other flag.
   * Off: catalog 2 is asked for and validated against, no new preset is offered, a clip's `look` is never
   * set and a stored one is not drawn: the product is V6.5.1's.
   */
  readonly finished_look: boolean;
  /**
   * V6.7: sound: music under the voice and a sound on each thing the look draws, the Music and Sound
   * effects rows, your own music file (v6.7implementation D-726). It needs `finished_look` (the cues come
   * from what the look draws). Off: nothing of V6.7's sound is fetched, computed, written or offered, and
   * every clip plays and exports its voice as V6.6b did.
   */
  readonly music: boolean;
  /**
   * The Link release (docs/link/linkimplementation.md D-782): a YouTube link pasted on the long page becomes
   * shorts, through the Offcut Helper on the person's own computer. It needs `long_video` and `director` (the
   * link enters the long path). Off: nothing of it is fetched, computed, written or offered (D-783).
   */
  readonly link_source: boolean;
  /**
   * V6.8: B-roll from the person's own clips, by hand and by the AI, the zoom where two moments join, and
   * their sounds (docs/v6.8/v6.8implementation.md D-840). It needs `music` (the sounds). Off: nothing of it is
   * fetched, computed, written or offered, and a stored B-roll is not drawn.
   */
  readonly layers: boolean;
  /**
   * V6.8: the picker's "Stock" tab, a search of Pixabay a person makes, and the AI's suggested words (D-841).
   * It needs `layers`, and can be turned off alone.
   */
  readonly stock_broll: boolean;
  /**
   * V6.9: control over which shorts a long video gives: the wish card, "Ask for more", the hand picker, and
   * the page's counter of the month's limits (docs/v6.9/v6.9implementation.md D-922). It needs `long_video`
   * and `director` (the control is on the long path). Off: nothing of it is fetched, computed, written or offered.
   */
  readonly shorts_control: boolean;
  /**
   * V6.10: a person's brand on every short: two colours, one of Offcut's five fonts, a small logo
   * (docs/v6.10/v6.10implementation.md D-1100). It needs `finished_look` (the styles and cards it colours).
   * Off: nothing of it is fetched, computed, written or offered, and a stored kit is not drawn.
   */
  readonly brand_kit: boolean;
  /**
   * V6.11: a new background behind the person of a short, made on their own computer
   * (docs/v6.11/v6.11implementation.md D-1160). It needs `finished_look` and no other flag. Off: nothing of it
   * is fetched, computed, written or offered, and a stored background is not shown.
   */
  readonly new_background: boolean;
  /**
   * V6.11: the opening title behind the person's head (D-1160). It needs `finished_look`; it does not need
   * `new_background`: it works on a short's own room. Off: nothing of it is fetched, computed, written or offered.
   */
  readonly words_behind: boolean;
  /**
   * App: Offcut on an Android phone, in its own screens (docs/app/appimplementation.md D-986). It needs ten
   * others, named in `PHONE_NEEDS`. Off, and on a computer: nothing of it is fetched, computed, written or offered.
   */
  readonly phone: boolean;
};

export type FeatureName = keyof FeatureFlags;

/** Each flag's value when the build names it in neither list. */
export const DEFAULTS: FeatureFlags = Object.freeze({
  cloud_transcribe: true,
  long_video: false,
  high_res: false,
  ai_plan: false,
  motion: false,
  cuts: false,
  opus_audio: false,
  director: false,
  vision: false,
  finished_look: false,
  music: false,
  link_source: false,
  layers: false,
  stock_broll: false,
  shorts_control: false,
  brand_kit: false,
  new_background: false,
  words_behind: false,
  phone: false,
});

/** App (D-986): what the phone's screens are made of; a build with `phone` and without one of these stops. */
const PHONE_NEEDS = [
  "high_res",
  "director",
  "long_video",
  "cuts",
  "finished_look",
  "music",
  "cloud_transcribe",
  "shorts_control",
  "layers",
  "stock_broll",
] as const satisfies readonly (keyof FeatureFlags)[];

const NAMES = Object.keys(DEFAULTS) as readonly FeatureName[];

function isName(name: string): name is FeatureName {
  return (NAMES as readonly string[]).includes(name);
}

function listed(list: string | undefined, variable: string): Set<FeatureName> {
  const names = new Set<FeatureName>();
  for (const raw of (list ?? "").split(",")) {
    const name = raw.trim();
    if (name === "") {
      continue;
    }
    if (!isName(name)) {
      throw new Error(`${variable} names an unknown flag: ${name}`);
    }
    names.add(name);
  }
  return names;
}

/**
 * The build's flags: the defaults, with the names in `on` turned on and those
 * in `off` turned off. An unknown name, or a name in both lists, stops the build.
 */
export function featureFlags(on: string | undefined, off: string | undefined): FeatureFlags {
  const turnOn = listed(on, "OFFCUT_FEATURES_ON");
  const turnOff = listed(off, "OFFCUT_FEATURES_OFF");
  for (const name of turnOn) {
    if (turnOff.has(name)) {
      throw new Error(`OFFCUT_FEATURES_ON and OFFCUT_FEATURES_OFF both name ${name}`);
    }
  }
  const value = (name: FeatureName): boolean => (turnOn.has(name) ? true : turnOff.has(name) ? false : DEFAULTS[name]);
  // V6.4 (D-588): shorts take the cuts path, so a build with `director` and without `cuts` stops, as an unknown name does.
  if (value("director") && !value("cuts")) {
    throw new Error("director needs cuts: a build that turns director on must have cuts on (D-588)");
  }
  // V6.7 (D-726): the sound's cues come from what the look draws, so `music` without `finished_look` stops the build.
  if (value("music") && !value("finished_look")) {
    throw new Error("music needs finished_look: a build that turns music on must have finished_look on (D-726)");
  }
  // The Link release (D-782): a link's video enters the long path, so a build without it, or without the Director, stops.
  if (value("link_source") && !(value("long_video") && value("director"))) {
    throw new Error("link_source needs long_video and director (D-782)");
  }
  // V6.8 (D-840, D-841): the B-roll's sounds are the sound release's, and stock is a tab of the B-roll's picker.
  if (value("layers") && !value("music")) {
    throw new Error("layers needs music: a build that turns layers on must have music on (D-840)");
  }
  if (value("stock_broll") && !value("layers")) {
    throw new Error("stock_broll needs layers: a build that turns stock_broll on must have layers on (D-841)");
  }
  // V6.9 (D-922): the control chooses the shorts of a long video, so a build without the long page, or without the Director, stops.
  if (value("shorts_control") && !(value("long_video") && value("director"))) {
    throw new Error("shorts_control needs long_video and director (D-922)");
  }
  // V6.10 (D-1100): the kit colours what the finished look draws, so a build without the look stops.
  if (value("brand_kit") && !value("finished_look")) {
    throw new Error("brand_kit needs finished_look: a build that turns brand_kit on must have finished_look on (D-1100)");
  }
  // V6.11 (D-1160): both work on what the finished look draws, so a build with either and without the look stops. Neither needs the other.
  for (const name of ["new_background", "words_behind"] as const) {
    if (value(name) && !value("finished_look")) {
      throw new Error(`${name} needs finished_look: a build that turns ${name} on must have finished_look on (D-1160)`);
    }
  }
  // App (D-986): the phone's screens stand on ten flags; the first one missing is named.
  const missing = value("phone") ? PHONE_NEEDS.find((name) => !value(name)) : undefined;
  if (missing !== undefined) {
    throw new Error(`phone needs ${missing}: a build that turns phone on must have ${missing} on (D-986)`);
  }
  return {
    cloud_transcribe: value("cloud_transcribe"),
    long_video: value("long_video"),
    high_res: value("high_res"),
    ai_plan: value("ai_plan"),
    motion: value("motion"),
    cuts: value("cuts"),
    opus_audio: value("opus_audio"),
    director: value("director"),
    vision: value("vision"),
    finished_look: value("finished_look"),
    music: value("music"),
    link_source: value("link_source"),
    layers: value("layers"),
    stock_broll: value("stock_broll"),
    shorts_control: value("shorts_control"),
    brand_kit: value("brand_kit"),
    new_background: value("new_background"),
    words_behind: value("words_behind"),
    phone: value("phone"),
  };
}

// Absent where no bundler ran (Vitest, and the e2e suites importing files in Node).
declare const __OFFCUT_FEATURES__: FeatureFlags | undefined;

export const FEATURES: FeatureFlags = Object.freeze(
  typeof __OFFCUT_FEATURES__ === "undefined" ? DEFAULTS : { ...DEFAULTS, ...__OFFCUT_FEATURES__ },
);

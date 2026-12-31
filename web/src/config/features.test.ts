import { describe, expect, it } from "vitest";

import { DEFAULTS, FEATURES, featureFlags } from "./features";

// v6.1implementation D-393: each flag has a default, and the V6.x flags default off.
describe("feature flags", () => {
  it("default to cloud on and the V6.x flags off, as the production build has them", () => {
    // V6.2 (D-443, D-440 (18)): the two new flags join, off.
    expect(DEFAULTS).toEqual({ cloud_transcribe: true, long_video: false, high_res: false, ai_plan: false, motion: false, cuts: false, opus_audio: false, director: false, vision: false, finished_look: false, music: false, link_source: false, layers: false, stock_broll: false, shorts_control: false, brand_kit: false, new_background: false, words_behind: false, phone: false });
    expect(featureFlags(undefined, undefined)).toEqual(DEFAULTS);
    expect(featureFlags("", " , ")).toEqual(DEFAULTS);
    // No bundler ran: the defaults.
    expect(FEATURES).toEqual(DEFAULTS);
  });

  it("turns flags on and off by name", () => {
    expect(featureFlags("long_video,high_res", undefined)).toEqual({
      cloud_transcribe: true,
      long_video: true,
      high_res: true,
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
    expect(featureFlags(" high_res ", "cloud_transcribe")).toEqual({
      cloud_transcribe: false,
      long_video: false,
      high_res: true,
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
    expect(featureFlags(undefined, "cloud_transcribe").cloud_transcribe).toBe(false);
  });

  it("V6.2: ai_plan and motion are names a build can turn on, each alone (D-443, D-444)", () => {
    expect(featureFlags("long_video,high_res,ai_plan,motion", undefined)).toEqual({
      cloud_transcribe: true,
      long_video: true,
      high_res: true,
      ai_plan: true,
      motion: true,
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
    expect(featureFlags("ai_plan", undefined)).toEqual({ ...DEFAULTS, ai_plan: true });
    expect(featureFlags("motion", undefined)).toEqual({ ...DEFAULTS, motion: true });
    expect(() => featureFlags("ai_plan", "ai_plan")).toThrow("both name ai_plan");
  });

  // V6.3 (§2.3, DC-21): `cuts` joins, off; `build:e2e:flags` names it with the V6.2 flags.
  it("V6.3: cuts is a name a build can turn on, alone or with the others", () => {
    expect(DEFAULTS.cuts).toBe(false);
    expect(featureFlags("cuts", undefined)).toEqual({ ...DEFAULTS, cuts: true });
    expect(featureFlags("long_video,high_res,ai_plan,motion,cuts", undefined)).toEqual({
      cloud_transcribe: true,
      long_video: true,
      high_res: true,
      ai_plan: true,
      motion: true,
      cuts: true,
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
    expect(() => featureFlags("cuts", "cuts")).toThrow("both name cuts");
  });

  // V6.4 (D-562, F-2): `opus_audio` joins, off; `build:e2e:flags` names it with the V6.3 flags.
  it("V6.4: opus_audio is a name a build can turn on, alone or with the others", () => {
    expect(DEFAULTS.opus_audio).toBe(false);
    expect(featureFlags("opus_audio", undefined)).toEqual({ ...DEFAULTS, opus_audio: true });
    expect(featureFlags("long_video,high_res,ai_plan,motion,cuts,opus_audio", undefined)).toEqual({
      cloud_transcribe: true,
      long_video: true,
      high_res: true,
      ai_plan: true,
      motion: true,
      cuts: true,
      opus_audio: true,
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
    expect(() => featureFlags("opus_audio", "opus_audio")).toThrow("both name opus_audio");
  });

  // V6.4 (§2.3, D-588): `director` joins, off; a build may turn it on only with `cuts`.
  it("V6.4: director is a name a build can turn on with cuts, and a build with director and without cuts stops", () => {
    expect(DEFAULTS.director).toBe(false);
    expect(featureFlags("cuts,director", undefined)).toEqual({ ...DEFAULTS, cuts: true, director: true });
    expect(featureFlags("long_video,high_res,ai_plan,motion,cuts,opus_audio,director", undefined)).toEqual({
      cloud_transcribe: true,
      long_video: true,
      high_res: true,
      ai_plan: true,
      motion: true,
      cuts: true,
      opus_audio: true,
      director: true,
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
    // Stops as an unknown name does: alone, with every other flag, or with cuts turned off by name.
    expect(() => featureFlags("director", undefined)).toThrow("director needs cuts");
    expect(() => featureFlags("long_video,high_res,ai_plan,motion,opus_audio,director", undefined)).toThrow("director needs cuts");
    expect(() => featureFlags("director", "cuts")).toThrow("director needs cuts");
    expect(() => featureFlags("director", "director")).toThrow("both name director");
    // Off by name, or with cuts alone, is any build of today.
    expect(featureFlags("cuts", "director")).toEqual({ ...DEFAULTS, cuts: true });
  });

  // V6.5 (§2.3, D-624): `vision` joins, off; it needs no other flag, and it is not in `build:e2e:flags`' list.
  it("V6.5: vision is a name a build can turn on, alone or with the others", () => {
    expect(DEFAULTS.vision).toBe(false);
    expect(featureFlags("vision", undefined)).toEqual({ ...DEFAULTS, vision: true });
    expect(featureFlags("long_video,high_res,ai_plan,motion,cuts,opus_audio,director,vision", undefined)).toEqual({
      cloud_transcribe: true,
      long_video: true,
      high_res: true,
      ai_plan: true,
      motion: true,
      cuts: true,
      opus_audio: true,
      director: true,
      vision: true,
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
    expect(featureFlags("cuts,director", "vision")).toEqual({ ...DEFAULTS, cuts: true, director: true });
    expect(() => featureFlags("vision", "vision")).toThrow("both name vision");
  });

  // V6.6b (D-658, D-659): `finished_look` joins, off; it needs no other flag; `build:e2e:look` is the vision build's list plus it.
  it("V6.6b: finished_look is a name a build can turn on, alone or with the others", () => {
    expect(DEFAULTS.finished_look).toBe(false);
    expect(featureFlags("finished_look", undefined)).toEqual({ ...DEFAULTS, finished_look: true });
    expect(featureFlags("long_video,high_res,ai_plan,motion,cuts,opus_audio,director,vision,finished_look", undefined)).toEqual({
      cloud_transcribe: true,
      long_video: true,
      high_res: true,
      ai_plan: true,
      motion: true,
      cuts: true,
      opus_audio: true,
      director: true,
      vision: true,
      finished_look: true,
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
    // The vision build's list leaves it off: `dist-vision` is the flag-off arm.
    expect(featureFlags("long_video,high_res,ai_plan,motion,cuts,opus_audio,director,vision", undefined).finished_look).toBe(false);
    expect(featureFlags("vision", "finished_look")).toEqual({ ...DEFAULTS, vision: true });
    expect(() => featureFlags("finished_look", "finished_look")).toThrow("both name finished_look");
  });

  // V6.7 (D-726, D-727): `music` joins, off; a build may turn it on only with `finished_look`; `build:e2e:sound` is the look build's list plus it.
  it("V6.7: music is a name a build can turn on with finished_look, and a build with music and without finished_look stops", () => {
    expect(DEFAULTS.music).toBe(false);
    expect(featureFlags("finished_look,music", undefined)).toEqual({ ...DEFAULTS, finished_look: true, music: true });
    expect(featureFlags("long_video,high_res,ai_plan,motion,cuts,opus_audio,director,vision,finished_look,music", undefined)).toEqual({
      cloud_transcribe: true,
      long_video: true,
      high_res: true,
      ai_plan: true,
      motion: true,
      cuts: true,
      opus_audio: true,
      director: true,
      vision: true,
      finished_look: true,
      music: true,
      link_source: false,
      layers: false,
      stock_broll: false,
      shorts_control: false,
      brand_kit: false,
      new_background: false,
      words_behind: false,
      phone: false,
    });
    // Stops as an unknown name does: alone, with every other flag, or with finished_look turned off by name.
    expect(() => featureFlags("music", undefined)).toThrow("music needs finished_look");
    expect(() => featureFlags("long_video,high_res,ai_plan,motion,cuts,opus_audio,director,vision,music", undefined)).toThrow("music needs finished_look");
    expect(() => featureFlags("music", "finished_look")).toThrow("music needs finished_look");
    expect(() => featureFlags("music", "music")).toThrow("both name music");
    // The look build's list leaves it off (`dist-look` is the flag-off arm), and off by name is any build of today.
    expect(featureFlags("long_video,high_res,ai_plan,motion,cuts,opus_audio,director,vision,finished_look", undefined).music).toBe(false);
    expect(featureFlags("finished_look", "music")).toEqual({ ...DEFAULTS, finished_look: true });
  });

  // The Link release (D-782): `link_source` joins, off; it needs `long_video` and `director`; `build:e2e:link` is the sound build's list plus it.
  it("Link: link_source is a name a build can turn on with long_video and director, and stops without either", () => {
    const sound = "long_video,high_res,ai_plan,motion,cuts,opus_audio,director,vision,finished_look,music";
    expect(DEFAULTS.link_source).toBe(false);
    expect(featureFlags(sound, undefined).link_source).toBe(false);
    expect(featureFlags(`${sound},link_source`, undefined)).toEqual({ ...featureFlags(sound, undefined), link_source: true });
    expect(featureFlags("long_video,cuts,director,link_source", undefined)).toEqual({ ...DEFAULTS, long_video: true, cuts: true, director: true, link_source: true });
    // Alone, without long_video, without director, or with either turned off by name.
    expect(() => featureFlags("link_source", undefined)).toThrow("link_source needs long_video and director (D-782)");
    expect(() => featureFlags("cuts,director,link_source", undefined)).toThrow("link_source needs long_video and director (D-782)");
    expect(() => featureFlags("long_video,link_source", undefined)).toThrow("link_source needs long_video and director (D-782)");
    expect(() => featureFlags("cuts,director,link_source", "long_video")).toThrow("link_source needs long_video and director (D-782)");
    expect(() => featureFlags("long_video,link_source", "director")).toThrow("link_source needs long_video and director (D-782)");
    expect(() => featureFlags("link_source", "link_source")).toThrow("both name link_source");
  });

  // V6.8 (D-840, D-841, D-844): `layers` and `stock_broll` join, off; `build:e2e:layers` is the link build's list plus both.
  it("V6.8: layers is a name a build can turn on with music, and stock_broll with layers; either without its base stops", () => {
    const link = "long_video,high_res,ai_plan,motion,cuts,opus_audio,director,vision,finished_look,music,link_source";
    expect(DEFAULTS.layers).toBe(false);
    expect(DEFAULTS.stock_broll).toBe(false);
    expect(featureFlags(link, undefined)).toMatchObject({ layers: false, stock_broll: false });
    expect(featureFlags(`${link},layers`, undefined)).toEqual({ ...featureFlags(link, undefined), layers: true });
    expect(featureFlags(`${link},layers,stock_broll`, undefined)).toEqual({ ...featureFlags(link, undefined), layers: true, stock_broll: true });
    expect(featureFlags("finished_look,music,layers", undefined)).toEqual({ ...DEFAULTS, finished_look: true, music: true, layers: true });
    expect(() => featureFlags("layers", undefined)).toThrow("layers needs music");
    expect(() => featureFlags("finished_look,layers", undefined)).toThrow("layers needs music");
    expect(() => featureFlags("finished_look,layers", "music")).toThrow("layers needs music");
    expect(() => featureFlags(`${link},stock_broll`, undefined)).toThrow("stock_broll needs layers");
    expect(() => featureFlags(`${link},stock_broll`, "layers")).toThrow("stock_broll needs layers");
    expect(() => featureFlags("layers", "layers")).toThrow("both name layers");
    // Stock alone can be turned off again: the roll-back's first step.
    expect(featureFlags(`${link},layers`, "stock_broll")).toEqual(featureFlags(`${link},layers`, undefined));
  });

  // V6.9 (D-922): `shorts_control` joins, off; `build:e2e:control` is the layers build's list plus it.
  it("V6.9: shorts_control is a name a build can turn on with long_video and director, and stops without either", () => {
    const layers = "long_video,high_res,ai_plan,motion,cuts,opus_audio,director,vision,finished_look,music,link_source,layers,stock_broll";
    expect(DEFAULTS.shorts_control).toBe(false);
    expect(featureFlags(layers, undefined).shorts_control).toBe(false);
    expect(featureFlags(`${layers},shorts_control`, undefined)).toEqual({ ...featureFlags(layers, undefined), shorts_control: true });
    expect(featureFlags("long_video,cuts,director,shorts_control", undefined)).toEqual({ ...DEFAULTS, long_video: true, cuts: true, director: true, shorts_control: true });
    expect(() => featureFlags("shorts_control", undefined)).toThrow("shorts_control needs long_video and director (D-922)");
    expect(() => featureFlags("cuts,director,shorts_control", undefined)).toThrow("shorts_control needs long_video and director (D-922)");
    expect(() => featureFlags("long_video,shorts_control", undefined)).toThrow("shorts_control needs long_video and director (D-922)");
    expect(() => featureFlags("cuts,director,shorts_control", "long_video")).toThrow("shorts_control needs long_video and director (D-922)");
    expect(() => featureFlags("long_video,cuts,shorts_control", "director")).toThrow("shorts_control needs long_video and director (D-922)");
    expect(() => featureFlags("shorts_control", "shorts_control")).toThrow("both name shorts_control");
    // Named off, it is off and the layers build's flags stay.
    expect(featureFlags(layers, "shorts_control")).toEqual(featureFlags(layers, undefined));
  });

  // V6.10 (D-1100): `brand_kit` joins, off; `build:e2e:brand` is the control build's list plus it.
  it("V6.10: brand_kit is a name a build can turn on with finished_look, and stops without it", () => {
    const control = "long_video,high_res,ai_plan,motion,cuts,opus_audio,director,vision,finished_look,music,link_source,layers,stock_broll,shorts_control";
    expect(DEFAULTS.brand_kit).toBe(false);
    expect(featureFlags(control, undefined).brand_kit).toBe(false);
    expect(featureFlags(`${control},brand_kit`, undefined)).toEqual({ ...featureFlags(control, undefined), brand_kit: true });
    expect(featureFlags("finished_look,brand_kit", undefined)).toEqual({ ...DEFAULTS, finished_look: true, brand_kit: true });
    expect(() => featureFlags("brand_kit", undefined)).toThrow("brand_kit needs finished_look");
    expect(() => featureFlags("brand_kit", "finished_look")).toThrow("brand_kit needs finished_look");
    expect(() => featureFlags("brand_kit", "brand_kit")).toThrow("both name brand_kit");
    // Named off, it is off and the control build's flags stay.
    expect(featureFlags(control, "brand_kit")).toEqual(featureFlags(control, undefined));
  });

  // App (D-986): `phone` joins, off; `build:e2e:phone` is the control build's list plus it, and each of its ten bases is needed.
  it("App: phone is a name a build can turn on with its ten flags, and stops by the name of a missing one", () => {
    const needed = ["high_res", "director", "long_video", "cuts", "finished_look", "music", "shorts_control", "layers", "stock_broll"];
    const control = `${needed.join(",")},ai_plan,motion,opus_audio,vision,link_source`;
    expect(DEFAULTS.phone).toBe(false);
    expect(featureFlags(control, undefined).phone).toBe(false);
    expect(featureFlags(`${control},phone`, undefined)).toEqual({ ...featureFlags(control, undefined), phone: true });
    // The ten and nothing else: the plan, the motion, the opus sound, the vision and the link are not among them.
    expect(featureFlags(`${needed.join(",")},phone`, undefined).phone).toBe(true);
    // Without one of them, the rules of the older flags may speak first; where they are quiet, `phone` names it.
    for (const name of ["high_res", "finished_look", "music", "shorts_control", "layers", "stock_broll"]) {
      const rest = needed.filter((n) => n !== name && !(name === "finished_look" && ["music", "layers", "stock_broll"].includes(n)) && !(name === "music" && ["layers", "stock_broll"].includes(n)) && !(name === "layers" && n === "stock_broll"));
      expect(() => featureFlags(`${rest.join(",")},phone`, undefined)).toThrow(`phone needs ${name}:`);
    }
    expect(() => featureFlags("high_res,phone", undefined)).toThrow("phone needs director:");
    expect(() => featureFlags("high_res,cuts,director,phone", undefined)).toThrow("phone needs long_video:");
    for (const name of ["cuts", "director", "long_video"]) {
      expect(() => featureFlags(`${needed.filter((n) => n !== name).join(",")},phone`, undefined)).toThrow("needs");
    }
    // `cloud_transcribe` is on by default: only turned off by name can it be missing.
    expect(() => featureFlags(`${control},phone`, "cloud_transcribe")).toThrow("phone needs cloud_transcribe:");
    expect(() => featureFlags("phone", "phone")).toThrow("both name phone");
    // Named off, it is off and the control build's flags stay: the roll-back.
    expect(featureFlags(control, "phone")).toEqual(featureFlags(control, undefined));
  });

  it("stops the build on an unknown name or a name in both lists", () => {
    expect(() => featureFlags("long_videos", undefined)).toThrow("OFFCUT_FEATURES_ON names an unknown flag: long_videos");
    expect(() => featureFlags(undefined, "hdr")).toThrow("OFFCUT_FEATURES_OFF names an unknown flag: hdr");
    expect(() => featureFlags("high_res", "high_res")).toThrow("both name high_res");
  });

  // V6.11 (D-1160): two flags join, off; each needs `finished_look`, neither needs the other; `build:e2e:room` names both.
  it.each(["new_background", "words_behind"] as const)("V6.11: %s is a name a build can turn on alone with finished_look, and one without it stops", (name) => {
    expect(DEFAULTS[name]).toBe(false);
    expect(featureFlags(`finished_look,${name}`, undefined)).toEqual({ ...DEFAULTS, finished_look: true, [name]: true });
    expect(() => featureFlags(name, undefined)).toThrow(`${name} needs finished_look`);
    expect(() => featureFlags(name, "finished_look")).toThrow(`${name} needs finished_look`);
    expect(() => featureFlags(`finished_look,${name}`, name)).toThrow(`both name ${name}`);
  });

  it("V6.11: the live flags with both on: every flag is on", () => {
    const all = Object.keys(DEFAULTS).filter((name) => name !== "cloud_transcribe").join(",");
    expect(Object.values(featureFlags(all, undefined)).every((on) => on)).toBe(true);
  });
});

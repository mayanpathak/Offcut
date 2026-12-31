// V6.7 (v6.7implementation D-756, D-757, D-772): a clip's stereo program,
// made on the page and never stored. From the voice program the caller made
// exactly as today (`readProgram` or `programOn`), the clip's `Sound`, its
// track (`sound-store` + `decode`, held in memory for the open clip), the
// scene's cues (`soundCues`, unless the effects are off) and the pack, the
// audio worker's `mixProgram` makes the left and right planes.
//
// The identity path (no flag, `Sound` none, or both switches off) returns
// `undefined` and asks nothing of any worker: the caller plays and exports
// today's mono program. Any failure on the way returns `{ fallback }` with its
// reason, and the caller goes on with the voice alone: a render never fails
// because of this release.

import { FEATURES, type FeatureFlags } from "../config/features";
import type { ClipId, CueSound, Sound, SoundCue, TrackRef } from "../gen/domain";
import { type DecodedTrack, decodeStereo, libraryMusic, packIndex, type PackSound, type Stereo } from "../sound/decode";
import { libraryTrack } from "../sound/library";
import { packFile, type SoundFile, trackFile } from "../sound/sound-store";
import { type Cancelled, pool, whenFree } from "../workers/pool";
import { type OwnMusic, ownMusicOf } from "./own-music";
import { soundParts } from "./phone-video";
import { effectiveSound, isSilent, soundAsPlayed } from "./sound-defaults";

type MixRequest = Parameters<typeof pool.audio.mixProgram>[0];
type MixAnswer = Exclude<Awaited<ReturnType<typeof pool.audio.mixProgram>>, Cancelled>;
type MixMusic = NonNullable<MixRequest["music"]>;
type MixSound = MixRequest["sounds"][number];

/** Why a clip with sound goes out with the voice alone (D-772). */
export type SoundFallback =
  /** Music is on, no track is chosen and there is no suggestion (P349b: the render worker could not answer). */
  | "no_track"
  /** Your own track is not on this computer, and no suggestion can play in its place (D-753). */
  | "own_track"
  /** The track or the pack could not be downloaded, or not checked (D-754). */
  | "download"
  /** The track or the pack could not be decoded. */
  | "decode"
  /** The scene's cue list could not be had. */
  | "cues"
  /** The mix failed. */
  | "mix"
  /** The caller's signal ended the work. */
  | "aborted";

/** The stereo program, and what the summary says of it. */
export type StereoProgram = {
  left: Float32Array<ArrayBuffer>;
  right: Float32Array<ArrayBuffer>;
  /** The track under the voice, when the music is on: the library id, or `own:<sha16>` (D-762). */
  trackId?: string;
  /** Your own track is no longer on this computer: the suggestion plays in its place (D-753). */
  ownGone?: true;
  /** The sounds placed. */
  effects: number;
  /** V6.7 QT5: the sound effects are on and could not be had (the pack, the cue list): the music is under the voice without them. */
  effectsGone?: true;
  /** The track was fitted by time (its decode differed from the manifest's by more than a frame, D-733). */
  byTime: boolean;
};

export type SoundProgramResult = StereoProgram | { fallback: SoundFallback };

export type SoundProgramDeps = {
  flags: Pick<FeatureFlags, "music">;
  trackFile: (id: string, signal: AbortSignal) => Promise<SoundFile>;
  packFile: (signal: AbortSignal) => Promise<SoundFile>;
  decode: (bytes: Uint8Array<ArrayBuffer>) => Promise<Stereo>;
  soundCues: () => Promise<SoundCue[] | Cancelled>;
  mixProgram: (p: MixRequest) => Promise<MixAnswer | Cancelled>;
  /** V6.7 (P349b, D-753): the sound with its track as played: no track is the suggestion's first. Absent: as stored. */
  asPlayed?: (clipId: ClipId, sound: Sound) => Promise<Sound>;
  /** V6.7 (P353, D-739): your own track's kept PCM and loudness, or none when it is gone. Absent: none. */
  ownMusic?: (id: string) => Promise<OwnMusic | undefined>;
};

/** The hex digits of your own track's id in `trackId` and the summary's label (D-762). */
const OWN_ID_HEX = 16;

/** What a stage gives: its value, or why the clip goes out with the voice alone. */
type Staged<T> = { ok: T } | { fallback: SoundFallback };

/** A worker's answer in a buffer of its own, which this thread can hand on. */
function owned(pcm: Float32Array): Float32Array<ArrayBuffer> {
  const { buffer } = pcm;
  if (!(buffer instanceof ArrayBuffer)) {
    throw new Error("PCM from a worker is not in a buffer of its own");
  }
  return new Float32Array(buffer, pcm.byteOffset, pcm.length);
}

function unavailable(file: Exclude<SoundFile, { bytes: unknown }>, signal: AbortSignal): SoundFallback {
  return signal.aborted || file.unavailable === "aborted" ? "aborted" : "download";
}

export function createSoundProgram(deps: SoundProgramDeps): {
  soundProgramOn: (
    clipId: ClipId,
    o: { stored: Sound | undefined; prog48: Float32Array; signal: AbortSignal; onReads?: () => void; onCues?: (cues: readonly SoundCue[] | undefined) => void },
  ) => Promise<SoundProgramResult | undefined>;
} {
  /** The open clip's decoded track: one at a time, for the clip that asked last. */
  let heldTrack: { clipId: ClipId; id: string; track: DecodedTrack } | undefined;
  /** The pack's index: the same pack for every clip of this page. */
  let heldPack: Map<CueSound, PackSound> | undefined;

  async function trackOf(clipId: ClipId, ref: TrackRef | undefined, signal: AbortSignal): Promise<Staged<DecodedTrack & { id: string }>> {
    if (ref === undefined) {
      return { fallback: "no_track" };
    }
    if (ref.kind === "own") {
      return ownTrackOf(clipId, ref.id);
    }
    const id = ref.id;
    if (heldTrack?.clipId === clipId && heldTrack.id === id) {
      return { ok: { ...heldTrack.track, id } };
    }
    const manifest = libraryTrack(id);
    if (manifest === undefined) {
      return { fallback: "no_track" };
    }
    const file = await deps.trackFile(id, signal);
    if ("unavailable" in file) {
      return { fallback: unavailable(file, signal) };
    }
    let track: DecodedTrack;
    try {
      track = libraryMusic(await deps.decode(file.bytes), manifest);
    } catch {
      return { fallback: "decode" };
    }
    heldTrack = { clipId, id, track };
    return { ok: { ...track, id } };
  }

  /** Your own track, fitted by time by the mixer (D-739: no bars), held as a library track is. */
  async function ownTrackOf(clipId: ClipId, ownId: string): Promise<Staged<DecodedTrack & { id: string }>> {
    const id = `own:${ownId.slice(0, OWN_ID_HEX)}`;
    if (heldTrack?.clipId === clipId && heldTrack.id === id) {
      return { ok: { ...heldTrack.track, id } };
    }
    const own = deps.ownMusic === undefined ? undefined : await deps.ownMusic(ownId);
    if (own === undefined) {
      return { fallback: "own_track" };
    }
    const track: DecodedTrack = { music: { kind: "own", ...own }, shiftSamples: 0, byTime: true };
    heldTrack = { clipId, id, track };
    return { ok: { ...track, id } };
  }

  /**
   * The clip's track: your own track that is gone gives the suggestion's
   * first in its place, with `ownGone` (D-753); with no suggestion, the voice
   * alone (`own_track`).
   */
  async function musicOf(
    clipId: ClipId,
    sound: Sound,
    signal: AbortSignal,
    insteadOfOwn: Sound | undefined,
  ): Promise<Staged<DecodedTrack & { id: string; ownGone: boolean }>> {
    const track = await trackOf(clipId, sound.track, signal);
    if (!("fallback" in track)) {
      return { ok: { ...track.ok, ownGone: false } };
    }
    if (track.fallback !== "own_track" || insteadOfOwn === undefined) {
      return track;
    }
    const instead = insteadOfOwn.track;
    if (instead?.kind !== "library") {
      return track;
    }
    const suggested = await trackOf(clipId, instead, signal);
    return "fallback" in suggested ? suggested : { ok: { ...suggested.ok, ownGone: true } };
  }

  async function packOf(signal: AbortSignal): Promise<Staged<Map<CueSound, PackSound>>> {
    if (heldPack !== undefined) {
      return { ok: heldPack };
    }
    const file = await deps.packFile(signal);
    if ("unavailable" in file) {
      return { fallback: unavailable(file, signal) };
    }
    try {
      heldPack = packIndex(await deps.decode(file.bytes));
    } catch {
      return { fallback: "decode" };
    }
    return { ok: heldPack };
  }

  /** The scene's kept cues, read from the render worker. */
  async function cuesOf(): Promise<Staged<SoundCue[]>> {
    let cues: SoundCue[] | Cancelled;
    try {
      cues = await deps.soundCues();
    } catch {
      return { fallback: "cues" };
    }
    return "cancelled" in cues ? { fallback: "cues" } : { ok: cues };
  }

  /** The scene's kept cues as the mixer's sounds, each from the pack. */
  async function soundsOf(read: Staged<SoundCue[]>, signal: AbortSignal): Promise<Staged<MixSound[]>> {
    if ("fallback" in read) {
      return read;
    }
    const cues = read.ok;
    if (cues.length === 0) {
      return { ok: [] };
    }
    const pack = await packOf(signal);
    if ("fallback" in pack) {
      return pack;
    }
    const sounds: MixSound[] = [];
    for (const cue of cues) {
      const sound = pack.ok.get(cue.sound);
      if (sound !== undefined) {
        sounds.push({ ...sound, atS: cue.at / 1000, align: cue.align, relDb: cue.rel_db });
      }
    }
    return { ok: sounds };
  }

  async function made(
    clipId: ClipId,
    o: { stored: Sound | undefined; prog48: Float32Array; signal: AbortSignal; onReads?: () => void; onCues?: (cues: readonly SoundCue[] | undefined) => void },
  ): Promise<SoundProgramResult | undefined> {
    const effective = effectiveSound(deps.flags, o.stored);
    if (isSilent(effective)) {
      return undefined;
    }
    // V6.7 (P354b, CP 1 Q10, D-758): every read of the render worker first (the
    // suggestion, the one that stands in for your own track, the scene's cues),
    // then `onReads`: a paused preview resumes after them, never after the
    // download, the decode or the mix. A fallback keeps its order: the music's first.
    const sound = deps.asPlayed === undefined ? effective : await deps.asPlayed(clipId, effective);
    const ownTrack = sound.music && sound.track?.kind === "own" && deps.asPlayed !== undefined;
    const insteadOfOwn = ownTrack ? await deps.asPlayed?.(clipId, { effects: sound.effects, music: sound.music }) : undefined;
    const cues = sound.effects ? await cuesOf() : undefined;
    // V6.7 QT3 (D-758): the cues this mix is made of (none read: none), for the preview to tell a later scene's from them.
    o.onCues?.(cues !== undefined && "ok" in cues ? cues.ok : undefined);
    o.onReads?.();
    let music: MixMusic | undefined;
    let trackId: string | undefined;
    let byTime = false;
    let ownGone = false;
    if (sound.music) {
      const track = await musicOf(clipId, sound, o.signal, insteadOfOwn);
      if ("fallback" in track) {
        return track;
      }
      ({ music, byTime, ownGone } = track.ok);
      trackId = track.ok.id;
    }
    let sounds: MixSound[] = [];
    let effectsGone = false;
    if (cues !== undefined) {
      const placed = await soundsOf(cues, o.signal);
      if (!("fallback" in placed)) {
        sounds = placed.ok;
      } else if (music === undefined || placed.fallback === "aborted") {
        return placed;
      } else {
        // V6.7 QT5 (D-773): the music is had and the sounds cannot be (the pack's download or decode,
        // the cue list): the music stays under the voice, and the program says the sounds are missing.
        effectsGone = true;
      }
    }
    if (o.signal.aborted) {
      return { fallback: "aborted" };
    }
    let mixed: MixAnswer | Cancelled;
    try {
      mixed = await deps.mixProgram({ voice48: o.prog48, ...(music !== undefined && { music }), sounds });
    } catch {
      return { fallback: "mix" };
    }
    if ("cancelled" in mixed) {
      return { fallback: "mix" };
    }
    return {
      left: owned(mixed.left),
      right: owned(mixed.right),
      ...(trackId !== undefined && { trackId }),
      ...(ownGone && { ownGone: true as const }),
      ...(effectsGone && { effectsGone: true as const }),
      effects: sounds.length,
      byTime,
    };
  }

  /**
   * V6.7 QT1 (D-772): `made`, with whatever it throws (a storage that fails
   * outside its own guards, a worker that died) answered as the voice alone,
   * `mix`: a render never fails because of the sound.
   */
  function soundProgramOn(clipId: ClipId, o: Parameters<typeof made>[1]): Promise<SoundProgramResult | undefined> {
    return made(clipId, o).catch((): SoundProgramResult => ({ fallback: "mix" }));
  }

  return { soundProgramOn };
}

const program = createSoundProgram({
  flags: FEATURES,
  trackFile,
  packFile,
  decode: (bytes) => decodeStereo(bytes),
  soundCues: () => whenFree(() => pool.render.soundCues()),
  mixProgram: (p) => whenFree(() => pool.audio.mixProgram(...soundParts(p))), // App (D-1270): a 32-bit phone hands copies over
  asPlayed: soundAsPlayed,
  ownMusic: ownMusicOf,
});

/**
 * The stereo program of `clipId` from its voice program `prog48` (not
 * transferred: the caller keeps it), or `undefined` on the identity path, or
 * `{ fallback }`: the voice alone.
 */
export function soundProgramOn(
  clipId: ClipId,
  o: { stored: Sound | undefined; prog48: Float32Array; signal: AbortSignal; onReads?: () => void; onCues?: (cues: readonly SoundCue[] | undefined) => void },
): Promise<SoundProgramResult | undefined> {
  return program.soundProgramOn(clipId, o);
}

/** V6.7 QT3 (D-758): the open scene's kept cues as the render worker has them now; `undefined` when it cannot say (busy, cancelled, failed). */
export async function sceneCues(): Promise<readonly SoundCue[] | undefined> {
  try {
    const cues = await whenFree(() => pool.render.soundCues());
    return Array.isArray(cues) ? cues : undefined;
  } catch {
    // A worker that is busy or gone cannot say: the mix that plays stays.
    return undefined;
  }
}

// The audio worker: the voice chain, the prosody measure and the program's
// audio, off the main thread (TS §18, §40.6; v3implementation §14.1). It
// holds the cleaned voice between `runChain` and `measureProsody` (TS §18.4)
// and nothing else; `release` drops it (D-128). It decides nothing about the
// audio: no silence, no pause, no cut (TS §36); the chain changes no length
// (`out48.length === pcm48.length`, INV-10). `assemble` applies a time map it
// is given; in V4 the only map is the identity. It touches no storage and
// sends nothing.
//
// V6.2 (v6.2implementation D-487, P208): asked with `level` (the page does so
// with `motion` on), `runChain` also makes the levelled voice `lvl48` from the
// same `pcm48` (loudness and the limiter only), kept until `takeLevel` hands
// it over; `assembleVoice` builds the program on the voice it is told.
//
// V6.4 (D-585, P254): `adoptVoice` holds a prepared short's stored voice
// (and its levelled voice) as `runChain`'s output, so `measureProsody` and
// `takeLevel` give them back without a chain.
//
// V6.3 (§12.2, P229): `silenceProfile` measures a voice it is given and keeps
// nothing (the render worker plans the cuts from it, D-545); `assembleCuts`
// applies a map with cuts (founder B3-Q1); `concatParts` joins a short's
// parts (D-546). None of them decides anything.

import type { Lufs, OutSpan, Prosody, Sentence, TimeMap, VoiceMode, Word } from "../gen/domain";
import type { DurMs } from "../gen/domain";
import { loadCore } from "../wasm/load-core";
import type { AudioWorkerApi } from "./protocol";
import type { PartPcm } from "./protocol";
// V6.7 (P337): the mix's entries, declared in `protocol-sound.ts`.
import type { MixMusic, MixSound } from "./protocol-sound";
// V6.7 (P350): the source's bed.
import type { SoundBed } from "../gen/domain";
import { CANCELLED, type Handlers, type JobContext, serveWorker, WorkerFailure } from "./rpc-worker";

// The cleaned voice of the clip in work, from `runChain` until `measureProsody` hands it over.
let kept: Float32Array<ArrayBuffer> | null = null;
// V6.2: the levelled voice of the same clip, from `runChain` until `takeLevel`.
let keptLevel: Float32Array<ArrayBuffer> | null = null;
// V6.7 (D-763, P350): with `keepSource` (`music` on), the source itself from
// `runChain` until `measureProsody` reads its bed (at most ~17 MB for 90 s),
// and that bed until `takeBed`.
let keptSource: Float32Array | null = null;
let keptBed: SoundBed | null = null;

async function runChain(p: { pcm48: Float32Array; level?: boolean; keepSource?: boolean }, ctx: JobContext): Promise<{ loudness: Lufs } | typeof CANCELLED> {
  // A buffer left by a clip that ended before `measureProsody` is dropped (D-90).
  kept = null;
  keptLevel = null;
  keptSource = null;
  keptBed = null;
  const core = await loadCore();
  const total = p.pcm48.length;
  const result = core.runChain(p.pcm48, (done) => {
    ctx.progress({ stage: "audio_chain", done, total });
    return ctx.isCancelled();
  });
  if ("cancelled" in result) {
    return CANCELLED;
  }
  kept = result.out48;
  if (p.level === true) {
    // The chain copied `pcm48` and left it as it was: the levelled voice reads the same samples.
    keptLevel = core.levelOnly(p.pcm48).lvl48;
  }
  if (p.keepSource === true) {
    // V6.7 (D-763): the chain left `pcm48` as it was: its bed is read at `measureProsody`, which has the words.
    keptSource = p.pcm48;
  }
  return { loudness: result.loudness };
}

async function measureProsody(p: {
  words: Word[];
  sentences: Sentence[];
}): Promise<{ out48: Float32Array<ArrayBuffer>; prosody: Prosody }> {
  if (kept === null) {
    throw new WorkerFailure("E_INTERNAL", "NoAudio");
  }
  const core = await loadCore();
  const prosody = core.measureProsody(kept, p.words, p.sentences);
  // V6.7 (D-763, P350): the source's bed, on the source and the cleaned voice; the source is let go.
  if (keptSource !== null) {
    keptBed = bedOf(core, keptSource, kept, p.words);
    keptSource = null;
  }
  const out48 = kept;
  kept = null;
  // `serveWorker` transfers `out48`: the worker keeps no audio after this (TS §18.4).
  return { out48, prosody };
}

/**
 * The program's audio from `out48`, which was transferred in. Nothing is
 * kept: `serveWorker` transfers `prog48` out (D-127).
 */
async function assemble(p: {
  out48: Float32Array;
  timeMap: TimeMap;
  speech: OutSpan[];
}): Promise<{ prog48: Float32Array<ArrayBuffer>; loudness: Lufs }> {
  const core = await loadCore();
  return core.assemble(p.out48, p.timeMap, p.speech);
}

/** One-way: the clip ended early, and the cleaned voice it left is let go (D-128). */
function release(): void {
  kept = null;
  keptLevel = null;
  keptSource = null;
  keptBed = null;
}

/** V6.2: the levelled voice `runChain` made, transferred out; `null` when none was made. */
function takeLevel(): Promise<{ lvl48: Float32Array<ArrayBuffer> | null }> {
  const lvl48 = keptLevel;
  keptLevel = null;
  return Promise.resolve({ lvl48 });
}

/**
 * V6.4 (D-585): a prepared short's stored `out48` (and `lvl48`, when stored),
 * transferred in and held as `runChain` holds its output; anything a clip
 * left before is replaced, as `runChain` replaces it (D-90).
 */
function adoptVoice(p: { out48: Float32Array; lvl48?: Float32Array }): Promise<void> {
  kept = owned(p.out48);
  keptLevel = p.lvl48 === undefined ? null : owned(p.lvl48);
  // V6.7 (P350): a prepared short's voice is adopted, not chained: no source, no bed.
  keptSource = null;
  keptBed = null;
  return Promise.resolve();
}

/** `a` itself when its memory is an `ArrayBuffer` (a transferred array's is), else a copy. */
function owned(a: Float32Array): Float32Array<ArrayBuffer> {
  return a.buffer instanceof ArrayBuffer ? (a as Float32Array<ArrayBuffer>) : new Float32Array(a);
}

/** V6.2 (D-487): the program on the voice `voice` names. Nothing is kept: `prog48` is transferred out. */
async function assembleVoice(p: {
  voice48: Float32Array;
  voice: VoiceMode;
  timeMap: TimeMap;
  speech: OutSpan[];
}): Promise<{ prog48: Float32Array<ArrayBuffer>; loudness: Lufs }> {
  const core = await loadCore();
  return core.assembleVoice(p.voice48, p.voice, p.timeMap, p.speech);
}

/** V6.3 (D-545): the loudness of `out48` every 10 ms. Nothing is kept: `silence` is transferred out. */
async function silenceProfile(p: { out48: Float32Array }): Promise<{ silence: Float32Array<ArrayBuffer> }> {
  const core = await loadCore();
  return { silence: core.silenceProfile(p.out48) };
}

/** V6.3 (D-546): a short's audio from its parts. Nothing is kept: `pcm48` is transferred out. */
async function concatParts(p: { parts: PartPcm[]; xfade: DurMs }): Promise<{ pcm48: Float32Array<ArrayBuffer> }> {
  const core = await loadCore();
  return { pcm48: core.concatParts(p.parts, p.xfade) };
}

/** V6.3 (founder B3-Q1): the program on a map with cuts. Nothing is kept: `prog48` is transferred out. */
async function assembleCuts(p: {
  voice48: Float32Array;
  voice: VoiceMode;
  timeMap: TimeMap;
  speech: OutSpan[];
}): Promise<{ prog48: Float32Array<ArrayBuffer>; loudness: Lufs }> {
  const core = await loadCore();
  return core.assembleCuts(p.voice48, p.voice, p.timeMap, p.speech);
}

/**
 * V6.7 (P337, D-735, D-756): the stereo mix of the voice program with the
 * track and the sounds. Nothing is kept: `left` and `right` are transferred out.
 */
async function mixProgram(p: {
  voice48: Float32Array;
  music?: MixMusic;
  sounds: MixSound[];
}): Promise<{ left: Float32Array<ArrayBuffer>; right: Float32Array<ArrayBuffer>; loudness: Lufs }> {
  const core = await loadCore();
  return core.mixProgram(p.voice48, p.music, p.sounds);
}

/** V6.7 (D-760): `MIX_VERSION`. */
async function mixVersion(): Promise<number> {
  const core = await loadCore();
  return core.mixVersion();
}

/** V6.7 (P350, D-763): the source's bed, or `null` when it cannot be read (it never fails the clip). */
function bedOf(core: Awaited<ReturnType<typeof loadCore>>, source: Float32Array, clean: Float32Array, words: Word[]): SoundBed | null {
  try {
    const bed = core.bedOf(source, clean, Uint32Array.from(words.flatMap((w) => [w.start_ms, w.end_ms])));
    return bed === "music" || bed === "quiet" ? bed : null;
  } catch {
    return null;
  }
}

/** V6.7 (P350, D-763): the bed `measureProsody` read, handed over once; `null` when none was read. */
function takeBed(): Promise<SoundBed | null> {
  const bed = keptBed;
  keptBed = null;
  return Promise.resolve(bed);
}

/** V6.7 (P346, D-746): the voice's loudness range in LU, `null` under 3 s. */
async function loudnessRange(p: { pcm48: Float32Array }): Promise<number | null> {
  const core = await loadCore();
  return core.loudnessRange(p.pcm48) ?? null;
}

/** V6.7 (P352, D-761): your own file's body loudness over the whole kept PCM, after the EQ; `null` when not measurable. */
async function ownBodyLufs(p: { left: Float32Array; right: Float32Array }): Promise<number | null> {
  const core = await loadCore();
  return core.ownBodyLufs(p.left, p.right) ?? null;
}

/** V6.7 (P354a, CP 1 Q9): the windows of a long source whose bed is read. */
async function sourceBedWindows(p: { windowCount: number }): Promise<number[]> {
  const core = await loadCore();
  return [...core.sourceBedWindows(p.windowCount)];
}

/**
 * V6.7 (P354a, CP 1 Q9, D-763): a long source's bed, read window by window
 * (the chain on each), cancelled between them, the gaps judged together;
 * `null` when no window could be read. Touches none of the clip's kept audio.
 */
async function sourceBed(p: { windows: { pcm16: Float32Array; spans: Uint32Array }[] }, ctx: JobContext): Promise<SoundBed | null | typeof CANCELLED> {
  const core = await loadCore();
  let gaps = 0;
  let bedGaps = 0;
  let read = 0;
  for (const w of p.windows) {
    if (ctx.isCancelled()) {
      return CANCELLED;
    }
    const [g, b] = core.sourceBedWindow(w.pcm16, w.spans);
    if (g !== undefined && b !== undefined) {
      gaps += g;
      bedGaps += b;
      read += 1;
    }
  }
  if (read === 0) {
    return null;
  }
  const bed = core.sourceBedVerdict(gaps, bedGaps);
  return bed === "music" || bed === "quiet" ? bed : null;
}

const handlers: Handlers<AudioWorkerApi> = {
  runChain,
  measureProsody,
  assemble,
  release,
  takeLevel,
  adoptVoice,
  assembleVoice,
  silenceProfile,
  concatParts,
  assembleCuts,
  mixProgram,
  mixVersion,
  loudnessRange,
  takeBed,
  ownBodyLufs,
  sourceBedWindows,
  sourceBed,
};

serveWorker(handlers, { stage: "audio_chain", oneWay: ["release"], duringPreview: [] });

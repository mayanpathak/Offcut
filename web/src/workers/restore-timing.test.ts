// V6.3 (D-516, P236): a restore is instant. The two wasm calls a restore
// makes for a 90 s clip, on the real modules: `buildTimeMap` (render) with
// one cut restored, then `assembleCuts` (core) splicing 90 s of 48 kHz voice
// on the new map. D-516's figure, "< 100 ms on D1", is the whole restore in
// the browser (with the scene and the storage read), recorded at CP 2b; this
// bounds the computing part on any runner (33 ms on D1, P236).

import { beforeAll, describe, expect, it, vi } from "vitest";

import type { Confidence, CutKey, DurMs, EditPlan, Sentence, TimeMs, Transcript, Word, WordIdx } from "../gen/domain";
import { type CoreApi, loadCore } from "../wasm/load-core";
import { loadRender, type RenderApi } from "../wasm/load-render";
import { readTestFile } from "./worker-test-files";

const DURATION = 90_000;
/** CI runners are slower than D1; the bound catches a restore that stopped being instant. */
const BOUND_MS = 250;

let core: CoreApi;
let render: RenderApi;

beforeAll(async () => {
  const renderWasm = await readTestFile(new URL("../wasm/pkg/render/offcut_render_bg.wasm", import.meta.url));
  const coreWasm = await readTestFile(new URL("../wasm/pkg/core/offcut_core_bg.wasm", import.meta.url));
  vi.stubGlobal("fetch", (url: URL | string) =>
    Promise.resolve(
      new Response(String(url).includes("offcut_render") ? renderWasm : coreWasm, {
        headers: { "Content-Type": "application/wasm" },
      }),
    ),
  );
  vi.stubGlobal("OffscreenCanvas", class {});
  vi.stubGlobal("ImageBitmap", class {});
  [core, render] = await Promise.all([loadCore(), loadRender()]);
});

/** 90 s of speech: sentences of eight 300 ms words 50 ms apart, then a 1.6 s pause. */
function transcript(): Transcript {
  const words: Word[] = [];
  const sentences: Sentence[] = [];
  let at = 500;
  while (at + 8 * 350 < DURATION - 500) {
    const first = words.length;
    const from = at;
    for (let i = 0; i < 8; i++) {
      words.push({ text: i === 7 ? "end." : "word", start_ms: at as TimeMs, end_ms: (at + 300) as TimeMs, confidence: 1 as Confidence });
      at += 350;
    }
    sentences.push({
      words: { start: first as WordIdx, end: words.length as WordIdx },
      start_ms: from as TimeMs,
      end_ms: (at - 50) as TimeMs,
    });
    at += 1_600;
  }
  return { words, sentences, numbers: [], model_version: "test" };
}

/** The voice: a 220 Hz tone under each word, silence between. */
function voice(t: Transcript): Float32Array {
  const pcm = new Float32Array(DURATION * 48);
  for (const w of t.words) {
    for (let i = w.start_ms * 48; i < w.end_ms * 48; i++) {
      pcm[i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / 48_000);
    }
  }
  return pcm;
}

describe("a restore on a 90 s clip (D-516)", () => {
  it("builds the map and splices the voice within the bound", () => {
    const t = transcript();
    const out48 = voice(t);
    const silence = core.silenceProfile(out48);
    const duration = DURATION as DurMs;
    const plan: EditPlan = render.rulesPlanCuts({ transcript: t, events: [], duration });
    const input = { transcript: t, plan, wordEdits: {}, duration, fillers: false };
    const first = render.buildTimeMap({ ...input, restores: [] }, silence);
    expect(first.applied.length).toBeGreaterThan(10);
    const restored: CutKey[] = first.applied.slice(0, 1).map((cut) => cut.key);

    // Warm both modules once, as a clip in review has.
    core.assembleCuts(out48.slice(), "clean", first.timeMap, []);

    const samples: number[] = [];
    for (let run = 0; run < 5; run++) {
      const voice48 = out48.slice();
      const started = performance.now();
      const built = render.buildTimeMap({ ...input, restores: restored }, silence);
      const { prog48 } = core.assembleCuts(voice48, "clean", built.timeMap, []);
      samples.push(performance.now() - started);
      expect(built.applied.length).toBe(first.applied.length - 1);
      expect(prog48.length).toBeGreaterThan(first.timeMap.segments.length);
    }
    const median = [...samples].sort((a, b) => a - b)[2] ?? Number.POSITIVE_INFINITY;
    expect(median, `D-516 restore (buildTimeMap + assembleCuts, 90 s), ms: ${samples.map((s) => s.toFixed(1)).join(", ")}`).toBeLessThan(BOUND_MS);
  });
});

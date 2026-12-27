# Where this folder comes from

Code of others, copied in at a pinned commit (v6.11implementation, D-1180). It cuts a person out of a picture on the graphics card. **Do not tidy it, lint it or change it by hand:** a change is made in the script and marked `OFFCUT:`.

| | |
|---|---|
| Package | `@katana-video/web-bg-removal`, its folder `src/` |
| Commit | `89de6630dde59be49ebc6eaa36b63b8102f84167` (2026-09-05) |
| The network inside it | Longpipe, by Sam Bhattacharyya |
| Licence | MIT, both; `LICENSE` beside this file holds the texts with their "Copyright" lines |
| Taken | 74 files: 38 of code, 36 shaders. Only what the two sizes "large" and "xl" reach on WebGPU |

## The model's files

| File (`web/public/models/cutout-v1/`) | Bytes | SHA-256 | Inside |
|---|---|---|---|
| `model_xl.f16.bin` ("Best edges") | 15,236,450 | `4f25cb0c267d8966329ea7882afd42a64856786d5de1a276b67eb20f42043fe4` | 1280 × 768 |
| `model_large.f16.bin` ("Faster") | 7,041,646 | `40ad8b9f538cf70b89b09a41f916ab441610c9a92ff4222a27071fa22fe92ae9` | 640 × 400 |

MIT, by the weights' own licence (in `LICENSE`). **What they were trained on is not published by their maker:** the licence names a document that is in neither package, and a public question about it has no answer. Offcut's founder knows this and accepted it (AC-36).

## What the script does

`take-longpipe.mjs` (kept outside the repo with the release's other tools). Run twice, it writes the same files.

1. It starts from `src/model/longpipe_inference.ts`, the file that joins the network, the flicker control's small second network, the weights and the sizes.
2. It makes the marked changes below, each at a text that must be found exactly once.
3. It follows the imports of the changed files and takes what is reached.
4. In every import: a relative path without an ending; `?raw` for a shader; `type` before each name that is only a type, as the TypeScript compiler says (16 names).
5. `// @ts-nocheck` on top of each code file, spaces at line ends removed.

## The marked changes (`OFFCUT:`)

| File | Change |
|---|---|
| `model/longpipe_inference.ts` | No fallback to WebGL: what WebGPU throws goes to the caller |
| the same | `tall`: the network's two sides are swapped for a frame that is taller than wide, so that the person fills it |
| the same | `render` takes the size of the picture that comes out; `alpha` reads the tensor's own sides; the small size is not named |
| `longpipe/model/tier_config.ts` | Only "large" and "xl" |
| `longpipe/model/backends/webgpu/index.ts` | Only the 17 operations and the one output pass that are used |
| `longpipe/model/backends/webgpu/ops/composite_fullres.ts` | The cutout is written as grey at a size we give |

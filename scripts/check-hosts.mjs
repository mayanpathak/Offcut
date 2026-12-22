// Network gate (TS §24.1). The browser may contact two hosts: the app's own
// and the asset host. This script reads the built app, not the source, so it
// also sees what a dependency brings in.
//
// Fails when:
//   - web/dist contains an http:// or https:// literal whose host is not the
//     asset host and that is not on the short list below;
//   - the hosts in the CSP of web/vercel.json are not exactly the asset host
//     and the Offcut Helper's three addresses on the person's own computer
//     (docs/link D-784, DC-41), and Pixabay's file host (v6.8 DC-49);
//   - web/dist contains a marker of the development hooks or of the caption
//     mirrors, which only a development or test build may have
//     (v4implementation §20.4, G 16.6).
//
// It also prints the gzip size of the app shell.
//
// Usage: node scripts/check-hosts.mjs      (after `vite build`)
// VITE_ASSET_BASE_URL comes from the environment, or from web/.env.local.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = resolve(ROOT, "web/dist");
const VERCEL = resolve(ROOT, "web/vercel.json");
const ENV_LOCAL = resolve(ROOT, "web/.env.local");

// The two places a literal of the speech runtime may be in: the chunk of the
// ASR worker, and the module of ONNX Runtime that vite.config.ts copies.
const ASR_CHUNK = /^assets\/asr\.worker-[\w-]+\.js$/;
const ORT_MODULE = /^ort\/[^/]+\/ort-wasm-simd-threaded\.asyncify\.wasm$/;
// V6.5 (v6.5implementation D-627, DC-27): the vision worker's chunk, which holds ONNX Runtime's
// script a second time (workers/vision/vision-runtime.ts imports it directly).
const VISION_CHUNK = /^assets\/vision\.worker-[\w-]+\.js$/;
const ORT_OPERATOR_TEXT = "text of an operator's description compiled into ONNX Runtime; the module makes no request";
// The render bundle. It holds the sources of Vello's shaders as text, which it
// hands to the GPU's shader compiler; an address in one of them is in a comment.
const RENDER_MODULE = /^assets\/offcut_render_bg-[\w-]+\.wasm$/;
const VELLO_SHADER_COMMENT = "an address in a comment of one of Vello's shader sources, which the module holds as text; the module makes no request";
// The landing page's GSAP chunk (designimplementation D-318, §10.5).
const GSAP_CHUNK = /^assets\/gsap-runtime-[\w-]+\.js$/;
// The Offcut Helper's addresses (docs/link D-784, DC-41): a program on the person's own computer. The same
// three as `HELPER_ORIGINS` of web/src/config/helper-hosts.ts; helper-hosts.test.ts compares them.
const HELPER_ORIGINS = ["http://127.0.0.1:38917", "http://127.0.0.1:41873", "http://127.0.0.1:46391"];
// The only output file that may hold them: the link box's chunk, fetched only with `link_source` on (D-783).
const LINK_CHUNK = /^assets\/LinkBox-[\w-]+\.js$/;
// Pixabay's file host (v6.8implementation D-864, DC-49): the clip a person chose, and the small pictures of their
// search. The same as `STOCK_HOST` of web/src/net/stock.ts; stock.test.ts compares them.
const STOCK_ORIGIN = "https://cdn.pixabay.com";
// The only output file that may hold it: the stock tab's chunk, fetched only with `stock_broll` on.
const STOCK_CHUNK = /^assets\/StockTab-[\w-]+\.js$/;

/**
 * URL literals in the bundle that are never requested. Each entry is the
 * start of the literal and the reason it is harmless. Keep this list short:
 * a new entry needs the same proof, that nothing fetches it.
 *
 * An entry with `chunk` holds only in the output files whose path, relative
 * to web/dist, matches it (v2implementation D-38). The same literal anywhere
 * else is a problem, as if the entry were not there.
 */
const NON_NETWORK_LITERALS = [
  { prefix: "http://www.w3.org/", reason: "XML namespace names (SVG, MathML, XLink, XML) that React passes to createElementNS; a name, not an address" },
  { prefix: "https://react.dev/errors/", reason: "the address React puts in the text of a production error, for a person to open" },
  { prefix: "https://reactrouter.com/", reason: "a documentation address in the text of a React Router error" },
  // Exactly this and nothing after it: a port or a path would be a real address.
  { prefix: "http://localhost", exact: true, reason: "the placeholder base React Router gives to `new URL()` to parse a relative path; never requested" },

  // The speech runtime (@huggingface/transformers with onnxruntime-web). Its
  // two default hosts are in its code as strings. workers/asr/whisper-runtime.ts
  // turns remote loading off, refuses every request the runtime would make,
  // and points it at /ort/<version>/ on the app's own origin; the CSP names
  // neither host. Prompt 44 (TE-1) proves that no request is made.
  { prefix: "https://huggingface.co/", exact: true, chunk: ASR_CHUNK, reason: "the runtime's default model host (`env.remoteHost`); remote loading is off (`env.allowRemoteModels = false`) and `env.fetch` refuses, see TE-1" },
  { prefix: "https://cdn.jsdelivr.net/npm/onnxruntime-web@$", exact: true, chunk: ASR_CHUNK, reason: "the runtime's default place for ONNX Runtime's files, set on import and replaced by /ort/<version>/ before the first session is made; see TE-1" },
  { prefix: "https://huggingface.co/docs/", chunk: ASR_CHUNK, reason: "documentation addresses in the text of two of the runtime's errors" },
  { prefix: "https://github.com/huggingface/transformers.js/issues/", chunk: ASR_CHUNK, reason: "where to report a fault, in the text of a warning of the runtime" },
  { prefix: "https://gist.github.com/hollance/", chunk: ASR_CHUNK, reason: "an address in the text of the error for a model without alignment heads" },
  { prefix: "https://developer.mozilla.org/en-US/docs/Web/API/Cache", exact: true, chunk: ASR_CHUNK, reason: "an address in the text of the error for a model cache without `match` and `put`" },
  { prefix: "https://web.dev/cross-origin-isolation-guide/", exact: true, chunk: ASR_CHUNK, reason: "an address in the text of ONNX Runtime's warning for a page that is not cross-origin isolated" },
  // The same warning text in the vision worker's copy of ONNX Runtime (DC-27). That worker makes two
  // same-origin GETs and nothing else (D-631; `vision-privacy.spec.ts` records every request).
  { prefix: "https://web.dev/cross-origin-isolation-guide/", exact: true, chunk: VISION_CHUNK, reason: "an address in the text of ONNX Runtime's warning for a page that is not cross-origin isolated, in the vision worker's copy of the runtime" },
  { prefix: "https://rolldown.rs/in-depth/bundling-cjs", chunk: VISION_CHUNK, reason: "an address in the text of the bundler's error for a `require` call it cannot serve, in the vision worker's chunk" },
  { prefix: "http://www.apache.org/licenses/LICENSE-2.0", exact: true, chunk: VISION_CHUNK, reason: "the licence notice in the comments of ONNX Runtime's script and of the libraries inside it, which the bundler keeps (Apache-2.0 asks for it); a comment, never requested" },
  { prefix: "https://rolldown.rs/in-depth/bundling-cjs", chunk: ASR_CHUNK, reason: "an address in the text of the bundler's error for a `require` call it cannot serve" },
  { prefix: "https://tinyurl.com/sudb9s96", chunk: ORT_MODULE, reason: ORT_OPERATOR_TEXT },
  { prefix: "https://docs.nvidia.com/cuda/cublas/", chunk: ORT_MODULE, reason: ORT_OPERATOR_TEXT },
  { prefix: "https://github.com/google/re2/wiki/Syntax", chunk: ORT_MODULE, reason: ORT_OPERATOR_TEXT },
  { prefix: "https://ieeexplore.ieee.org/document/1163711", chunk: ORT_MODULE, reason: ORT_OPERATOR_TEXT },
  { prefix: "https://arxiv.org/abs/1502.03167", chunk: ORT_MODULE, reason: ORT_OPERATOR_TEXT },

  // offcut_render.wasm (v2implementation D-38). Each is the whole literal.
  { prefix: "https://skia.org/docs/dev/design/conical/", exact: true, chunk: RENDER_MODULE, reason: VELLO_SHADER_COMMENT },
  { prefix: "https://raphlinus.github.io/graphics/2020/04/21/blurred-rounded-rects.html", exact: true, chunk: RENDER_MODULE, reason: VELLO_SHADER_COMMENT },
  { prefix: "https://github.com/gfx-rs/naga/issues/1930", exact: true, chunk: RENDER_MODULE, reason: VELLO_SHADER_COMMENT },
  { prefix: "https://github.com/linebender/vello/issues/1061", exact: true, chunk: RENDER_MODULE, reason: VELLO_SHADER_COMMENT },
  { prefix: "https://github.com/google/skia/blob/30bba741989865c157c7a997a0caebe94921276b/src/opts/SkRasterPipeline_opts.h#L5859", exact: true, chunk: RENDER_MODULE, reason: VELLO_SHADER_COMMENT },
  { prefix: "https://en.wikipedia.org/wiki/Carry-less_product", exact: true, chunk: RENDER_MODULE, reason: VELLO_SHADER_COMMENT },

  // GSAP, the landing page's animations (designimplementation §10.5).
  { prefix: "https://gsap.com", exact: true, chunk: GSAP_CHUNK, reason: "the address in the text of GSAP's console warning for a target that is not found; the library makes no request" },
  // The open-graph tags of index.html (designimplementation D-335).
  { prefix: "https://offcut-one.vercel.app/", chunk: /^index\.html$/, reason: "the site's own address in the open-graph tags, which a link preview reads; the page makes no request to it" },
  // The Offcut Helper (docs/link D-784): no server, a program on this computer, called only after a person presses "Find video".
  ...HELPER_ORIGINS.map((origin) => ({ prefix: origin, exact: true, chunk: LINK_CHUNK, reason: "the Offcut Helper's address on the person's own computer" })),
  // Pixabay's file host (DC-49): asked only after a person searches in the stock tab.
  { prefix: `${STOCK_ORIGIN}/`, exact: true, chunk: STOCK_CHUNK, reason: "the stock host's own address, which net/stock.ts compares every address with before it asks" },
];

const URL_LITERAL = /https?:\/\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]+/g;
/** What the browser downloads to show the first page. */
const SHELL = /\.(html|js|css)$/;

function fail(message) {
  console.error(`check-hosts: ${message}`);
  process.exit(1);
}

function assetBaseUrl() {
  const fromEnv = process.env.VITE_ASSET_BASE_URL;
  if (fromEnv !== undefined && fromEnv !== "") {
    return fromEnv;
  }
  if (existsSync(ENV_LOCAL)) {
    const line = readFileSync(ENV_LOCAL, "utf8").split(/\r?\n/).find((entry) => entry.startsWith("VITE_ASSET_BASE_URL="));
    if (line !== undefined) {
      return line.slice("VITE_ASSET_BASE_URL=".length).trim();
    }
  }
  return fail("VITE_ASSET_BASE_URL is not set, in the environment or in web/.env.local.");
}

function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

const assetOrigin = new URL(assetBaseUrl()).origin;
if (!existsSync(DIST)) {
  fail("web/dist does not exist. Build first: pnpm build:vite");
}

// --- 1. Hosts in the bundle ------------------------------------------------------

const problems = [];
const tolerated = new Map();
const files = filesUnder(DIST);
for (const file of files) {
  // latin1 maps every byte to one character, so a binary file can be searched too.
  const text = readFileSync(file, "latin1");
  const where = relative(DIST, file).replaceAll("\\", "/");
  for (const [literal] of text.matchAll(URL_LITERAL)) {
    if (literal === assetOrigin || literal.startsWith(`${assetOrigin}/`)) {
      continue;
    }
    const known = NON_NETWORK_LITERALS.find(
      (entry) =>
        (entry.chunk === undefined || entry.chunk.test(where)) &&
        (entry.exact === true ? literal === entry.prefix : literal.startsWith(entry.prefix)),
    );
    if (known !== undefined) {
      tolerated.set(known.prefix, (tolerated.get(known.prefix) ?? 0) + 1);
      continue;
    }
    problems.push(`${relative(ROOT, file).replaceAll("\\", "/")}: ${literal.slice(0, 120)}`);
  }
}

// --- 2. Hosts in the CSP -----------------------------------------------------------

const vercel = JSON.parse(readFileSync(VERCEL, "utf8"));
const csp = vercel.headers
  .flatMap((rule) => rule.headers)
  .find((header) => header.key.toLowerCase() === "content-security-policy")?.value;
if (csp === undefined) {
  fail("web/vercel.json has no Content-Security-Policy header.");
}
const cspHosts = [...new Set((csp.match(/[a-z][a-z0-9+.-]*:\/\/[^\s;]+/gi) ?? []).map((source) => source.replace(/\/+$/, "")))];
const allowedHosts = [assetOrigin, ...HELPER_ORIGINS, STOCK_ORIGIN];
if (cspHosts.length !== allowedHosts.length || !allowedHosts.every((host) => cspHosts.includes(host))) {
  problems.push(
    `web/vercel.json: the CSP names ${cspHosts.length === 0 ? "no host" : cspHosts.join(", ")}, ` +
      `but it must name exactly ${allowedHosts.join(", ")} (VITE_ASSET_BASE_URL's host, the Offcut Helper's addresses and Pixabay's file host).`,
  );
}

// --- 3. No development hook ---------------------------------------------------------

// The hooks of ui/dev-hooks.ts and the player's caption mirrors are behind
// `DEV_HOOKS` (config/env.ts), which a production build compiles out. One of
// these strings in web/dist means a hook reached the production bundle.
const DEV_MARKERS = ["__offcutDev", "devFailEncoder", "data-caption-text", "data-caption-colors", "data-caption-position"];
const devProblems = [];
for (const file of files) {
  const text = readFileSync(file, "latin1");
  for (const marker of DEV_MARKERS.filter((entry) => text.includes(entry))) {
    devProblems.push(`${relative(ROOT, file).replaceAll("\\", "/")}: ${marker}`);
  }
}
if (devProblems.length > 0) {
  console.error(`check-hosts: ${devProblems.length} development marker${devProblems.length === 1 ? "" : "s"} in web/dist`);
  console.error("  A production build has no development hook or caption mirror (v4implementation §20.4). Build without --mode test.");
  for (const problem of devProblems) {
    console.error(`  ${problem}`);
  }
  process.exit(1);
}

// --- Result ------------------------------------------------------------------------

if (problems.length > 0) {
  console.error(`check-hosts: ${problems.length} problem${problems.length === 1 ? "" : "s"}`);
  console.error(`  The browser may contact the app's own host and ${assetOrigin}, and no other (TS §24.1).`);
  for (const problem of problems) {
    console.error(`  ${problem}`);
  }
  process.exit(1);
}

const shell = files.filter((file) => SHELL.test(file));
const sizes = shell.map((file) => ({
  name: relative(DIST, file).replaceAll("\\", "/"),
  gzip: gzipSync(readFileSync(file)).length,
}));
const total = sizes.reduce((sum, file) => sum + file.gzip, 0);
const kB = (bytes) => `${(bytes / 1000).toFixed(1)} kB`;

console.log(`check-hosts: ok. ${files.length} files in web/dist; the only host is ${assetOrigin}, the same as in the CSP, which also names the Offcut Helper's ${HELPER_ORIGINS.length} addresses on this computer and Pixabay's file host.`);
for (const [prefix, count] of tolerated) {
  console.log(`  not a request: ${prefix} (${count}x)`);
}
console.log(`  app shell, gzip: ${kB(total)} (${sizes.map((file) => `${file.name} ${kB(file.gzip)}`).join(", ")})`);

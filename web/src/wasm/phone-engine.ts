// App (D-1085): the engines on an Android phone. Many phones run a 32-bit Android whatever memory they are sold with, and
// one page of a 32-bit Chrome has 4 GB of addresses for everything. There an engine file that names no maximum has 1 GB
// set aside for it, once per worker, and the face detector's runtime asks for more still: the page then crashed at "Start
// over", and a mix found no room to grow. So on such a phone each is given a maximum, and on every phone the face
// detector runs on the runtime's processor-only build (14 MB, not 27; the same answers). On a computer nothing here does anything. A worker knows by
// itself that it is on a phone (D-1037): this layer imports nothing.

declare const __OFFCUT_FEATURES__: { phone?: boolean } | undefined;
const PHONE_ON = typeof __OFFCUT_FEATURES__ !== "undefined" && __OFFCUT_FEATURES__.phone === true;

/** What an engine, and the face detector's runtime, may grow to on a 32-bit phone. The largest seen was 39 MB; at 128 a second long clip still crashed the page (TE-73). */
export const PHONE_ENGINE_MAX_MB = 64;
/** The same for the sound worker's: mixing a 90-second clip took up to 310 MB, and the need grows with the length (TE-73, TE-79a). */
export const PHONE_SOUND_MAX_MB = 384;
/** The runtime's build with no graphics part. `vite.config.ts` copies it beside the other one where `phone` is on. */
export const PHONE_ORT_BUILD = "ort-wasm-simd-threaded";
/** A length only a 64-bit browser accepts. Nothing of it is used: the buffer is empty. */
const WIDE_BYTES = 3 * 2 ** 30;
const PAGES_PER_MB = 16;
const MEMORY_SECTION = 5;
const PIECE_STEP_MB = 8;

type Hints = { userAgentData?: { mobile?: boolean; platform?: string } };

/** An Android phone, on a build with `phone` on; in a worker or on the page. */
export function onPhone(on: boolean = PHONE_ON): boolean {
  const hints = on && typeof navigator !== "undefined" ? (navigator as Hints).userAgentData : undefined;
  return hints?.mobile === true && hints.platform === "Android";
}

/** A 32-bit browser refuses the length; a 64-bit one makes the empty buffer at once. */
export function narrowBrowser(): boolean {
  try {
    new ArrayBuffer(0, { maxByteLength: WIDE_BYTES });
    return false;
  } catch {
    return true;
  }
}

/** A number as the file format writes it (LEB128): its value, and where the next byte is. */
function readNumber(bytes: Uint8Array, at: number): [value: number, next: number] {
  let value = 0;
  let scale = 1;
  for (let i = at; i < bytes.length; i += 1) {
    const byte = bytes[i] ?? 0;
    value += (byte & 127) * scale;
    if (byte < 128) {
      return [value, i + 1];
    }
    scale *= 128;
  }
  throw new RangeError("not an engine file");
}

function writeNumber(value: number): number[] {
  const out: number[] = [];
  let rest = value;
  do {
    const low = rest % 128;
    rest = Math.floor(rest / 128);
    out.push(rest > 0 ? low + 128 : low);
  } while (rest > 0);
  return out;
}

/** The same file with a maximum named for its one memory. A file that has none, or names a maximum itself, stays as it is. */
export function withMemoryMax(file: Uint8Array<ArrayBuffer>, mb: number): Uint8Array<ArrayBuffer> {
  let at = 8;
  while (at < file.length) {
    const [size, body] = readNumber(file, at + 1);
    if (file[at] === MEMORY_SECTION) {
      const [memories, flags] = readNumber(file, body);
      if (memories !== 1 || file[flags] !== 0) {
        return file;
      }
      const [least] = readNumber(file, flags + 1);
      const section = [1, 1, ...writeNumber(least), ...writeNumber(Math.max(least, mb * PAGES_PER_MB))];
      const head = [MEMORY_SECTION, ...writeNumber(section.length), ...section];
      const rest = file.subarray(body + size);
      const out = new Uint8Array(at + head.length + rest.length);
      out.set(file.subarray(0, at));
      out.set(head, at);
      out.set(rest, at + head.length);
      return out;
    }
    at = body + size;
  }
  return file;
}

/** Where the file's memory section ends, or `undefined` while too little of the file is here to say. */
function memoryEnd(file: Uint8Array): number | undefined {
  let at = 8;
  while (at < file.length) {
    let size: number;
    let body: number;
    try {
      [size, body] = readNumber(file, at + 1);
    } catch {
      return undefined;
    }
    if ((file[at] ?? 0) >= MEMORY_SECTION) {
      return body + size <= file.length ? body + size : undefined;
    }
    at = body + size;
  }
  return undefined;
}

/** The maximum is named as the file goes by: only its first part is ever held, never the whole of it. */
function naming(mb: number): TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>> {
  let held: Uint8Array<ArrayBuffer> | undefined = new Uint8Array(0);
  return new TransformStream({
    transform(part, out) {
      if (held === undefined) {
        out.enqueue(part);
        return;
      }
      const sofar = new Uint8Array(held.length + part.length);
      sofar.set(held);
      sofar.set(part, held.length);
      held = sofar;
      if (memoryEnd(sofar) !== undefined) {
        out.enqueue(withMemoryMax(sofar, mb));
        held = undefined;
      }
    },
    flush(out) {
      if (held !== undefined) {
        out.enqueue(held);
      }
    },
  });
}

/**
 * The largest piece of addresses that is free now, in steps, up to `most`. An engine whose maximum does not fit in one
 * piece is given a far smaller one without a word, and cannot grow later: after a page was loaded again the largest piece
 * was 344 MB (TE-73). The piece tried is given back at once.
 */
export function largestPiece(most: number): number {
  for (let mb = most; mb > PHONE_ENGINE_MAX_MB; mb -= PIECE_STEP_MB) {
    try {
      new ArrayBuffer(mb * 2 ** 20).transfer(0);
      return mb;
    } catch {
      continue;
    }
  }
  return PHONE_ENGINE_MAX_MB;
}

/** The maximum for the script that asks, by its own address: the sound worker's, or anyone else's. */
export function engineMaxMb(script: string = globalThis.location?.pathname ?? ""): number {
  return script.includes("audio.worker") ? largestPiece(PHONE_SOUND_MAX_MB) : PHONE_ENGINE_MAX_MB;
}

/** An engine file's answer for this device: the very same promise everywhere but on a 32-bit phone. */
export function forThisDevice(answer: Promise<Response>, phone: boolean = onPhone()): Promise<Response> {
  if (!phone || !narrowBrowser()) {
    return answer;
  }
  return answer.then((response) =>
    !response.ok || response.body === null
      ? response
      : new Response(response.body.pipeThrough(naming(engineMaxMb())), { headers: { "Content-Type": "application/wasm" } }),
  );
}

/**
 * The same answer without its address. Chrome keeps its translation of an engine file that has one, and reads it back on
 * the next visit; for the face detector's runtime that at times set off the optimising of a giant function (its largest has
 * 886,603 bytes), which took over 600 MB of addresses and did not end before the page had none left (TE-73). Without an
 * address nothing is kept.
 */
function notKept(answer: Response): Response {
  return answer.ok && answer.body !== null ? new Response(answer.body, { headers: { "Content-Type": "application/wasm" } }) : answer;
}

/**
 * On a 32-bit phone, no memory made by script in this worker may ask for more than `PHONE_ENGINE_MAX_MB`: the face
 * detector's runtime makes its own, shared, with a maximum of 4 GB, and all of that is set aside. And the file that the
 * runtime loads by itself is not kept by Chrome (`notKept`). Anywhere else nothing happens.
 */
export function boundMemories(phone: boolean = onPhone()): void {
  if (!phone || !narrowBrowser()) {
    return;
  }
  const most = PHONE_ENGINE_MAX_MB * PAGES_PER_MB;
  WebAssembly.Memory = new Proxy(WebAssembly.Memory, {
    construct: (Real, [asked]: [WebAssembly.MemoryDescriptor]) =>
      new Real({ ...asked, maximum: Math.max(asked.initial, Math.min(asked.maximum ?? most, most)) }),
  });
  const load = WebAssembly.instantiateStreaming.bind(WebAssembly);
  Object.assign(WebAssembly, {
    instantiateStreaming: async (answer: Response | PromiseLike<Response>, imports?: WebAssembly.Imports) => load(notKept(await answer), imports),
  });
}

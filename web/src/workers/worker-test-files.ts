// V6.3 (P229): a file a worker test reads from disk: the real
// `offcut_core.wasm` (`pnpm build:wasm`) or a generated fixture
// (`pnpm fixtures`); CI makes both before Vitest. `web/` has no Node types,
// so `node:fs` is loaded here and given the one type these tests use. For
// `*.worker.test.ts` only; the app never imports it.

/** `node:fs`' `readFileSync`, as far as the tests use it. */
type ReadFileSync = (path: URL) => Uint8Array;

/** The bytes of the file at `url` (a `file:` URL), in a buffer of their own. */
export async function readTestFile(url: URL): Promise<Uint8Array<ArrayBuffer>> {
  const name = "node:fs";
  const fs: unknown = await import(/* @vite-ignore */ name);
  const { readFileSync } = fs as { readFileSync: ReadFileSync };
  return new Uint8Array(readFileSync(url));
}

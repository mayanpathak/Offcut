// Where the setup file of the Offcut Helper is (docs/link D-787): the helper's own signed list on the asset host
// names its newest version, so no version is written here. The list's shape was read live on 2026-12-19
// (`setup: { version, file: { url, size, sha256 } }`); Windows checks nothing of it, and the page only offers it.

import { assetUrl, fetchAsset } from "./asset-fetch";

const FOLDER = "helper/v1";
export const HELPER_LIST_PATH = `${FOLDER}/manifest.json`;
/** The one name a setup file has. Only the name is taken from the list: the address is this build's own asset host. */
const SETUP_NAME = /\/(OffcutHelperSetup-\d+\.\d+\.\d+\.exe)$/;

export type HelperSetup = { url: string; bytes: number; version: string };

type List = { setup?: { version?: unknown; file?: { url?: unknown; size?: unknown } } } | null;

/** The setup file; `undefined` when the list cannot be read or names none. */
export async function helperSetup(signal: AbortSignal): Promise<HelperSetup | undefined> {
  const answer = await fetchAsset(HELPER_LIST_PATH, { signal });
  if (!answer.ok) {
    return undefined;
  }
  const list = await answer.response.json().then(
    (value: unknown) => value as List,
    () => null,
  );
  const version = list?.setup?.version;
  const { url, size } = list?.setup?.file ?? {};
  const name = typeof url === "string" ? SETUP_NAME.exec(url)?.[1] : undefined;
  return name !== undefined && typeof version === "string" && typeof size === "number" && size > 0
    ? { url: assetUrl(`${FOLDER}/${name}`), bytes: size, version }
    : undefined;
}

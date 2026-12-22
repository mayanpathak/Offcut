// V6.8 (v6.8implementation D-856 to D-862; P397): what a person does with the
// box of their own clips: it is read, files are added, an item is named, an
// item is deleted. `import-asset.ts` takes one file in; this file is what
// `AssetBox.tsx` calls. Without the `layers` flag nothing here runs.
//
// The names and the deletions stand in one line, so that a name still being
// written can never bring back the row of an item that was deleted.

import { type FeatureFlags, FEATURES } from "../config/features";
import type { ClipId } from "../gen/domain";
import * as assetsRepo from "../persistence/assets-repo";
import * as opfs from "../persistence/opfs";
import { type BoxItem, useBrollStore } from "../state/broll-store";
import { useClipStore } from "../state/clip-store";
import { usePreviewStore } from "../state/preview-store";
import { pool, whenFree } from "../workers/pool";
import { pause, scrub } from "./control-preview";
import { type AssetImport, importAsset } from "./import-asset";

/** The longest name (D-860), for the field that takes it. */
export const NAME_CHARS = assetsRepo.LABEL_CHARS;

export type AssetBoxDeps = {
  flags: Pick<FeatureFlags, "layers">;
  importAsset: (file: Blob, signal?: AbortSignal) => Promise<AssetImport | undefined>;
  repo: Pick<typeof assetsRepo, "list" | "rename" | "remove" | "usedBy" | "forgetExports">;
  /** Whether the browser promised to keep what is stored. It asks the person nothing. */
  persisted: () => Promise<boolean>;
  /** The preview closes the file of a B-roll it holds open, and then draws its picture again. */
  letGo: () => Promise<void>;
  redraw: () => Promise<void>;
};

export type AssetBoxActions = {
  loadBox: () => Promise<boolean>;
  addToBox: (files: readonly Blob[]) => Promise<BoxItem[]>;
  cancelAdding: () => void;
  nameItem: (id: string, label: string) => Promise<void>;
  shortsUsing: (id: string) => Promise<ClipId[]>;
  deleteItem: (id: string) => Promise<void>;
};

export function createAssetBox(deps: AssetBoxDeps): AssetBoxActions {
  let line: Promise<unknown> = Promise.resolve();
  const inLine = (work: () => Promise<void>): Promise<void> => {
    const turn = line.then(work);
    line = turn.catch(() => undefined);
    return turn;
  };
  /** The newest name of each item whose name is not written yet. */
  const names = new Map<string, string>();
  let adding = new AbortController();

  /** The stored items on screen, and whether they could be read. One that was taken in meanwhile stays; a store that cannot be read shows what is known. */
  async function loadBox(): Promise<boolean> {
    if (!deps.flags.layers) {
      return false;
    }
    const before = new Set(useBrollStore.getState().items.map((item) => item.id));
    const rows = await deps.repo.list().catch(() => undefined);
    if (rows === undefined) {
      return false;
    }
    const read = new Set(rows.map((row) => row.id));
    const since = useBrollStore.getState().items.filter((item) => !before.has(item.id) && !read.has(item.id));
    useBrollStore.getState().show([...rows, ...since]);
    if (rows.length > 0) {
      useBrollStore.getState().asked(await deps.persisted().catch(() => false));
    }
    return true;
  }

  /** Takes the files in, one after another, and answers those that were taken. */
  async function addToBox(files: readonly Blob[]): Promise<BoxItem[]> {
    if (useBrollStore.getState().waiting === 0) {
      adding = new AbortController();
    }
    const { signal } = adding;
    const results = await Promise.all(files.map((file) => deps.importAsset(file, signal)));
    return results.flatMap((result) => (result !== undefined && "item" in result ? [result.item] : []));
  }

  /** The one being taken in, and those that wait for their turn. */
  function cancelAdding(): void {
    adding.abort();
  }

  /** On screen at once; written behind it, only the newest name when they come fast. */
  function nameItem(id: string, label: string): Promise<void> {
    useBrollStore.getState().named(id, label);
    names.set(id, label);
    return inLine(async () => {
      const newest = names.get(id);
      names.delete(id);
      if (newest !== undefined) {
        await deps.repo.rename(id, newest);
      }
    });
  }

  /** The shorts whose stored edit shows the item; none when that cannot be read. */
  function shortsUsing(id: string): Promise<ClipId[]> {
    return deps.repo.usedBy(id).catch(() => []);
  }

  /** Whether the short that is open shows the item. */
  const onScreen = (id: string): boolean => useClipStore.getState().edit.broll?.some((broll) => broll.asset.id === id) === true;

  /** The item, and the kept exports of the shorts that show it (D-861): an export is always what the preview shows. */
  function deleteItem(id: string): Promise<void> {
    names.delete(id);
    return inLine(async () => {
      const users = await shortsUsing(id);
      const shown = onScreen(id);
      if (shown) {
        // A file that is open cannot be removed, and would go on being shown.
        await deps.letGo();
      }
      await deps.repo.remove(id);
      useBrollStore.getState().gone(id);
      await deps.repo.forgetExports(users);
      if (shown) {
        await deps.redraw();
      }
    });
  }

  return { loadBox, addToBox, cancelAdding, nameItem, shortsUsing, deleteItem };
}

export const { loadBox, addToBox, cancelAdding, nameItem, shortsUsing, deleteItem } = createAssetBox({
  flags: FEATURES,
  importAsset,
  repo: assetsRepo,
  persisted: () => navigator.storage.persisted(),
  letGo: async () => {
    await pause();
    await whenFree(() => pool.render.brollLetGo());
  },
  redraw: async () => {
    const { position } = usePreviewStore.getState();
    if (position !== undefined) {
      await scrub(position);
    }
  },
});

/** An item's file, for the small player; `undefined` when it cannot be read. It stays on this computer. */
export function fileOf(id: string): Promise<Blob | undefined> {
  return opfs.getFile(opfs.paths.assetSource(id)).catch(() => undefined);
}

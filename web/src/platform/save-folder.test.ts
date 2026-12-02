// @vitest-environment jsdom
// V6.4 (D-590, P265): the folder a batch is saved into. No picker (not Chrome
// or Edge): no folder. Cancelled or refused: no folder. Chosen: its name and
// handle. A write replaces the file and closes; a failed write keeps nothing.

import { afterEach, describe, expect, it, vi } from "vitest";

import { canChooseFolder, chooseFolder, saveInto, type SaveFolder } from "./save-folder";

afterEach(() => {
  delete window.showDirectoryPicker;
});

function folderWith(write: (data: unknown) => Promise<void>) {
  const calls: string[] = [];
  const writable = {
    write: (data: unknown) => {
      calls.push("write");
      return write(data);
    },
    close: () => {
      calls.push("close");
      return Promise.resolve();
    },
    abort: () => {
      calls.push("abort");
      return Promise.resolve();
    },
  };
  const handle = {
    name: "Shorts",
    getFileHandle: (name: string, o: { create: boolean }) => {
      calls.push(`open ${name} ${String(o.create)}`);
      return Promise.resolve({ createWritable: () => Promise.resolve(writable) });
    },
  };
  return { folder: { name: "Shorts", handle } as unknown as SaveFolder, calls };
}

describe("choosing a folder (D-590)", () => {
  it("a browser without the picker has no folder", async () => {
    expect(canChooseFolder()).toBe(false);
    expect(await chooseFolder()).toBeNull();
  });

  it("a chosen folder: its name and handle, asked for read and write", async () => {
    const handle = { name: "Shorts" } as unknown as FileSystemDirectoryHandle;
    const picker = vi.fn(() => Promise.resolve(handle));
    window.showDirectoryPicker = picker;
    expect(canChooseFolder()).toBe(true);
    expect(await chooseFolder()).toEqual({ name: "Shorts", handle });
    expect(picker).toHaveBeenCalledWith(expect.objectContaining({ mode: "readwrite" }));
  });

  it("cancelled or refused: no folder; anything else is thrown", async () => {
    window.showDirectoryPicker = () => Promise.reject(new DOMException("The user aborted a request.", "AbortError"));
    expect(await chooseFolder()).toBeNull();
    window.showDirectoryPicker = () => Promise.reject(new DOMException("Not allowed.", "NotAllowedError"));
    expect(await chooseFolder()).toBeNull();
    window.showDirectoryPicker = () => Promise.reject(new TypeError("a fault"));
    await expect(chooseFolder()).rejects.toThrow("a fault");
  });
});

describe("saving into it", () => {
  it("writes the file under its name and closes", async () => {
    const { folder, calls } = folderWith(() => Promise.resolve());
    await saveInto(folder, "offcut-20261127-1030-1.mp4", new File(["x"], "f.mp4"));
    expect(calls).toEqual(["open offcut-20261127-1030-1.mp4 true", "write", "close"]);
  });

  it("a failed write is aborted, so nothing half-written is kept, and the failure is thrown", async () => {
    const { folder, calls } = folderWith(() => Promise.reject(new DOMException("No room.", "QuotaExceededError")));
    await expect(saveInto(folder, "a.mp4", new File(["x"], "f.mp4"))).rejects.toThrow("No room.");
    expect(calls).toEqual(["open a.mp4 true", "write", "abort"]);
  });
});

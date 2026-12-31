// @vitest-environment jsdom
// App (docs/app P507, D-1030): Chrome on a phone may have a folder to choose: it is never asked for there, and a computer
// still is.
import { afterEach, expect, it, vi } from "vitest";

import { allowPhone, withdrawPhone } from "./phone";
import { canChooseFolder } from "./save-folder";

afterEach(() => {
  withdrawPhone();
  delete window.showDirectoryPicker;
});

it("no folder on a phone; the folder as before on a computer", () => {
  window.showDirectoryPicker = vi.fn();
  expect(canChooseFolder()).toBe(true);
  allowPhone();
  expect(canChooseFolder()).toBe(false);
});

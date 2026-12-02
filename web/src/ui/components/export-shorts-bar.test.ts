// V6.4 (D-589, D-590, AQ-6, §13; P265): the export bar's words, as the batch
// goes: the button and the count left on Free, the folder being chosen, a
// short exporting, the click per short, the summary.

import { describe, expect, it } from "vitest";

import { shortsCopy } from "../../copy/shorts";
import type { ExportBatch } from "../../state/shorts-store";
import { batchLine } from "./ExportShortsBar";

const ids = [1, 2, 5];
const b = (o: Partial<ExportBatch>): ExportBatch => ({ phase: "running", shortIds: ids, skipped: 0, at: 1, done: 0, failed: [], ...o });

describe("the export bar (§13)", () => {
  it("the drafts' words", () => {
    const copy = shortsCopy.export;
    expect(copy.button(3)).toBe("Export kept shorts (3)");
    expect(copy.free(3)).toBe("Free: 3 exports left this month");
    expect(copy.free(1)).toBe("Free: 1 export left this month");
    expect(copy.confirmFree(3, 3)).toBe("This uses 3 of your 3 exports this month. Export now?");
    expect(copy.download(2, 5)).toBe("Download short 2 of 5");
    expect(copy.summary(4, 1)).toBe("4 exported, 1 failed");
    expect(copy.summary(3, 0)).toBe("3 exported");
  });

  it("a line for each phase; none while the confirm or the click button shows", () => {
    expect(batchLine(b({ phase: "confirm" }))).toBeUndefined();
    expect(batchLine(b({ phase: "choosing" }))).toBe("Choose a folder for your shorts");
    expect(batchLine(b({ phase: "running", at: 2 }))).toBe("Exporting short 2 of 3");
    expect(batchLine(b({ phase: "waiting", at: 2 }))).toBeUndefined();
    expect(batchLine(b({ phase: "done", done: 2, failed: [5] }))).toBe("2 exported, 1 failed");
  });
});

import { describe, expect, it } from "vitest";

import { lengthText, limitText, linkCopy, linkFailures, sizeText } from "./link";

/** Every string under `value`, with its functions called on ordinary numbers. */
function strings(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }
  if (typeof value === "function") {
    return strings((value as (...numbers: number[]) => unknown)(90 * 60_000, 45 * 60_000));
  }
  return typeof value === "object" && value !== null ? Object.values(value).flatMap(strings) : [];
}

const failures = Object.entries(linkFailures).map(([code, sentence]) => [code, sentence()] as const);

// docs/link section 10 and section 11.
describe("the link's copy", () => {
  it("has a sentence for each of the helper's 30 codes and the page's four", () => {
    expect(failures).toHaveLength(34);
    for (const [code, sentence] of failures) {
      expect(sentence, code).toMatch(/^[A-Z].{15,}\.$/);
    }
  });

  it("holds no internal word, no address and no code", () => {
    const all = [...strings(linkCopy), ...failures.map(([, sentence]) => sentence)];
    expect(all.length).toBeGreaterThan(70);
    for (const text of all) {
      expect(text).not.toMatch(/yt-dlp|localhost|127\.0|\b(38917|41873|46391)\b|undefined|NaN|[a-z]+_[a-z]+/i);
    }
  });

  it("writes lengths, the limit and sizes", () => {
    expect(lengthText(130 * 60_000)).toBe("2 h 10 min");
    expect(lengthText(120 * 60_000)).toBe("2 h");
    expect(lengthText(44.6 * 60_000)).toBe("45 min");
    expect(lengthText(20_000)).toBe("1 min");
    expect(limitText(90 * 60_000)).toBe("1 hour 30 minutes");
    expect(limitText(45 * 60_000)).toBe("45 minutes");
    expect(limitText(120 * 60_000)).toBe("2 hours");
    expect(sizeText(341_924_547)).toBe("342 MB");
    expect(sizeText(1_183_500_286)).toBe("1.2 GB");
    expect(sizeText(999_700_000)).toBe("1.0 GB");
  });

  it("says the trim, the limit, the time left and the room needed in plain words", () => {
    expect(linkCopy.box.help(90 * 60_000)).toBe("The video downloads on your computer, through Offcut Helper. Videos up to 1 hour 30 minutes.");
    expect(linkCopy.details.trim(130 * 60_000, 90 * 60_000)).toBe("This video is 2 h 10 min. Offcut uses its first 1 hour 30 minutes.");
    expect(linkCopy.downloading.left(42_000)).toBe("less than a minute left");
    expect(linkCopy.downloading.left(229_000)).toBe("about 4 min left");
    expect(linkCopy.downloading.speed(4_700_000)).toBe("4.7 MB a second");
    expect(linkFailures.disk_full({ needed_bytes: 2_603_700_629, free_bytes: 1_073_741_824 })).toBe("Free about 1.5 GB on this computer, then try again.");
    expect(linkFailures.disk_full()).toContain("not enough free space");
  });
});

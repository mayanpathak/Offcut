// V6.10 (P548, v6.10implementation D-1129): what a click that exports does first. A colour chosen a moment ago may
// still wait for its 200 ms, or be on its way into the open short: the file must have it. With `brand_kit` off the
// click does at once what it did before. Its own file, so that the buttons load nothing of the brand.

import { FEATURES } from "../config/features";
import { useBackgroundStore } from "../state/background-store";

/** The short that is open may not be the one its plan calls for: a new background, or a title that was to stand behind the person (P601). */
function callsForMore(): boolean {
  const { shown } = useBackgroundStore.getState();
  return (shown?.background ?? null) !== null || shown?.titleOwed === true;
}

/**
 * `run`, once the brand's last change is drawn, or after two seconds at the most. V6.11 (P590, D-1177): a short with a
 * new background is first opened as its plan calls for it, and nothing runs when that could not be done. `from` "list":
 * a batch's click, which waits for nothing of this: each of its shorts is opened anew.
 */
export function afterBrand(run: () => void, from?: "list"): void {
  if (from !== "list" && (FEATURES.new_background || FEATURES.words_behind) && callsForMore()) {
    // The file that does not load leaves today's export.
    void import("./before-export")
      .then((before) => before.beforeExport())
      .catch(() => "go" as const)
      .then((answer) => {
        if (answer === "go") {
          afterBrand(run, "list");
        }
      });
    return;
  }
  if (!FEATURES.brand_kit) {
    run();
    return;
  }
  void import("./apply-brand")
    .then((brand) => brand.brandSettled())
    .catch(() => undefined)
    .then(run);
}

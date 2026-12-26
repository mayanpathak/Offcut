// V6.10 (P548, v6.10implementation D-1129): what a click that exports does first. A colour chosen a moment ago may
// still wait for its 200 ms, or be on its way into the open short: the file must have it. With `brand_kit` off the
// click does at once what it did before. Its own file, so that the buttons load nothing of the brand.

import { FEATURES } from "../config/features";

/** `run`, once the brand's last change is drawn, or after two seconds at the most. */
export function afterBrand(run: () => void): void {
  if (!FEATURES.brand_kit) {
    run();
    return;
  }
  void import("./apply-brand")
    .then((brand) => brand.brandSettled())
    .catch(() => undefined)
    .then(run);
}

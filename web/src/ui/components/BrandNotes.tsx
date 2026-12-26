// V6.10 (P549, v6.10implementation D-1127, §10.3): under the export of a batch of shorts, that some files were made
// without the person's logo, because it could not be read. Nothing until it is true. The model is `BrollNotes.tsx`.
// Loaded only with the `brand_kit` flag.

import { useEffect } from "react";
import { Link } from "react-router";

import { brandExport as copy } from "../../copy/brand";
import { useBrandStore } from "../../state/brand-store";
import { useShortsStore } from "../../state/shorts-store";
import styles from "../styles/brand.module.css";

const SETTINGS_PATH = "/settings";

export function BatchLogoLine() {
  const batch = useShortsStore((state) => state.exporting?.phase);
  const files = useBrandStore((state) => state.logosLost);
  // A batch that is closed, or a new one, starts again at none.
  const before = batch === undefined || batch === "confirm" || batch === "choosing";
  useEffect(() => {
    if (before) {
      useBrandStore.setState({ logosLost: 0 });
    }
  }, [before]);
  return before || files === 0 ? null : (
    <p className={styles.hint} role="status" data-testid="batch-logo">
      {copy.noLogos(files)}
      <Link className={styles.link} to={SETTINGS_PATH}>
        {copy.settings}
      </Link>
      {copy.stop}
    </p>
  );
}

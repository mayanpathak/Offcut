// V6.10 (P550, v6.10implementation §14): what the settings page's list of what leaves, and the Privacy Policy, say of
// the person's brand: it never leaves the browser. Loaded only with `brand_kit` on, as `ControlLegal.tsx` is with
// its flag.

import { brandPrivacy as copy } from "../../copy/brand";
import styles from "../styles/pages.module.css";

/** The last row of "What leaves your device". */
export function BrandLeaves() {
  return (
    <tr data-testid="brand-leaves">
      <th scope="row">{copy.what}</th>
      <td>{copy.leaves}</td>
    </tr>
  );
}

/** The last section of the Privacy Policy, with the date of its own change; nothing in another document. */
export function BrandLegal({ doc }: { doc: string }) {
  return doc !== "privacy" ? null : (
    <section className={styles.section} data-testid="brand-legal">
      <h2 className={styles.heading}>{copy.what}</h2>
      <p className={styles.muted}>{copy.updated}</p>
      <p className={styles.text}>{copy.page}</p>
    </section>
  );
}

// V6.11 (P593, v6.11implementation §14): what the settings page's list of what leaves, and the Privacy Policy, say of a
// new background: the picture and the cut-out never leave the browser. Loaded only with `new_background` on, as
// `BrandLegal.tsx` is with its flag.

import { backgroundLegal as copy } from "../../copy/background";
import styles from "../styles/pages.module.css";

/** The last row of "What leaves your device". */
export function BackgroundLeaves() {
  return (
    <tr data-testid="background-leaves">
      <th scope="row">{copy.data}</th>
      <td>{copy.leaves}</td>
    </tr>
  );
}

/** The last section of the Privacy Policy, with the date of its own change; nothing in another document. */
export function BackgroundLegal({ doc }: { doc: string }) {
  return doc !== "privacy" ? null : (
    <section className={styles.section} data-testid="background-legal">
      <h2 className={styles.heading}>{copy.data}</h2>
      <p className={styles.muted}>{copy.updated}</p>
      <p className={styles.text}>{copy.page}</p>
    </section>
  );
}

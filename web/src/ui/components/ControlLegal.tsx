// V6.9 (v6.9implementation §12 "What leaves the device", §15.4, DC-70; P441): what the settings page's list of
// what leaves and the Privacy Policy gain with the control: the typed wish is a new kind of text, and the month's
// counts are kept with the account. The same four rows in both places, from `copy/control.ts`. Loaded only with
// `shorts_control` on, as V6.8's `BrollLegal.tsx` is with its flag.

import { controlLegal } from "../../copy/control";
import styles from "../styles/pages.module.css";

/** The rows at the end of "What leaves your device". */
export function ControlLeaves() {
  return controlLegal.rows.map((row) => (
    <tr key={row.data} data-testid="control-leaves">
      <th scope="row">{row.data}</th>
      <td>{row.leaves}</td>
    </tr>
  ));
}

/** The section at the end of the Privacy Policy, with the date of its own change; nothing in another document. */
export function ControlLegal({ doc }: { doc: string }) {
  if (doc !== "privacy") {
    return null;
  }
  return (
    <section className={styles.section} data-testid="control-legal">
      <h2 className={styles.heading}>{controlLegal.heading}</h2>
      <p className={styles.muted}>{controlLegal.updated}</p>
      {controlLegal.rows.map((row) => (
        <p className={styles.text} key={row.data}>
          <strong>{row.data}</strong>
          <br />
          {row.leaves}
        </p>
      ))}
    </section>
  );
}

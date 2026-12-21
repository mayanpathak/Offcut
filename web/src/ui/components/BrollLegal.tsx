// V6.8 (v6.8implementation §12, DC-60, Y-5; P403): what the settings page's list
// of what leaves and the Terms and the Privacy Policy gain with B-roll. The
// searches' words are there only with `stock_broll`: elsewhere they would speak
// of something nobody has. Loaded only with the `layers` flag. P412 (CP 1 Q4b,
// Q8): what speaks of the AI's part (the names' row and sentence, a suggestion's
// search) is there only while it is on (`ASK_BROLL`).

import { broll } from "../../copy/broll";
import { FEATURES } from "../../config/features";
import { ASK_BROLL } from "../../usecases/broll-ask";
import styles from "../styles/pages.module.css";

/** The rows at the end of "What leaves your device". */
export function BrollLeaves() {
  const { names, searches } = broll.leaves;
  const search = { data: searches.data, leaves: ASK_BROLL ? searches.leavesAsk : searches.leaves };
  return [...(ASK_BROLL ? [names] : []), ...(FEATURES.stock_broll ? [search] : [])].map((row) => (
    <tr key={row.data}>
      <th scope="row">{row.data}</th>
      <td>{row.leaves}</td>
    </tr>
  ));
}

/** The section at the end of the Terms or the Privacy Policy, with the date of its own change; nothing in another document. */
export function BrollLegal({ doc }: { doc: string }) {
  if (doc !== "terms" && doc !== "privacy") {
    return null;
  }
  const { legal } = broll;
  const stock = doc === "privacy" && FEATURES.stock_broll;
  const own = doc === "privacy" && ASK_BROLL ? legal.privacy.body.map((paragraph, i) => (i === 0 ? `${paragraph} ${legal.privacy.names}` : paragraph)) : legal[doc].body;
  const paragraphs = stock ? [...own, legal.searches] : own;
  return (
    <section className={styles.section} data-testid="broll-legal">
      <h2 className={styles.heading}>{stock ? legal.privacy.heading : legal.terms.heading}</h2>
      <p className={styles.muted}>{legal.updated}</p>
      {paragraphs.map((paragraph) => (
        <p className={styles.text} key={paragraph}>
          {paragraph}
        </p>
      ))}
    </section>
  );
}

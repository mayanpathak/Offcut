// Section 9: what else is live, and what is coming (designimplementation §5,
// §6; V6.10, DC-89). First "Also in Offcut today"; then what is not live yet,
// each with the chip "Coming soon" and no date (rule 2.4). A group with
// nothing left in it is not drawn. A footnote says that plans may change.

import { m } from "motion/react";

import { messages } from "../../copy/messages";
import landing from "../styles/landing.module.css";
import styles from "../styles/landing-cards.module.css";
import { Chip, SectionHead, useRise } from "./parts";

/** The cards of a row enter together, one after another (M7). */
const ROW = 3;

export function ComingSoon() {
  const copy = messages.landing;
  const soon = copy.soon;
  const rise = useRise();
  return (
    <section className={landing.section} id="soon" aria-labelledby="soon-heading">
      <div className={landing.container}>
        <SectionHead eyebrow={copy.eyebrows.soon} heading={soon.heading} headingId="soon-heading" lead={soon.lead} />
        <div className={styles.soonGroup}>
          <h3 className={styles.soonGroupTitle}>{soon.today.title}</h3>
          <ul className={styles.soonGrid}>
            {soon.today.items.map((item, index) => (
              <m.li className={styles.soonCard} key={item.title} data-testid="today-card" {...rise(index % ROW)}>
                <h4 className={styles.soonTitle}>{item.title}</h4>
                <p className={styles.soonLine}>{item.line}</p>
              </m.li>
            ))}
          </ul>
        </div>
        {[soon.next, soon.later].filter((group) => group.items.length > 0).map((group) => (
          <div className={styles.soonGroup} key={group.title}>
            <h3 className={styles.soonGroupTitle}>{group.title}</h3>
            <ul className={group === soon.next ? styles.soonGridNext : styles.soonGrid}>
              {group.items.map((item, index) => (
                <m.li className={styles.soonCard} key={item.title} data-testid="soon-card" {...rise(index % ROW)}>
                  <Chip className={styles.soonChip} dot>
                    {soon.chip}
                  </Chip>
                  <h4 className={styles.soonTitle}>{item.title}</h4>
                  <p className={styles.soonLine}>{item.line}</p>
                </m.li>
              ))}
            </ul>
          </div>
        ))}
        <p className={styles.soonFootnote}>{soon.footnote}</p>
      </div>
    </section>
  );
}

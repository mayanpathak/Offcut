// App (docs/app P529a; AP-29, D-1272): `/delete-account`, where a person asks for their account to be deleted without the
// app. The store's listing gives this address. Anyone may open it, signed in or not, on a phone or a computer; it exists in
// a build with `phone` on alone, is fetched by its own route alone, and asks the server nothing.

import { Link } from "react-router";

import { deleteAccountWords as words } from "../../copy/delete-account";
import { messages } from "../../copy/messages";
import styles from "../styles/pages.module.css";

export function DeleteAccountPage({ homePath }: { homePath: string }) {
  const mail = messages.legal.contactEmail;
  return (
    <main className={styles.page} data-theme="dark" data-testid="delete-account-page">
      <article className={styles.section}>
        <Link to={homePath}>{words.back}</Link>
        <h1 className={styles.title}>{words.title}</h1>
        <p className={styles.text}>{words.lead}</p>
        <section className={styles.section}>
          <h2 className={styles.heading}>{words.self.heading}</h2>
          <ol className={styles.text}>
            {words.self.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className={styles.text}>{words.self.after}</p>
        </section>
        <section className={styles.section}>
          <h2 className={styles.heading}>{words.ask.heading}</h2>
          <p className={styles.text} data-testid="delete-account-ask">
            {words.ask.before} <a href={`mailto:${mail}`}>{mail}</a> {words.ask.after}
          </p>
        </section>
        <section className={styles.section}>
          <h2 className={styles.heading}>{words.deleted.heading}</h2>
          <p className={styles.text}>{words.deleted.body}</p>
        </section>
        <section className={styles.section}>
          <h2 className={styles.heading}>{words.kept.heading}</h2>
          <ul className={styles.text}>
            {words.kept.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </article>
    </main>
  );
}

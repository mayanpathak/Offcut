// `/legal/:doc`: the Terms, the Privacy Policy and the Refund and Cancellation
// Policy (TS §13.1). The words are static, in messages.ts. A document that does
// not exist goes back to the landing page, as any unknown path does.

import { lazy, Suspense } from "react";
import { Link, Navigate, useParams } from "react-router";

import { FEATURES } from "../../config/features";
import { LEGAL_DOCS, type LegalDoc, messages } from "../../copy/messages";
import { layCharged } from "../../copy/phone-legal-pay";
import { pricesHidden } from "../../usecases/start-phone";
import styles from "../styles/pages.module.css";

// V6.8 (DC-60): the Terms' line and the Privacy Policy's section on the person's clips and stock video.
const BrollLegal = FEATURES.layers ? lazy(() => import("../components/BrollLegal").then((file) => ({ default: file.BrollLegal }))) : null;

// V6.9 (P441, DC-70): the Privacy Policy's section on asking for specific shorts.
const ControlLegal = FEATURES.shorts_control ? lazy(() => import("../components/ControlLegal").then((file) => ({ default: file.ControlLegal }))) : null;

// V6.10 (P550): the Privacy Policy's section on the person's brand.
const BrandLegal = FEATURES.brand_kit ? lazy(() => import("../components/BrandLegal").then((file) => ({ default: file.BrandLegal }))) : null;

// V6.11 (P593): the Privacy Policy's section on a new background.
const BackgroundLegal = FEATURES.new_background ? lazy(() => import("../components/BackgroundLegal").then((file) => ({ default: file.BackgroundLegal }))) : null;

function isLegalDoc(doc: string | undefined): doc is LegalDoc {
  return LEGAL_DOCS.some((known) => known === doc);
}

export function LegalPage({ homePath }: { homePath: string }) {
  const { doc } = useParams();
  if (!isLegalDoc(doc)) {
    return <Navigate to={homePath} replace />;
  }
  // App (P531, D-996): where prices are hidden, also off a phone's own screens, the Refund Policy's one sentence that
  // names buying has the app's words. A computer never enters; on a phone the overlay has laid them already.
  if (pricesHidden()) layCharged();
  const page = messages.legal.docs[doc];
  return (
    <main className={styles.page} data-theme="dark">
      <article className={styles.section}>
        <Link to={homePath}>{messages.settings.backLink}</Link>
        <h1 className={styles.title}>{page.title}</h1>
        <p className={styles.muted}>{messages.legal.updated}</p>
        {page.sections.map((section) => (
          <section className={styles.section} key={section.heading}>
            <h2 className={styles.heading}>{section.heading}</h2>
            {section.body.map((paragraph) => (
              <p className={styles.text} key={paragraph}>
                {paragraph}
              </p>
            ))}
          </section>
        ))}
        {BrollLegal === null ? null : (
          <Suspense fallback={null}>
            <BrollLegal doc={doc} />
          </Suspense>
        )}
        {ControlLegal === null ? null : (
          <Suspense fallback={null}>
            <ControlLegal doc={doc} />
          </Suspense>
        )}
        {BrandLegal === null ? null : (
          <Suspense fallback={null}>
            <BrandLegal doc={doc} />
          </Suspense>
        )}
        {BackgroundLegal === null ? null : (
          <Suspense fallback={null}>
            <BackgroundLegal doc={doc} />
          </Suspense>
        )}
        <p className={styles.text}>
          {messages.legal.contactLead} <a href={`mailto:${messages.legal.contactEmail}`}>{messages.legal.contactEmail}</a>
        </p>
      </article>
    </main>
  );
}

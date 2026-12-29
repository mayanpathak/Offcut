// "What leaves your device" (PS §12.7): its fixed rows, then every analytics
// event the app can send. The event rows are read from the generated
// allowlist, so this table cannot fall behind it (TS §25.1 P-4).

import { lazy, Suspense } from "react";

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { ANALYTICS_EVENT_DOCS } from "../../gen/api";
import styles from "../styles/components.module.css";

// V6.8 (DC-60): the names of the person's clips, and their stock searches.
const BrollLeaves = FEATURES.layers ? lazy(() => import("./BrollLegal").then((file) => ({ default: file.BrollLeaves }))) : null;

// V6.9 (P441, DC-70): the typed wish, the card's choices, the month's counts, and what never leaves.
const ControlLeaves = FEATURES.shorts_control ? lazy(() => import("./ControlLegal").then((file) => ({ default: file.ControlLeaves }))) : null;

// V6.10 (P550): the person's brand, which never leaves.
const BrandLeaves = FEATURES.brand_kit ? lazy(() => import("./BrandLegal").then((file) => ({ default: file.BrandLeaves }))) : null;

// V6.11 (P593): the background picture and the cut-out, which never leave.
const BackgroundLeaves = FEATURES.new_background ? lazy(() => import("./BackgroundLegal").then((file) => ({ default: file.BackgroundLeaves }))) : null;

export function WhatLeavesTable() {
  const copy = messages.settings;
  // V6.2 (P194, open item 35): with `ai_plan` on, the plan's row, after the sound's.
  const rows = FEATURES.ai_plan ? [...copy.rows.slice(0, 2), messages.plan.settings.row, ...copy.rows.slice(2)] : copy.rows;
  return (
    <div className={styles.tables}>
      <h2 className={styles.tableHeading}>{copy.whatLeavesHeading}</h2>
      <table className={styles.table} data-testid="what-leaves">
        <thead>
          <tr>
            <th scope="col">{copy.columns.data}</th>
            <th scope="col">{copy.columns.leaves}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.data}>
              <th scope="row">{row.data}</th>
              <td>{row.leaves}</td>
            </tr>
          ))}
          {BrollLeaves === null ? null : (
            <Suspense fallback={null}>
              <BrollLeaves />
            </Suspense>
          )}
          {ControlLeaves === null ? null : (
            <Suspense fallback={null}>
              <ControlLeaves />
            </Suspense>
          )}
          {BrandLeaves === null ? null : (
            <Suspense fallback={null}>
              <BrandLeaves />
            </Suspense>
          )}
          {BackgroundLeaves === null ? null : (
            <Suspense fallback={null}>
              <BackgroundLeaves />
            </Suspense>
          )}
        </tbody>
      </table>

      <h2 className={styles.tableHeading}>{copy.eventListHeading}</h2>
      <table className={styles.table} data-testid="analytics-events">
        <thead>
          <tr>
            <th scope="col">{copy.eventColumns.event}</th>
            <th scope="col">{copy.eventColumns.description}</th>
          </tr>
        </thead>
        <tbody>
          {ANALYTICS_EVENT_DOCS.map((doc) => (
            <tr key={doc.name}>
              <th scope="row">
                {copy.events[doc.name]}
                <code className={styles.eventName}>{doc.name}</code>
              </th>
              <td>{doc.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

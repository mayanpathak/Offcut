// V6.10 (P550, v6.10implementation §10.3, AC-8): on Free, with a brand that shows on this short: that it is exported
// on Creator. Under the counter beside Export, and in the export bar of the list. Nothing for a person who is signed
// out, on Creator, without a brand, or on a short that does not use it. Loaded only with `brand_kit` on.

import { brandExport } from "../../copy/brand";
import { useAuthStore } from "../../state/auth-store";
import { effectiveNow } from "../../state/blockers";
import { useBrandStore } from "../../state/brand-store";
import { useClipStore } from "../../state/clip-store";
import { useEntitlementStore } from "../../state/entitlement-store";
import styles from "../styles/brand.module.css";

/** `list`: beside the export of the kept shorts, where no one short is open. */
export function BrandExportNote({ list = false }: { list?: boolean }) {
  const drawn = useBrandStore((state) => state.drawn !== null);
  const off = useClipStore((state) => state.edit.brand_off === true);
  const account = useAuthStore((state) => state.status === "signed_in" || state.status === "anonymous_offline");
  // Read so that the line comes and goes with the plan while the page is open.
  useEntitlementStore((state) => state.claims);
  if (!drawn || (off && !list) || !account || effectiveNow()?.plan !== "free") {
    return null;
  }
  return (
    <span className={list ? styles.noteList : styles.note} data-testid="brand-export-note">
      {brandExport.free}
    </span>
  );
}

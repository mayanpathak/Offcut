// App (docs/app P488b, D-1096): the person's brand on a phone: one row in the Style tab in place of the whole form, which would
// push the voice and the music far down. It opens the form (`BrandForm.tsx`, in the panel beside) on a surface from the
// video down, so the video shows each choice as it is made: rules in `brand.module.css` place it there. Loaded by `lazy()`,
// only with `brand_kit` on.

import { brandForm } from "../../copy/brand";
import { phoneWords } from "../../copy/phone-words";
import { IconButton } from "../primitives/IconButton";
import styles from "./editor.module.css";
import { ChevronIcon, CloseIcon } from "./phone-icons";
import { useBack } from "./use-back";

export function PhoneBrand({ open, onOpen }: { open: boolean; onOpen: (open: boolean) => void }) {
  const close = (): void => { onOpen(false); };
  useBack(open, close);
  return (
    <>
      <button type="button" className={styles.brandRow} aria-expanded={open} onClick={() => { onOpen(true); }} data-testid="phone-brand">
        <span><b>{brandForm.title}</b><span>{brandForm.line}</span></span>
        <ChevronIcon />
      </button>
      {open ? (
        <div className={styles.music} data-testid="phone-brand-top">
          <h3>{brandForm.title}</h3>
          <span className={styles.plan}>{brandForm.plan}</span>
          <IconButton icon={<CloseIcon />} label={phoneWords.style.closeBrand} onClick={close} data-testid="brand-close" />
        </div>
      ) : null}
    </>
  );
}

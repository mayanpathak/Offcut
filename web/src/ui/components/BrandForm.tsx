// V6.10 (P548, v6.10implementation D-1129, D-1130, §10.1): the person's brand: two colours, a font and a logo. One form in
// two places, the Style tab and Settings; it knows of no short, so "Use my brand" is not here (`BrandSwitch.tsx`).
// Everything is kept as it is chosen, and there is nothing to press at the end. While an export or a batch runs it
// is disabled, wherever it is shown. Loaded by `lazy()`, only with `brand_kit` on.

import { useEffect, useId, useRef, useState } from "react";

import { brandForm as copy } from "../../copy/brand";
import { messages } from "../../copy/messages";
import { useAuthStore } from "../../state/auth-store";
import { type BrandFont, type BrandKit, useBrandStore } from "../../state/brand-store";
import { useEntitlementStore } from "../../state/entitlement-store";
import { useExportStore } from "../../state/export-store";
import { useShortsStore } from "../../state/shorts-store";
import { type BrandSaved, clearBrand, EMPTY_KIT, setBrand } from "../../usecases/set-brand";
import comic from "../assets/brand/comic.png";
import heavy from "../assets/brand/heavy.png";
import modern from "../assets/brand/modern.png";
import narrow from "../assets/brand/narrow.png";
import slanted from "../assets/brand/slanted.png";
import { Button } from "../primitives/Button";
import styles from "../styles/brand.module.css";
import { BrandColorField } from "./BrandColorField";
import { BrandLogoField } from "./BrandLogoField";
import { SignInDialog } from "./SignInDialog";

/** Each font's name in its own face: the page itself loads none of them (`brand_words.rs` drew these). */
const FONTS: readonly { font: BrandFont; picture: string }[] = [
  { font: "modern", picture: modern },
  { font: "heavy", picture: heavy },
  { font: "narrow", picture: narrow },
  { font: "comic", picture: comic },
  { font: "slanted", picture: slanted },
];

/** The kit with `member` set to `value`, or without it. */
function withColour(kit: BrandKit, member: "main" | "second", value: string | undefined): BrandKit {
  const next = { ...kit };
  delete next[member];
  return value === undefined ? next : { ...next, [member]: value };
}

function FontChoice({ value, onChoose }: { value: BrandFont; onChoose: (font: BrandFont) => void }) {
  const name = useId();
  return (
    <div className={styles.field} data-testid="brand-font">
      <div role="radiogroup" aria-labelledby={`${name}-label`} aria-describedby={`${name}-hint`}>
        <span id={`${name}-label`} className={styles.name}>
          {copy.font.label}
        </span>
        <div className={styles.fonts}>
          {FONTS.map(({ font, picture }) => (
            <label key={font} className={styles.font}>
              <input
                type="radio"
                className={styles.fontInput}
                name={name}
                value={font}
                checked={font === value}
                onChange={() => {
                  onChoose(font);
                }}
              />
              <img src={picture} alt={copy.font.names[font]} className={styles.fontName} />
            </label>
          ))}
        </div>
      </div>
      <p id={`${name}-hint`} className={styles.hint}>
        {copy.font.where}
      </p>
      <p className={styles.hint}>{copy.font.letters}</p>
    </div>
  );
}

/** Nobody is signed in, and that is known: the first moment of a page is not a sign-out. */
function useSignedOut(): boolean {
  const known = useAuthStore((state) => state.status !== "unknown" && state.status !== "signed_in");
  const nobody = useEntitlementStore((state) => state.claims === null);
  const none = useBrandStore((state) => state.sub === null);
  return known && nobody && none;
}

function SignedOut({ place }: Required<BrandFormProps>) {
  const [asking, setAsking] = useState(false);
  return (
    <section className={styles.form} data-place={place} aria-label={copy.title} data-testid="brand-signed-out">
      <p className={styles.hint}>{copy.signedOut.line}</p>
      <div className={styles.askRow}>
        <Button
          onClick={() => {
            setAsking(true);
          }}
        >
          {copy.signedOut.button}
        </Button>
      </div>
      {asking ? (
        <SignInDialog
          title={copy.signedOut.line}
          onClose={() => {
            setAsking(false);
          }}
        />
      ) : null}
    </section>
  );
}

/** "Remove my brand", which asks once. The focus goes to the question, and back to the button after "Cancel". */
function RemoveAll({ onRemove }: { onRemove: () => void }) {
  const [asking, setAsking] = useState<boolean>();
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Not at the start: nothing was pressed yet.
    if (asking !== undefined) {
      place.current?.querySelector<HTMLElement>(asking ? "[role=alertdialog]" : "button")?.focus();
    }
  }, [asking]);
  return (
    <div ref={place}>
      {asking === true ? (
        <div className={styles.ask} role="alertdialog" tabIndex={-1} aria-label={copy.removeAll.ask} data-testid="brand-remove-ask">
          <p className={styles.hint}>{copy.removeAll.ask}</p>
          <div className={styles.askRow}>
            <Button variant="danger" size="sm" data-testid="brand-remove-yes" onClick={onRemove}>
              {copy.removeAll.yes}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setAsking(false);
              }}
            >
              {copy.removeAll.no}
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          data-testid="brand-remove"
          onClick={() => {
            setAsking(true);
          }}
        >
          {copy.removeAll.button}
        </Button>
      )}
    </div>
  );
}

/** An export, or a batch of them, is at work: its files keep the brand they began with. */
function useExporting(): boolean {
  const one = useExportStore((state) => state.status !== "idle" && state.status !== "done" && state.status !== "failed");
  const batch = useShortsStore((state) => state.exporting?.phase);
  return one || batch === "choosing" || batch === "running" || batch === "waiting";
}

export type BrandFormProps = { place?: "panel" | "settings" };

export function BrandForm({ place = "panel" }: BrandFormProps) {
  return useSignedOut() ? <SignedOut place={place} /> : <Form place={place} />;
}

function Form({ place }: Required<BrandFormProps>) {
  const kit = useBrandStore((state) => state.kit);
  // The first moment of a page: whose brand this is has not been read yet. A quiet empty form, never the last person's.
  const unread = useBrandStore((state) => state.sub === null);
  const notDrawn = useBrandStore((state) => state.notDrawn);
  const locked = useExporting();
  const disabled = locked || unread;
  const titleId = useId();
  const title = useRef<HTMLHeadingElement>(null);
  /** How the last change ended; an older one that ends late says nothing. */
  const [saved, setSaved] = useState<BrandSaved>("saved");
  const last = useRef(0);
  const { main, second, font } = kit ?? EMPTY_KIT;

  const answer = (saving: Promise<BrandSaved>): void => {
    last.current += 1;
    const mine = last.current;
    void saving.then((how) => {
      if (mine === last.current) {
        setSaved(how);
      }
    });
  };
  const change = (next: (kit: BrandKit) => BrandKit, how: "moving" | "left"): void => {
    answer(setBrand(next, how));
  };
  const something = kit !== null && JSON.stringify(kit) !== JSON.stringify(EMPTY_KIT);

  return (
    <section className={styles.form} data-place={place} aria-labelledby={titleId} data-testid="brand-form">
      <div className={styles.head}>
        <h2 ref={title} id={titleId} tabIndex={-1} className={styles.title}>
          {copy.title}
        </h2>
        <span className={styles.plan}>{copy.plan}</span>
      </div>
      <p className={styles.hint}>{copy.line}</p>
      <div role="status">
        {locked ? <p className={styles.hint}>{messages.editor.availableAfterExport}</p> : null}
        {saved === "failed" || saved === "no_room" ? <p className={styles.problem}>{copy.notSaved}</p> : null}
        {notDrawn ? <p className={styles.problem}>{copy.notDrawn}</p> : null}
      </div>
      <fieldset className={styles.fields} disabled={disabled} aria-busy={unread}>
        <BrandColorField
          name={copy.colour.main}
          value={main}
          disabled={disabled}
          secondHelps={second === undefined}
          onChange={(hex, how) => {
            change((old) => withColour(old, "main", hex), how);
          }}
          data-testid="brand-main"
        />
        <BrandColorField
          name={copy.colour.second}
          value={second}
          disabled={disabled || main === undefined}
          hint={main === undefined ? copy.colour.mainFirst : copy.colour.secondHint}
          onChange={(hex, how) => {
            change((old) => withColour(old, "second", hex), how);
          }}
          data-testid="brand-second"
        />
        <FontChoice
          value={font}
          onChoose={(chosen) => {
            change((old) => ({ ...old, font: chosen }), "left");
          }}
        />
        <BrandLogoField
          kit={kit ?? EMPTY_KIT}
          disabled={disabled}
          onChange={(next) => {
            change(next, "left");
          }}
        />
        {something ? (
          <RemoveAll
            onRemove={() => {
              answer(clearBrand());
              title.current?.focus();
            }}
          />
        ) : null}
      </fieldset>
    </section>
  );
}

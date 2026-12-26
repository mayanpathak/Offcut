// V6.10 (P549, v6.10implementation D-1126, D-1119, §10.1): the brand's logo: choosing a picture, the logo as it is
// kept, on a dark and on a light square, its corner, and "Show the logo". The file itself never leaves the device.

import { useEffect, useRef, useState } from "react";

import { brandForm } from "../../copy/brand";
import { type BrandCorner, type BrandKit, useBrandStore } from "../../state/brand-store";
import { type LogoRefusal, logoPicture, takeLogo } from "../../usecases/brand-logo-intake";
import { useBlobUrl } from "../hooks/use-blob-url";
import { Button } from "../primitives/Button";
import { SegmentedControl } from "../primitives/SegmentedControl";
import { Switch } from "../primitives/Switch";
import styles from "../styles/brand.module.css";

const copy = brandForm.logo;
const ACCEPT = "image/png,image/jpeg,image/webp";
const CORNERS: readonly { value: BrandCorner; label: string }[] = [
  { value: "top_left", label: copy.corners.top_left },
  { value: "top_right", label: copy.corners.top_right },
];

/** The kept picture, on both squares; `onGone` when its file cannot be read any more. */
function Pictures({ sha16, onGone }: { sha16: string; onGone: () => void }) {
  const [picture, setPicture] = useState<Blob>();
  const gone = useRef(onGone);
  useEffect(() => {
    gone.current = onGone;
  });
  useEffect(() => {
    let here = true;
    void logoPicture(sha16).then((found) => {
      if (!here) {
        return;
      }
      setPicture(found);
      if (found === undefined) {
        gone.current();
      }
    });
    return () => {
      here = false;
    };
  }, [sha16]);
  const url = useBlobUrl(picture);
  return url === undefined ? null : (
    <div className={styles.logos}>
      <span className={styles.logoDark}>
        <img src={url} alt={copy.onDark} />
      </span>
      <span className={styles.logoLight}>
        <img src={url} alt={copy.onLight} />
      </span>
    </div>
  );
}

export type BrandLogoFieldProps = { kit: BrandKit; disabled: boolean; onChange: (change: (kit: BrandKit) => BrandKit) => void };

export function BrandLogoField({ kit: { logo, logoOn, corner }, disabled, onChange }: BrandLogoFieldProps) {
  const files = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [refused, setRefused] = useState<LogoRefusal>();
  const [opaque, setOpaque] = useState(false);
  /** The last file chosen: an older one that is read later is not the logo. */
  const last = useRef(0);

  const choose = async (file: File): Promise<void> => {
    last.current += 1;
    const mine = last.current;
    const { sub } = useBrandStore.getState();
    setRefused(undefined);
    setReading(true);
    const taken = await takeLogo(file);
    // Another file since, or another person: this one is nobody's logo.
    if (mine !== last.current) {
      return;
    }
    setReading(false);
    if (useBrandStore.getState().sub !== sub) {
      return;
    }
    if ("refused" in taken) {
      setRefused(taken.refused);
      return;
    }
    setOpaque(taken.opaque);
    onChange((old) => ({ ...old, logo: taken.logo, logoOn: true }));
  };
  const remove = (): void => {
    last.current += 1;
    setReading(false);
    setRefused(undefined);
    onChange((old) => {
      const next = { ...old };
      delete next.logo;
      return next;
    });
  };

  return (
    <div className={styles.field} data-testid="brand-logo">
      <span className={styles.name}>{copy.label}</span>
      {logo === undefined ? null : (
        <Pictures
          key={logo.sha16}
          sha16={logo.sha16}
          onGone={() => {
            setRefused("not_a_picture");
          }}
        />
      )}
      <div className={styles.askRow}>
        <Button disabled={disabled || reading} onClick={() => files.current?.click()} data-testid="brand-logo-choose">
          {logo === undefined ? copy.choose : copy.change}
        </Button>
        {logo === undefined ? null : (
          <button type="button" className={styles.textButton} aria-label={copy.removeNamed} disabled={disabled} onClick={remove}>
            {copy.remove}
          </button>
        )}
        <input
          ref={files}
          type="file"
          accept={ACCEPT}
          hidden
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file !== undefined) {
              void choose(file);
            }
            // The same file can be chosen again: the field keeps nothing.
            event.target.value = "";
          }}
          data-testid="brand-logo-file"
        />
      </div>
      <div role="status">
        {reading ? <p className={styles.hint}>{copy.reading}</p> : null}
        {refused === undefined ? null : <p className={styles.problem}>{copy.refused[refused]}</p>}
      </div>
      <p className={styles.hint}>{copy.help}</p>
      {logo === undefined ? null : (
        <>
          {opaque ? <p className={styles.hint}>{copy.opaque}</p> : null}
          <div className={styles.cornerRow}>
            <span className={styles.hint} aria-hidden="true">
              {copy.corner}
            </span>
            <SegmentedControl
              options={CORNERS}
              value={corner}
              label={copy.corner}
              disabled={disabled}
              onChange={(chosen) => {
                onChange((old) => ({ ...old, corner: chosen }));
              }}
            />
          </div>
          <Switch
            checked={logoOn}
            label={copy.show}
            hint={copy.showHint}
            disabled={disabled}
            onChange={(on) => {
              onChange((old) => ({ ...old, logoOn: on }));
            }}
            data-testid="brand-logo-on"
          />
        </>
      )}
    </div>
  );
}

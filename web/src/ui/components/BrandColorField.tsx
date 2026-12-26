// V6.10 (P548, v6.10implementation D-1129, §10.1): one colour of the brand: the picker, the field of its six
// characters, "Remove", a few colours by name (D-1156), and what becomes of it on the shorts. While a person types, only six valid characters
// change anything; three count, and a wrong field is told, when it is left. The picker and typing are "moving",
// leaving is "left". The colour shown is never what a style sheet says: it is the fill of a small drawing, since a
// component has no inline style.

import { useEffect, useId, useRef, useState } from "react";

import { brandForm } from "../../copy/brand";
import { closeToWhite, drawnColor, isHex, NAMED_COLORS, type NamedColor, threeToSix } from "../../usecases/brand-colors";
import styles from "../styles/brand.module.css";

const copy = brandForm.colour;
/** Where the picker opens while no colour is set: in the middle of its field, not in black. */
const OPENS_AT = "#1a73e8";

function Square({ colour }: { colour: string | undefined }) {
  return (
    <svg className={styles.square} viewBox="0 0 24 24" aria-hidden="true" data-colour={colour ?? ""}>
      {colour === undefined ? <path className={styles.squareEmpty} d="M4 20 20 4" /> : <rect width="24" height="24" fill={colour} />}
    </svg>
  );
}

const NAMES = Object.keys(NAMED_COLORS) as NamedColor[];

/** The major colours by name, for whoever has no code: a choice like the font's. */
function ByName({ label, value, disabled, onChoose }: { label: string; value: string | undefined; disabled: boolean; onChoose: (hex: string) => void }) {
  const group = useId();
  return (
    <div className={styles.names} role="radiogroup" aria-label={label}>
      {NAMES.map((name) => (
        <label key={name} className={styles.named}>
          <input
            type="radio"
            className={styles.fontInput}
            name={group}
            value={name}
            disabled={disabled}
            checked={value === NAMED_COLORS[name]}
            onChange={() => {
              onChoose(NAMED_COLORS[name]);
            }}
          />
          <Square colour={NAMED_COLORS[name]} />
          <span>{copy.named[name]}</span>
        </label>
      ))}
    </div>
  );
}

/** What the shorts show of `chosen`, when that is something to be told. */
function OnYourShorts({ chosen, helps }: { chosen: string; helps: boolean }) {
  const { hex, why } = drawnColor(chosen);
  let line: string | undefined;
  if (why === "neutral") {
    line = helps ? `${copy.neutral} ${copy.neutralHelp}` : copy.neutral;
  } else if (why === "lifted") {
    line = copy.lifted;
  } else if (closeToWhite(hex)) {
    line = copy.pale;
  }
  return (
    <>
      {hex === chosen ? null : (
        <div className={styles.pair}>
          <Square colour={chosen} />
          <span>{copy.exact}</span>
          <Square colour={hex} />
          <span>{copy.drawn}</span>
        </div>
      )}
      {line === undefined ? null : <p className={styles.hint}>{line}</p>}
    </>
  );
}

export type BrandColorFieldProps = {
  name: string;
  value: string | undefined;
  disabled: boolean;
  /** A line under the name: what the colour is for, or why it cannot be set. */
  hint?: string;
  /** A grey says that a second colour would help. */
  secondHelps?: boolean;
  onChange: (hex: string | undefined, how: "moving" | "left") => void;
  "data-testid": string;
};

export function BrandColorField({ name, value, disabled, hint, secondHelps = false, onChange, "data-testid": testId }: BrandColorFieldProps) {
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  const code = useRef<HTMLInputElement>(null);
  /** What stands in the field while it is not the colour: being typed, or left wrong. */
  const [typed, setTyped] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);

  const change = (hex: string, how: "moving" | "left"): void => {
    onChange(hex.toLowerCase(), how);
  };
  const forget = (): void => {
    setTyped(null);
    setWrong(false);
  };

  // The picker says "input" while it moves (React's `onChange`) and "change" when it closes, which React has no name for.
  const closed = useRef(change);
  useEffect(() => {
    closed.current = change;
  });
  useEffect(() => {
    const el = picker.current;
    const onClose = (): void => {
      if (el !== null) {
        closed.current(el.value, "left");
      }
    };
    el?.addEventListener("change", onClose);
    return () => {
      el?.removeEventListener("change", onClose);
    };
  }, []);

  const leave = (): void => {
    if (typed === null) {
      return;
    }
    const hex = threeToSix(`${copy.sign}${typed}`);
    if (isHex(hex)) {
      change(hex, "left");
      forget();
    } else if (typed === "") {
      // Emptied and left: "Remove" is the way to have no colour.
      forget();
    } else {
      setWrong(true);
    }
  };

  return (
    <div className={styles.field} data-testid={testId}>
      <span className={styles.name}>{name}</span>
      {hint === undefined ? null : (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
      <div className={styles.colourRow}>
        <span className={styles.pick}>
          <Square colour={value} />
          <input
            ref={picker}
            type="color"
            className={styles.pickInput}
            aria-label={copy.pick(name)}
            disabled={disabled}
            value={value ?? OPENS_AT}
            onChange={(event) => {
              forget();
              change(event.target.value, "moving");
            }}
          />
        </span>
        <span className={styles.code} data-wrong={wrong ? "" : undefined}>
          <span aria-hidden="true">{copy.sign}</span>
          <input
            ref={code}
            type="text"
            className={styles.codeInput}
            aria-label={copy.code(name)}
            aria-invalid={wrong}
            aria-describedby={wrong ? `${id}-wrong` : hint === undefined ? undefined : `${id}-hint`}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            placeholder={copy.none}
            value={typed ?? value?.slice(1).toUpperCase() ?? ""}
            onChange={(event) => {
              const text = event.target.value.replace(/[#\s]/gu, "");
              setTyped(text);
              setWrong(false);
              if (isHex(`${copy.sign}${text}`)) {
                change(`${copy.sign}${text}`, "moving");
              }
            }}
            onBlur={leave}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                leave();
              }
            }}
          />
        </span>
        {value === undefined ? null : (
          <button
            type="button"
            className={styles.textButton}
            aria-label={copy.removeNamed(name)}
            disabled={disabled}
            onClick={() => {
              forget();
              onChange(undefined, "left");
              // This button is gone in a moment.
              code.current?.focus();
            }}
          >
            {copy.remove}
          </button>
        )}
      </div>
      {wrong ? (
        <p id={`${id}-wrong`} className={styles.problem} role="alert">
          {copy.wrong}
        </p>
      ) : null}
      <ByName
        label={copy.byName(name)}
        value={value}
        disabled={disabled}
        onChoose={(hex) => {
          forget();
          change(hex, "left");
        }}
      />
      {value === undefined || disabled ? null : <OnYourShorts chosen={value} helps={secondHelps} />}
    </div>
  );
}

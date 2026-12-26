// V6.10 (P542; v6.10implementation D-1117, D-1119, D-1127, §6.4): the person's logo on its way to the
// session. The page names it by its hash in the edit's kit; its file is on the device
// (`brand/<sha16>.png`), read here and handed over before the scene that asks for it. A logo that
// cannot be read never fails anything: the short is drawn without it, and an export says so.

import type { EditState, OutMs } from "../../gen/domain";
import { brandLogoPath, getFile } from "../../persistence/opfs";
import type { RenderSession } from "../../wasm/load-render";
import type { ExportedBrolls } from "../protocol";

/** What is read of the kit here: workers may not import `state`. */
type WithLogo = EditState & { brand?: { logo?: { sha16: string } } };

type LogoSession = Pick<RenderSession, "set_logo" | "logo_missing">;

/** The file read last. It stays across sessions, so a file another tab removed does not end a batch's logo. */
let read: { sha16: string; png: Uint8Array } | undefined;
/** What was handed over, and to which session: that one is not given it again. */
let handed: { sha16: string; session: LogoSession } | undefined;

function logoOf(edit: EditState): string | undefined {
  return (edit as WithLogo).brand?.logo?.sha16;
}

async function pngOf(sha16: string): Promise<Uint8Array> {
  if (read?.sha16 !== sha16) {
    const file = await getFile(brandLogoPath(sha16));
    read = { sha16, png: new Uint8Array(await file.arrayBuffer()) };
  }
  return read.png;
}

/** Whether the file was read and `session` took it. Without it the short is drawn as it is, and `missingLogo` tells the export. */
async function hands(session: LogoSession, sha16: string): Promise<boolean> {
  try {
    session.set_logo(sha16, await pngOf(sha16));
    return true;
  } catch {
    return false;
  }
}

/**
 * Before a `set_scene`: the logo the edit's kit names, read and handed to the session. Never throws. It
 * counts as handed only once `set_logo` has returned, for this session: a read that ends after the
 * session was closed counts for none, and a file that failed is tried again at the next scene.
 */
export async function giveLogo(session: LogoSession, edit: EditState): Promise<void> {
  const sha16 = logoOf(edit);
  if (sha16 === undefined || (handed?.sha16 === sha16 && handed.session === session)) {
    return;
  }
  if (await hands(session, sha16)) {
    handed = { sha16, session };
  }
}

/** A style card shows one instant: its scene asks about the logo there only (D-1119). Nothing without a logo. */
export function stillAt(edit: EditState, at: OutMs): { stillAt?: OutMs } {
  return logoOf(edit) === undefined ? {} : { stillAt: at };
}

/**
 * For an export's answer, read after its last frame: a damaged file is found only when it is drawn. Its bytes are
 * let go: the same picture, chosen again, has the same name, and its file is a whole one then.
 */
export function missingLogo(session: LogoSession): Pick<ExportedBrolls, "logoMissing"> {
  if (!session.logo_missing()) {
    return {};
  }
  read = undefined;
  handed = undefined;
  return { logoMissing: true };
}

/** With the session: what was handed over, not the file read. */
export function forgetLogo(): void {
  handed = undefined;
}

// App (docs/app §6.5, D-1089): a chosen video on its way in, as Home shows it. The use case writes, Home reads. The file
// itself is never here, only its first picture, made small.

import { create } from "zustand";

/**
 * `opening`: the session, the captions service and the file are looked at. `sign_in`: it waits for the sign-in.
 * `again`: signed in, but the
 * video was too large to be kept meanwhile. `no_captions`: the captions service cannot be reached, so nothing starts; the file is still held. `refused`: this video
 * cannot be taken, and `code` says why. `long`: it is a long one, and its own page goes on.
 */
export type IntakeStep = "none" | "opening" | "sign_in" | "again" | "no_captions" | "refused" | "long";

export type PhoneIntake = {
  step: IntakeStep;
  code: string | null;
  /** The first picture of the video taken last; it stays for the screens that show the video. */
  picture: Blob | null;
  /** The clip the person went Home from, still open behind it. */
  away: string | null;
};

export const NO_INTAKE: PhoneIntake = { step: "none", code: null, picture: null, away: null };

export const useIntakeStore = create<PhoneIntake>(() => NO_INTAKE);

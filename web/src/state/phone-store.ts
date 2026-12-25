// App (docs/app §6.2): whether this visit is a phone's, and inside the Android package. Not a zustand store: it is set
// once before the first render and never changes while a component is mounted (D-1050), so nobody subscribes to it.

export type PhoneState = { readonly phone: boolean; readonly inApp: boolean };

/** A computer, a tablet, an iPhone, and a phone whose screens failed to load. */
export const PHONE_OFF: PhoneState = Object.freeze({ phone: false, inApp: false });

let current: PhoneState = PHONE_OFF;

export function phoneState(): PhoneState {
  return current;
}

/** Only `usecases/start-phone.ts` calls this. */
export function setPhoneState(state: PhoneState): void {
  current = state;
}

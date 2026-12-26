// App (docs/app §6.2): what a phone's window remembers while it is open, across a page that is loaded again. A window whose
// storage is closed remembers nothing, and every reader takes that for "no".

function kept(): Storage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

export function setMark(name: string): void {
  kept()?.setItem(name, "1");
}

export function marked(name: string): boolean {
  return (kept()?.getItem(name) ?? null) !== null;
}

export function unmark(name: string): void {
  kept()?.removeItem(name);
}

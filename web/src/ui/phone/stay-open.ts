// App (docs/app §8.4, P496): a file field tells the page when the person came back without a file, and that "cancel" goes
// up through the page. The B-roll picker is a native dialog that closes on "cancel", its own word for Android's back, and
// took the field's for it. On a phone the field's own is stopped on its way; the dialog's still arrives.

import { useEffect } from "react";

function stop(e: Event): void {
  if (e.target instanceof HTMLInputElement && e.target.type === "file" && e.target.closest("dialog") !== null) {
    e.stopPropagation();
  }
}

/** While the caller is shown, a chooser left without a file closes no dialog. */
export function useStayOpen(): void {
  useEffect(() => {
    document.addEventListener("cancel", stop, true);
    return () => {
      document.removeEventListener("cancel", stop, true);
    };
  }, []);
}

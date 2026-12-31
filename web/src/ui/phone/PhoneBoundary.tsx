// App (docs/app §6.3, D-1028, D-1052): what stands around a phone's screens. One that fails to load, or breaks, marks
// the visit and loads the page again: `decidePhone` then answers "no phone", no phone file is asked for again, and the
// person sees today's page. Every computer fetches this file, with the pages that use it; there it is never drawn.

import { Component, type ReactNode } from "react";

import { DENIED_MARK, mark } from "../../usecases/start-phone";

type Props = { children: ReactNode; /** For the test: jsdom loads no page. */ reload?: () => void };

function loadAgain(): void {
  window.location.reload();
}

export class PhoneBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(): void {
    // Without the mark the next load would fail the same way and load again, for ever: then the page stays as it is.
    if (mark(DENIED_MARK)) {
      (this.props.reload ?? loadAgain)();
    }
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

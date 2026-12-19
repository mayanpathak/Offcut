// The core's routing entry for a file that came from a pasted link (docs/link D-810). `load-core.ts` is a closed file
// of the Link release and stays the only one that fetches or instantiates the module; this takes what it loaded.

import type { CoreApi, Routed } from "./load-core";
import { route_probe_link } from "./pkg/core/offcut_core";

/** `core` with its routing entry answering as `route_probe_link`: always from the long page, up to 90 minutes. */
export function withLinkRoute(core: CoreApi): CoreApi {
  return {
    ...core,
    routeProbeWith: (probe, detail, answers, _entry, flags, accept) =>
      route_probe_link(probe, detail, answers.video, answers.opus, flags, accept.opus) as Routed,
  };
}

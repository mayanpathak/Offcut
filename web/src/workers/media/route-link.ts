// `routeFile` for a file that came from a pasted link (docs/link D-810): the media worker's own steps, handed in, with
// the core's link route. The helper's files are H.264 always (D-793), so nothing is asked about a conversion.

import type { Bytes, Entry, RejectReason, RouteFlags } from "../../gen/domain";
import { withLinkRoute } from "../../wasm/link-core";
import { type CoreApi, type CoreSourceDemuxer, loadCore, type Routed } from "../../wasm/load-core";
import type { AudioAccept, SourceFailed } from "../protocol";

/** The media worker's steps, as `routeFileAs` runs them. */
export type RouteSteps = {
  open(core: CoreApi, file: File): CoreSourceDemuxer | { rejected: RejectReason } | SourceFailed;
  route(core: CoreApi, d: CoreSourceDemuxer, size: Bytes, entry: Entry, flags: RouteFlags, accept: AudioAccept | undefined): Promise<Routed>;
  asFailed(thrown: unknown): SourceFailed | undefined;
};

export async function routeLink(p: { file: File; flags: RouteFlags; accept?: AudioAccept }, steps: RouteSteps): Promise<Routed | SourceFailed> {
  const core = withLinkRoute(await loadCore());
  const d = steps.open(core, p.file);
  if ("rejected" in d || "failed" in d) {
    return d;
  }
  try {
    return await steps.route(core, d, p.file.size as Bytes, "long", p.flags, p.accept);
  } catch (thrown) {
    const failed = steps.asFailed(thrown);
    if (failed !== undefined) {
      return failed;
    }
    throw thrown;
  } finally {
    d.free();
  }
}

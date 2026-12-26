// V6.6b (QT21, known issue 3; the founder's Q6, 2026-12-12): "Faster: 720p",
// the export's second choice beside Export, with the finished look. Only a
// Creator sees it: Free already exports at 720p. It is not remembered: each
// click is one export at 720 x 1280, its file named "-720p"; Export stays 1080p.

import { fasterCopy } from "../../copy/look";
import type { ClipId } from "../../gen/domain";
import { effectiveNow } from "../../state/blockers";
import { useEntitlementStore } from "../../state/entitlement-store";
import { afterBrand } from "../../usecases/after-brand";
import { startExport } from "../../usecases/start-export";
import { Button } from "../primitives/Button";

export function FasterExport({ clipId, disabled, disabledReason }: { clipId: ClipId | undefined; disabled: boolean; disabledReason?: string }) {
  // Read so that the choice is drawn again when the plan changes.
  useEntitlementStore((state) => state.claims);
  useEntitlementStore((state) => state.outboxFree);
  if (effectiveNow()?.plan !== "creator") {
    return null;
  }
  return (
    <Button
      variant="secondary"
      size="sm"
      data-testid="export-faster"
      disabled={disabled || clipId === undefined}
      {...(disabled && disabledReason !== undefined ? { disabledReason } : {})}
      onClick={() => {
        if (clipId !== undefined) {
          afterBrand(() => void startExport(clipId, { faster: true }));
        }
      }}
    >
      {fasterCopy.button}
    </Button>
  );
}

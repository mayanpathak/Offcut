// V6.10 (P548, v6.10implementation D-1125, §10.2): "Use my brand", on the short that is open. Off, this short keeps
// Offcut's own colours and font and has no logo. Only in the Style tab, above the form, and only with a brand that
// draws something. A step of the history like any other switch. Loaded by `lazy()`, only with `brand_kit` on.

import { brandSwitch } from "../../copy/brand";
import { messages } from "../../copy/messages";
import { useBrandStore } from "../../state/brand-store";
import { useClipStore } from "../../state/clip-store";
import { usePreviewStore } from "../../state/preview-store";
import { drawnOf } from "../../usecases/brand-colors";
import { setUseMyBrand } from "../../usecases/set-brand";
import { Switch } from "../primitives/Switch";

export function BrandSwitch() {
  const off = useClipStore((state) => state.edit.brand_off === true);
  const kit = useBrandStore((state) => state.kit);
  const locked = usePreviewStore((state) => state.status === "locked");
  if (drawnOf(kit) === null) {
    return null;
  }
  return (
    <Switch
      checked={!off}
      label={brandSwitch.label}
      hint={brandSwitch.hint}
      disabled={locked}
      {...(locked ? { disabledReason: messages.editor.availableAfterExport } : {})}
      onChange={(on) => {
        void setUseMyBrand(on);
      }}
      data-testid="use-my-brand"
    />
  );
}

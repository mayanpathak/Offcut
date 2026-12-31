// `/app`: the editor. One clip at a time, and what the page shows is where
// that clip is on its way: the drop zone, the processing card, the preview
// with the export, or what went wrong, always in the same layout
// (v4implementation D-178). From the preview and from a clip that ended badly
// there is a way to start over (J2 to J10).

import { useEffect } from "react";
import { lazy, Suspense } from "react"; // App (P471)

import { DEV_HOOKS } from "../../config/env";
import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { useUiStore } from "../../state/ui-store";
import { importClip } from "../../usecases/import-clip";
import { takeHandOff } from "../../usecases/import-source";
import { installDevHooks } from "../dev-hooks";
import { EditorLayout } from "../layout/EditorLayout";
import { useStageView } from "../layout/Stage";
import { phoneState } from "../../state/phone-store"; // App (P471)
import { PhoneBoundary } from "../phone/PhoneBoundary"; // App (P471)

// The development hooks, outside a production build only (D-155): there
// `DEV_HOOKS` is false and the build drops the branch and the module.
if (DEV_HOOKS) {
  installDevHooks();
}

// App (docs/app D-990): a phone's own screens, a chunk no build without the flag asks for and no computer fetches.
const PhoneEditorPage = FEATURES.phone ? lazy(() => import("../phone/PhoneEditorPage").then((file) => ({ default: file.PhoneEditorPage }))) : null;

export function EditorPage({ accountPath, longPath }: { accountPath: string; longPath?: string }) {
  const view = useStageView();
  // V6.1 (D-421): a short file dropped on the long page opens here, as a clip.
  useEffect(() => {
    const file = FEATURES.long_video ? takeHandOff("clip") : undefined;
    if (file !== undefined) {
      useUiStore.getState().pushToast({ id: "short-hand-over", message: messages.long.shortHandOver });
      void importClip(file, "user");
    }
  }, []);
  if (PhoneEditorPage !== null && phoneState().phone) {
    return <PhoneBoundary><Suspense fallback={null}><PhoneEditorPage accountPath={accountPath} {...(longPath === undefined ? {} : { longPath })} /></Suspense></PhoneBoundary>;
  }
  return <EditorLayout view={view} accountPath={accountPath} {...(longPath === undefined ? {} : { longPath })} />;
}

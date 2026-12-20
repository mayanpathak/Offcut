// V6.8 (v6.8implementation D-858; P397): an address for a picture or a clip
// that this page holds in memory, for as long as the component that shows it
// is drawn. It is released with it, or when another takes its place.

import { useEffect, useState } from "react";

/** The address of `blob`; `undefined` until it has one. */
export function useBlobUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (blob === undefined) {
      setUrl(undefined);
      return undefined;
    }
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => {
      URL.revokeObjectURL(made);
    };
  }, [blob]);
  return url;
}

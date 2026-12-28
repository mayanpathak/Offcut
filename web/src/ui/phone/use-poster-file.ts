// App (docs/app P471, P507): a short's own picture, by its file, for as long as it is shown.

import { useEffect, useState } from "react";

import { posterUrl } from "../../usecases/short-poster";

export function usePosterFile(path: string | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let live = true;
    let made: string | undefined;
    if (path !== undefined) {
      void posterUrl(path).then((u) => {
        made = u;
        if (live) setUrl(u);
        else if (u !== undefined) URL.revokeObjectURL(u);
      });
    }
    return () => {
      live = false;
      setUrl(undefined);
      if (made !== undefined) URL.revokeObjectURL(made);
    };
  }, [path]);
  return url;
}

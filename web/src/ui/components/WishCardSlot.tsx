// V6.9 (v6.9implementation §15.1, point 1): where an old screen shows the wish card. The card, its words and its
// store are a chunk of their own, asked for only when this is drawn, and it is drawn only with `shorts_control` on.
// The old screens import this small file and nothing else of the control.

import { lazy, Suspense } from "react";

import type { WishCardProps } from "./WishCard";

const WishCard = lazy(() => import("./WishCard").then((file) => ({ default: file.WishCard })));

export function WishCardSlot(props: WishCardProps) {
  return (
    <Suspense fallback={null}>
      <WishCard {...props} />
    </Suspense>
  );
}

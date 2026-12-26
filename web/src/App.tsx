import { RouterProvider } from "react-router";

import { router } from "./routes";
import { phoneRoot } from "./usecases/start-phone";

export function App() {
  // App (docs/app D-1052): on a phone its own root stands around the router; on a computer there is none.
  const Root = phoneRoot();
  if (Root !== null) return <Root router={router} />;
  return <RouterProvider router={router} />;
}

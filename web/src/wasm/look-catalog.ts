// V6.6b (P295, v6.6bimplementation D-664, D-691): the catalog this build's
// render worker validates a plan against. The render module's `validate_plan`,
// `set_scene`, `validate_clip` and `build_time_map` take an optional
// `catalog`; absent, they read catalog 2, as before V6.6b. A build with
// `finished_look` names catalog 4, the one `usecases/request-plan.ts` asks
// the API for.
//
// The flag is read from the build-time define, as config/features.ts reads it
// and as workers/pool.ts reads `vision` (this layer may not import `config`).
// Absent where no bundler ran, and then off, as the flag's default is.

import { CATALOG_LOOK } from "../gen/domain";

declare const __OFFCUT_FEATURES__: { finished_look?: boolean } | undefined;

/** Whether this build has `finished_look`. */
export const LOOK_ON = typeof __OFFCUT_FEATURES__ !== "undefined" && __OFFCUT_FEATURES__.finished_look === true;

/**
 * An input of the render module at this build's catalog. Without the flag it
 * is `input` itself, the object of before V6.6b with no new member; with it, a
 * copy that names catalog 4.
 */
export function atCatalog<T extends object>(input: T, on: boolean = LOOK_ON): T {
  return on ? { ...input, catalog: CATALOG_LOOK } : input;
}

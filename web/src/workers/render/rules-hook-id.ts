// V6.7 QT14 (the audit's item 19): the id the render worker's scene gives the hook title it adds
// to a plan of the rules (`ValidPlan::with_rules_hook`, `offcut-plan/src/validate.rs`): one above
// the highest id validation kept, and 1 with none kept. The plan holds no item for that title, so
// its switch in the editor writes the user's choice at this id (`toggle-rules-hook.ts`). The rule
// is held on both sides: `offcut-plan/tests/rules_hook.rs` and `rules-hook-id.test.ts`.

import type { EventId } from "../../gen/domain";

/** The largest id (`u64::MAX`): the scene's addition stops there (`saturating_add`). */
const ID_MAX = 18446744073709551615n;

/** The added title's id for a scene that kept `kept`. An id is a 64-bit hash: no number holds it. */
export function rulesHookId(kept: readonly EventId[]): EventId {
  let highest: bigint | undefined;
  for (const id of kept) {
    const value = BigInt(id);
    if (highest === undefined || value > highest) {
      highest = value;
    }
  }
  if (highest === undefined) {
    return "1" as EventId;
  }
  return String(highest === ID_MAX ? ID_MAX : highest + 1n) as EventId;
}

// Where the Offcut Helper is (docs/link/linkimplementation.md D-784 to D-786): a program on the person's own
// computer, never a server. `net/helper-client.ts` is the only module that calls these addresses. The security
// header (web/vercel.json, DC-41) and scripts/check-hosts.mjs name the same three; a test compares them.

/** The helper listens on the first free one of these ports, in this order (the helper's contract, section 1). */
export const HELPER_ORIGINS = ["http://127.0.0.1:38917", "http://127.0.0.1:41873", "http://127.0.0.1:46391"] as const;

export type HelperOrigin = (typeof HELPER_ORIGINS)[number];

/** Opening this on the person's click starts an installed helper (D-786; the contract's section 4 finds it then). */
export const HELPER_START_LINK = "offcut-helper://start";

/** The oldest helper the page works with (D-785); `hello` names the helper's own (the contract's section 4). */
export const HELPER_MIN_VERSION = "0.1.2";

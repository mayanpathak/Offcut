// V6.8 (P408; experiments.md TE-62, the build plan's §4 row "TE-62 fails after
// one change of the paragraph"): whether the page asks the AI for B-roll. TE-62
// failed twice on its line "never a label that does not fit" (one row in eleven
// shorts, each round), so in this release the page does not send `broll`: every
// plan is today's, and the AI places no clip and suggests no search. The rest of
// B-roll ships. `true` turns the AI's part on; nothing else changes.

export const ASK_BROLL: boolean = false;

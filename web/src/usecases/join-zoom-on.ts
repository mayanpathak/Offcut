// V6.8 (P409; experiments.md TE-64, DC-54): whether a new short starts with
// the join zoom. TE-64's pass line as written ("no frame slower than the
// reveal's slowest") was missed on all three stitched shorts measured, though
// the zoom added nothing measurable (its frames carry captions; the reveal's,
// under the hook, do not). So its fallback holds, "the bare cut stays", until
// the founder's answer at CP 1. `true` turns it on for new shorts; nothing else
// changes, and a short made with it keeps it.

export const JOIN_ZOOM_NEW: boolean = false;

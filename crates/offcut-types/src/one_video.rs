//! (App; docs/app D-1016, D-1017) One video: a recording of up to 5 minutes
//! that stays one, on the long path, instead of becoming shorts. Its spec is
//! one part over the whole source (`offcut_plan::one_video`). A clip, a short
//! of a list and a hand-picked short keep `MAX_CLIP_DURATION` and
//! `MAX_SHORT_DURATION`; only reading an `Assembly` back knows this limit.

use crate::units::DurMs;

/// The longest recording that may stay one video.
pub const ONE_VIDEO_MAX: DurMs = DurMs::new(300_000);

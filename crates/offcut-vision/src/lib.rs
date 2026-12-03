//! (V6.5) The vision pass's pure core: from a clip's face samples to its
//! shots and its `FramePath` (v6.5implementation §6, §9; D-634, D-635). It
//! reads numbers only: no picture, no clock, no randomness, so the same
//! samples always give the same path. The pictures are decoded and the faces
//! found in the vision worker; the scene reads the path.

pub mod shots;
pub mod tracking;

pub use shots::{JUMP_MIN, JUMP_SPEED, SHOT_DIFF, Shot, face_jump, luma_diff, shots_of};
pub use tracking::{DEAD_ZONE, LOST_HOLD_MS, MIN_PAN_MS, SURE_SCORE, SURE_SHARE, build_path};

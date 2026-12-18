//! (V6.5) The vision pass's pure core: from a clip's face samples to its
//! shots and its `FramePath` (v6.5implementation §6, §9; D-634, D-635). It
//! reads numbers only: no picture, no clock, no randomness, so the same
//! samples always give the same path. The pictures are decoded and the faces
//! found in the vision worker; the scene reads the path.

pub mod layout;
// V6.7 part T (P356): a shot with faces is never framed on none.
pub mod look_faces;
pub mod look_path;
pub mod look_shots;
pub mod shots;
pub mod tracking;
pub mod window;

pub use layout::{
    Decision, GROUP_FIT, GROUP_MIN_SAMPLES, MIN_LAYOUT_MS, PHOTO_STILL, SCREEN_EDGES, SCREEN_STILL,
    SCREEN_STILL_EMPTY, SCREEN_STILL_PLAIN, SCREEN_TEXT, SEEN_SHARE, STRAY_SHARE, WINDOW_FACE_MAX,
    WINDOW_GROW, WINDOW_MAX, WINDOW_STILL, decide,
};
pub use look_faces::{NONE_SHARE, SIMILAR, faced, holds_none, larger_face, similar_pair};
pub use look_path::{WINDOW_SAME, build_path_look};
pub use look_shots::{
    CAMERA_CLEAR, CUT_MIN_SAMPLES, CUT_SHARE, CUT_SHOT_SHARE, NEW_DROP, NEW_LUMA, NEW_STILL,
    REST_MIN_MS, REST_MIN_SAMPLES, REST_SLACK, SAME_CAMERA, SLOW_PAN_FAR, SLOW_PAN_MS, STAYED,
    TWO_MIN_SAMPLES, TWO_SHARE, WIDE_SHARE, at_rest, cut_between_look, cut_by, joins_with_cuts,
    look_cuts, not_held, picture, same_camera, slow_pans, two_speakers,
};
pub use shots::{
    JUMP_MIN, JUMP_SPEED, SHOT_DIFF, STILL_DROP, STILL_GAP_MS, Shot, changed_at_once, cut_between,
    face_jump, luma_diff, shots_of,
};
pub use tracking::{
    DEAD_ZONE, DOMINANT, LOST_HOLD_MS, MIN_PAN_MS, SURE_SCORE, SURE_SHARE, ZONE_KEY_MS, ZONE_STEP,
    build_path, build_path_with,
};
pub use window::{
    CAMERA_FILL, CAMERA_SHARE, CUT_SPARE, CellMap, FULLEST, INK_TEXT, KEEP_MIN, LIVE_SHARE,
    MAPS_MIN, MOVED_MIN, SPAN_MAX, without_window,
};

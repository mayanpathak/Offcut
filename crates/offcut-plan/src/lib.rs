//! The edit plan (TS §40.2-§40.4, v4implementation §7): the catalog of the
//! kinds a plan may hold, the prompt and output schema generated from it, the
//! rules producer `from_rules`, and `validate`, the only constructor of a
//! `ValidPlan`. A pure crate: no clock, randomness, browser or GPU (D-122).

pub mod catalog;
pub mod catalog_look;
pub mod config;
// App (D-1257): the filler words a clip loses while its switch is on.
pub mod fillers;
pub mod from_rules;
pub mod heard;
// V6.7 (P332, D-732): the music library as the model and the rules read it.
pub mod music_library;
pub mod part_edges;
// App (docs/app D-1015, P513): a recording that stays one video.
pub mod one_video;
#[cfg(feature = "prompt")]
pub mod prompt;
// V6.7 (P347, D-749): prompt 4m, prompt 4 with the choice of music.
#[cfg(feature = "prompt")]
pub mod prompt_music;
// V6.8 (P404, D-869): prompt 4b, the B-roll ask; its count is outside `prompt` (offcut-scene checks it).
pub mod prompt_broll;
pub mod resolve;
pub mod shorts;
// V6.7 (P346, D-746, D-747): the speech signals, the rules' mood and track.
#[cfg(feature = "prompt")]
pub mod shorts_prompt;
// V6.9 (P431, D-920): the Director's prompt with a wish (@w1).
#[cfg(feature = "prompt")]
pub mod shorts_prompt_wish;
// V6.9 (D-925, D-926, P433): the rules of a wish.
pub mod shorts_asked;
// V6.9 (D-931, P436): the rules of a pick.
pub mod shorts_pick;
pub mod shorts_request;
pub mod shorts_rules;
pub mod signals;
pub mod timemap;
pub mod validate;
pub mod validate_cuts;
pub mod validate_look;
// V6.6b (P321c, D-711): the text moment's rule, after `validate`.
pub mod validate_moment;
mod validate_params;
pub mod validate_shape;
pub mod validate_wipes;
pub use validate_cuts::{ValidCut, validate_clip};

pub use catalog::{AnchorRule, CATALOG_VERSION, ItemSpec, ParamSpec, ParamTy, Producers, catalog};
pub use catalog_look::{CATALOG_LOOK, catalog_look, spec_at};
pub use config::PlanConfig;
pub use from_rules::from_rules;
pub use from_rules::{backfill_rules_cuts, from_rules_cuts};
pub use music_library::{LibraryTrack, MUSIC_LIBRARY, library};
pub use one_video::pick_one_video;
pub use part_edges::{last_part_span, part_span, start_after_first_word};
pub use shorts::{
    FINISH_MAX, SHORT_TITLE_MAX_CHARS, ShortsConfig, ShortsRejected, validate_shorts,
};
pub use shorts_asked::{
    Asked, AskedRequest, AskedShorts, LeftOut, kept_band, shorts_request_asked, validate_asked,
};
pub use shorts_pick::{PICK_MAX, PICK_MIN, PICK_MIN_WORDS, Pick, PickRefused, pick_short};
pub use shorts_request::{sentence_energy, shorts_request_of};
pub use shorts_rules::{
    RULES_MAX_SHORTS, RULES_RUN_MAX, RULES_RUN_MIN, RULES_WHY, rules_top_up, shorts_from_rules,
};
pub use signals::{SignalWord, mood_by_rules, music_of, rules_track, speech_signals};
pub use validate::{
    DropReason, Dropped, PlanRejected, RejectReason, ValidExtras, ValidItem, ValidPlan, validate,
};
// V6.7 part T (P362, F7): the look's numbers, for the scene (`offcut-wasm-render` reads `offcut-text`
// through this crate only, TS §7).
pub use offcut_text::normalize::numbers_look;

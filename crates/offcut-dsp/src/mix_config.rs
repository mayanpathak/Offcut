//! The mixer's numbers (v6.7 plan §8, D-725): every tuned value of the mix
//! stage, the fit and your own file's handling, in one place. CP 0's settings
//! (`mix.py`) as heard, with the bed 3 dB louder (F-9). `MIX_VERSION` is part
//! of the render-cache key (D-760): it is raised with any change to a mixer
//! value here, so a retuned mix is another file.

use offcut_types::Dbfs;

use crate::config::{LIMIT_CEILING_DBFS, dbfs};

/// Raised with any change to this file's mixer values (D-760's key).
/// QT15: 2, with `steady-explainer`'s own ending in `library-v1.json` (a
/// track's timing changes its mix as a value here does).
pub const MIX_VERSION: u32 = 2;

/// The music where nobody speaks, against the voice: CP 0's -10 plus 3 (F-9).
pub const MUSIC_PAUSE_LU: f32 = -7.0;
/// The extra cut under speech (D-736).
pub const MUSIC_DUCK_DB: f32 = -9.0;
/// Speech is a 10 ms frame above the voice's 95th percentile minus this.
pub const SPEECH_BELOW_P95_DB: f32 = 22.0;
/// The envelope's frame (D-736).
pub const SPEECH_FRAME_MS: u32 = 10;
/// The duck starts this far ahead of the first syllable.
pub const DUCK_LOOKAHEAD_MS: u32 = 100;
/// Gaps of at most this are bridged (no pumping in the product's pauses).
pub const DUCK_HOLD_MS: u32 = 250;
pub const DUCK_ATTACK_MS: u32 = 60;
pub const DUCK_RELEASE_MS: u32 = 400;

/// The music's EQ (D-737): a high-pass, then a cut where the voice's consonants live.
pub const MUSIC_HP_HZ: f64 = 60.0;
pub const MUSIC_HP_Q: f64 = 0.707; // as `mix.py` writes it
pub const MUSIC_PEAK_HZ: f64 = 2_500.0;
pub const MUSIC_PEAK_DB: f64 = -3.0;
pub const MUSIC_PEAK_Q: f64 = 1.0;

/// The fit (D-738): the seam's equal-power cross-fade, the jump's fine-tuning.
pub const SEAM_XFADE_MS: u32 = 120;
pub const JUMP_FINE_MS: u32 = 40;
pub const JUMP_FINE_STEP_MS: u32 = 10;
/// Where the jump may sit, as shares of the short; the wide window drops the
/// speech condition (D-738's first fallback).
pub const JUMP_WINDOW: (f64, f64) = (0.35, 0.65);
pub const JUMP_WINDOW_WIDE: (f64, f64) = (0.2, 0.8);
/// The jump's two ends keep this far from the track's start and its end.
pub const JUMP_MARGIN_S: f64 = 6.0;
/// CP 0's `arrange`, inside its search (not in §8's table; recorded here as
/// D-725 asks of every tuned value): the music either side of a jump is
/// compared over this window; the jump's place is tried in these steps; and a
/// later start into the intro costs this much of the match per second.
pub const JUMP_MATCH_WINDOW_S: f64 = 1.5;
pub const JUMP_STEP_S: f64 = 0.25;
pub const JUMP_START_PENALTY: f64 = 0.05;
/// D-738's third step: at most this many whole-bar jumps back.
pub const MAX_BAR_JUMPS: usize = 4;
pub const MUSIC_FADE_IN_MS: u32 = 30;
pub const MUSIC_END_FADE_MS: u32 = 300;

/// The loudness match (D-741, §8 "the voice program's, ±0.1 LU"): the sum is
/// limited and read again, and its gain corrected, at most this many times,
/// until it is within this of the voice (P337, TE-52: the limiter holding the
/// voice's own peaks down took up to 0.23 LU back after one pass).
pub const MATCH_PASSES: usize = 3;
pub const MATCH_TOLERANCE_LU: f32 = 0.05;

/// `TRACK_BODY`: a library track's loudness is read over this stretch (or to
/// its `natural_end` if earlier), on two channels, after the EQ.
pub const TRACK_BODY_START_S: f64 = 5.0;
pub const TRACK_BODY_END_S: f64 = 60.0;

/// Your own file (D-739): its lead below this is cut; it ends with this fade;
/// a file shorter than the short loops with this cross-fade.
pub const OWN_LEAD_DBFS: f32 = -50.0;
pub const OWN_FADE_OUT_MS: u32 = 1_500;
pub const OWN_LOOP_XFADE_MS: u32 = 2_000;

/// The settings of one mix. `MixConfig::default()` is the product's; a test
/// may change one value to see its effect.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct MixConfig {
    pub music_pause_lu: f32,
    pub music_duck_db: f32,
    pub speech_below_p95_db: f32,
    pub speech_frame_ms: u32,
    pub duck_lookahead_ms: u32,
    pub duck_hold_ms: u32,
    pub duck_attack_ms: u32,
    pub duck_release_ms: u32,
    pub music_hp_hz: f64,
    pub music_hp_q: f64,
    pub music_peak_hz: f64,
    pub music_peak_db: f64,
    pub music_peak_q: f64,
    pub seam_xfade_ms: u32,
    pub jump_fine_ms: u32,
    pub jump_fine_step_ms: u32,
    pub jump_window: (f64, f64),
    pub jump_window_wide: (f64, f64),
    pub jump_margin_s: f64,
    pub max_bar_jumps: usize,
    pub music_fade_in_ms: u32,
    pub music_end_fade_ms: u32,
    pub track_body_start_s: f64,
    pub track_body_end_s: f64,
    pub own_lead_dbfs: f32,
    pub own_fade_out_ms: u32,
    pub own_loop_xfade_ms: u32,
    /// The stereo limiter's ceiling (`LIMIT_CEILING_DBFS`, D-741).
    pub ceiling: Dbfs,
    pub match_passes: usize,
    pub match_tolerance_lu: f32,
}

impl Default for MixConfig {
    fn default() -> MixConfig {
        MixConfig {
            music_pause_lu: MUSIC_PAUSE_LU,
            music_duck_db: MUSIC_DUCK_DB,
            speech_below_p95_db: SPEECH_BELOW_P95_DB,
            speech_frame_ms: SPEECH_FRAME_MS,
            duck_lookahead_ms: DUCK_LOOKAHEAD_MS,
            duck_hold_ms: DUCK_HOLD_MS,
            duck_attack_ms: DUCK_ATTACK_MS,
            duck_release_ms: DUCK_RELEASE_MS,
            music_hp_hz: MUSIC_HP_HZ,
            music_hp_q: MUSIC_HP_Q,
            music_peak_hz: MUSIC_PEAK_HZ,
            music_peak_db: MUSIC_PEAK_DB,
            music_peak_q: MUSIC_PEAK_Q,
            seam_xfade_ms: SEAM_XFADE_MS,
            jump_fine_ms: JUMP_FINE_MS,
            jump_fine_step_ms: JUMP_FINE_STEP_MS,
            jump_window: JUMP_WINDOW,
            jump_window_wide: JUMP_WINDOW_WIDE,
            jump_margin_s: JUMP_MARGIN_S,
            max_bar_jumps: MAX_BAR_JUMPS,
            music_fade_in_ms: MUSIC_FADE_IN_MS,
            music_end_fade_ms: MUSIC_END_FADE_MS,
            track_body_start_s: TRACK_BODY_START_S,
            track_body_end_s: TRACK_BODY_END_S,
            own_lead_dbfs: OWN_LEAD_DBFS,
            own_fade_out_ms: OWN_FADE_OUT_MS,
            own_loop_xfade_ms: OWN_LOOP_XFADE_MS,
            ceiling: dbfs(LIMIT_CEILING_DBFS),
            match_passes: MATCH_PASSES,
            match_tolerance_lu: MATCH_TOLERANCE_LU,
        }
    }
}

/// Milliseconds as a count of 48 kHz samples.
pub(crate) const fn ms_samples(ms: u32) -> usize {
    ms as usize * 48
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_default_is_the_constants() {
        let c = MixConfig::default();
        assert_eq!(c.music_pause_lu, -7.0);
        assert_eq!(c.music_duck_db, -9.0);
        assert_eq!(c.ceiling.get(), -1.5);
        assert_eq!(MIX_VERSION, 2);
        assert_eq!(ms_samples(DUCK_HOLD_MS), 12_000);
    }
}

//! Audio signal processing: the resampler of V2, the voice chain and the
//! prosody measure of V3, and V4's program audio (TS §40.6). Nothing here
//! classifies a pause, cuts or crossfades (TS §36, INV-5). `program::assemble`
//! is the one function that may change a length (INV-10), and in V4 it does
//! not; `silence::silence_profile` measures and decides nothing. V6.2: the
//! levelled voice, `level::level_only` (D-487), and `assemble`'s voice.

pub mod chain;
// V6.7 (P350, D-763): whether a source already has music under the voice.
pub mod bed;
pub mod compressor;
pub mod config;
pub mod denoise;
pub mod highpass;
pub mod level;
pub mod limiter;
pub mod loudness;
// V6.7 (P346, D-746): the voice's loudness range, a speech signal.
pub mod lra;
// V6.7 (P334, D-735 to D-742): the mix, a stage after `assemble*`.
pub mod mix;
pub mod mix_config;
// V6.7 (P335, D-738, D-739): the music fitted to the program.
pub mod music_fit;
pub mod program;
pub mod prosody;
// V6.3 (P226, D-546): a short's audio from its parts.
pub mod regions;
pub mod resample;
pub mod silence;
// V6.7 (P336, D-740): the sounds on their times.
pub mod sound_place;
pub mod stereo_limit;

pub use chain::{ChainOutput, Flow, run_chain};
pub use config::ChainConfig;
pub use level::level_only;
pub use program::assemble_cuts;
// V6.6b (D-686): the program of a map that ends in a hold.
pub use program::{HELD_FADE_MS, assemble_held};
pub use program::{MusicInput, ProgramAudio, ProgramConfig, assemble};
pub use prosody::measure_prosody;
pub use regions::{JOIN_XFADE, PartPcm, concat_parts};
pub use silence::{silence_profile, silence_profile_16k};
// V6.7 (P334): the mix.
pub use mix::{MusicBed, PlacedSound, StereoProgram, TrackTiming, mix_program};
#[cfg(any(test, feature = "stems"))]
pub use mix::{Stems, mix_program_stems};
pub use mix_config::{MIX_VERSION, MixConfig};
pub use music_fit::{FitStep, Fitted, Jump, fit_library, fit_own};
pub use sound_place::{SoundBus, place_sounds, sound_body_lufs};
pub use stereo_limit::limit_stereo;

use thiserror::Error;

/// Why audio cannot be processed: `run_chain` refuses empty or non-finite
/// input; `assemble` refuses empty input, and in V4 any map but the identity
/// and any music.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Error)]
pub enum DspError {
    #[error("no samples")]
    Empty,
    #[error("a sample is not a finite number")]
    NonFinite,
    #[error("this build cannot assemble that program")]
    Unsupported,
}

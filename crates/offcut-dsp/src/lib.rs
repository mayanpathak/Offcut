//! Audio signal processing: the resampler of V2, the voice chain and the
//! prosody measure of V3, and V4's program audio (TS §40.6). Nothing here
//! classifies a pause, cuts or crossfades (TS §36, INV-5). `program::assemble`
//! is the one function that may change a length (INV-10), and in V4 it does
//! not; `silence::silence_profile` measures and decides nothing. V6.2: the
//! levelled voice, `level::level_only` (D-487), and `assemble`'s voice.

pub mod chain;
pub mod compressor;
pub mod config;
pub mod denoise;
pub mod highpass;
pub mod level;
pub mod limiter;
pub mod loudness;
pub mod program;
pub mod prosody;
// V6.3 (P226, D-546): a short's audio from its parts.
pub mod regions;
pub mod resample;
pub mod silence;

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

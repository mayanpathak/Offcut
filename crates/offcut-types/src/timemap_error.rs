//! V6.3 (v6.3 plan §6): why `TimeMap::from_segments` refuses a list. Its own
//! file: not serialized, so not generated, and outside the generated-type
//! count of `lib.rs`' TypeScript test (as `assembly.rs`).

/// V6.3: why `TimeMap::from_segments` refused a list: the deserializer's
/// checks, with its words.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TimeMapError {
    /// No segment at all.
    Empty,
    /// A `Source` whose span is empty.
    EmptySource,
    /// A `Source` that starts before the one before it ended.
    OutOfOrder,
    /// A `Hold` of no length.
    EmptyHold,
}

impl std::fmt::Display for TimeMapError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            TimeMapError::Empty => "a time map must have at least one segment",
            TimeMapError::EmptySource => "a source segment must not be empty",
            TimeMapError::OutOfOrder => "source segments must follow each other in the recording",
            TimeMapError::EmptyHold => "a hold segment must not be empty",
        })
    }
}

impl std::error::Error for TimeMapError {}

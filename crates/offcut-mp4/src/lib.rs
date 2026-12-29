//! MP4 and MOV: the structure of a file, read through [`reader::RandomAccess`]
//! and written through [`mux::MuxSink`]. Nothing here decodes or encodes a
//! sample, and no file is read or held whole.

pub mod boxes;
pub mod colr;
pub mod convert_codec;
pub mod demux;
// V6.3 (P233a): the decoder configuration, `avcC` or `hvcC`.
pub mod decoder_config;
mod edit_list;
pub mod hevc;
pub mod mux;
mod mux_boxes;
pub mod opus;
// V6.11 (P570, D-1172): a file of pictures only, written while it is encoded.
pub mod picture_part;
pub mod probe;
pub mod reader;
// V6.3 (P227, D-512): a source's range copied without re-encoding.
pub mod remux;
mod remux_boxes;
pub mod route;
// Link release (docs/link D-810): a source that came from a pasted link.
pub mod route_link;
pub mod sample_table;
pub mod sps;
pub mod validate;

use thiserror::Error;

/// A failure of the bytes behind a reader or a sink.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Error)]
pub enum IoError {
    #[error("read failed")]
    Read,
    #[error("write failed")]
    Write,
    #[error("offset past the end")]
    OutOfBounds,
}

/// Why a file cannot be read as an MP4 or MOV. A name is the box that
/// failed, never content of the file.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Error)]
pub enum ContainerError {
    /// No `ftyp`, `moov`, `mdat`, `free`, `wide` or `skip` box at offset 0.
    #[error("not an ISO base media file")]
    NotIsoBmff,
    /// A `moof` box, or `mvex` inside `moov`.
    #[error("fragmented file")]
    Fragmented,
    /// A box or a table runs past the end of the file.
    #[error("truncated")]
    Truncated,
    #[error("malformed {0}")]
    Malformed(&'static str),
    /// A structure this version does not read.
    #[error("unsupported {0}")]
    Unsupported(&'static str),
    #[error(transparent)]
    Io(#[from] IoError),
}

/// Why a file cannot be written.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Error)]
pub enum MuxError {
    #[error(transparent)]
    Io(#[from] IoError),
    #[error("bad configuration: {0}")]
    BadConfig(&'static str),
    #[error("sample out of order")]
    OutOfOrder,
    #[error("moov larger than the space reserved for it")]
    MoovOverflow,
}

//! V6.3 (P233a, founder's CP 2a answer): the bytes a video decoder is
//! configured with (WebCodecs' `description`). `Demuxer::open` keeps a
//! track's `avcC` only (V5), so an HEVC track's `hvcC` is read from its
//! sample entry (`video_entry_boxes`, D-396). Without it, an HEVC clip or
//! part file (a short's copy keeps its source's `stsd`, D-512) reached the
//! render worker's decoder with no configuration at all.

use crate::demux::Demuxer;
use crate::reader::RandomAccess;

/// The decoder configuration of the chosen video track: its `avcC`; else,
/// for an `hvc1` or `hev1` sample entry, its `hvcC`; else `None`.
pub fn video_decoder_config<R: RandomAccess>(d: &mut Demuxer<R>) -> Option<Vec<u8>> {
    if let Some(avcc) = d.video_decoder_description() {
        return Some(avcc.to_vec());
    }
    let boxes = d.video_entry_boxes().ok()?;
    match boxes.fourcc {
        Some(fourcc) if &fourcc == b"hvc1" || &fourcc == b"hev1" => boxes.hvcc,
        _ => None,
    }
}

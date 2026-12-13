//! V6.6b (QT27; Night 2, issue 4; the founder's decision C and Q1,
//! 2026-12-12: "convert the YouTube download", MP4 and MOV only): what a
//! browser's `VideoDecoder` is asked about, and configured with, for an AV1
//! or a VP9 track, so that a page with `finished_look` can convert it to
//! H.264. Nothing else reads it: `probe` keeps the bare fourcc as the codec
//! string, and every rule of `validate` and `route` refuses the track as
//! before.
//!
//! The strings are the WebCodecs registry's short forms:
//! - AV1 (`av1C`, AV1-ISOBMFF §2.3): `av01.P.LLT.DD`, the profile, the
//!   level of operating point 0 and its tier (`M` or `H`), the bit depth.
//! - VP9 (`vpcC`, the VP-codec ISOBMFF binding): `vp09.PP.LL.DD`, the
//!   profile, the level and the bit depth, two digits each. A level the
//!   writer left at 0 is read as 1.0 (`10`), the lowest the registry names.

use offcut_types::VideoCodec;

use crate::demux::Demuxer;
use crate::reader::RandomAccess;

/// An AV1 or VP9 track as the decoder of a conversion sees it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Convertible {
    pub kind: VideoCodec,
    /// The WebCodecs codec string.
    pub codec: String,
    /// WebCodecs' `description`: the `av1C` body for AV1; none for VP9.
    pub description: Option<Vec<u8>>,
}

/// The codec string of an `av1C` body; `None` when it is not one (its
/// marker bit unset, or shorter than its four fixed bytes).
pub fn av1_codec_string(av1c: &[u8]) -> Option<String> {
    let [head, levels, flags, ..] = av1c else {
        return None;
    };
    if head & 0x80 == 0 {
        return None;
    }
    let profile = levels >> 5;
    let level = levels & 0x1f;
    let tier = if flags & 0x80 == 0 { 'M' } else { 'H' };
    let high = flags & 0x40 != 0;
    let twelve = flags & 0x20 != 0;
    let depth = match (profile, high, twelve) {
        (2, true, true) => 12,
        (_, true, _) => 10,
        _ => 8,
    };
    Some(format!("av01.{profile}.{level:02}{tier}.{depth:02}"))
}

/// The codec string of a `vpcC` body (a full box: version and flags, then
/// the profile, the level, and the bit depth in the high four bits of the
/// next byte, in versions 0 and 1 alike); `None` when it is too short.
pub fn vp9_codec_string(vpcc: &[u8]) -> Option<String> {
    let [_version, _, _, _, profile, level, bits, ..] = vpcc else {
        return None;
    };
    let level = if *level == 0 { 10 } else { *level };
    let depth = bits >> 4;
    Some(format!("vp09.{profile:02}.{level:02}.{depth:02}"))
}

/// The chosen video track as a conversion would decode it: for an `av01`
/// entry with an `av1C`, or a `vp09` entry with a `vpcC`, that can be read.
/// `None` for every other track, and for one whose box cannot be read.
pub fn convertible<R: RandomAccess>(d: &mut Demuxer<R>) -> Option<Convertible> {
    let boxes = d.video_entry_boxes().ok()?;
    match boxes.fourcc.as_ref() {
        Some(b"av01") => {
            let av1c = boxes.av1c?;
            Some(Convertible {
                kind: VideoCodec::Av1,
                codec: av1_codec_string(&av1c)?,
                description: Some(av1c),
            })
        }
        Some(b"vp09") => Some(Convertible {
            kind: VideoCodec::Vp9,
            codec: vp9_codec_string(boxes.vpcc.as_deref()?)?,
            description: None,
        }),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_av1c_gives_profile_level_tier_and_depth() {
        // Main profile, level 3.0 (index 4), main tier, 8 bits.
        assert_eq!(
            av1_codec_string(&[0x81, 0x04, 0x0c, 0x00]).as_deref(),
            Some("av01.0.04M.08")
        );
        // High profile (1), level 5.1 (13), high tier, 10 bits.
        assert_eq!(
            av1_codec_string(&[0x81, 0x2d, 0xc0, 0x00]).as_deref(),
            Some("av01.1.13H.10")
        );
        // Professional (2) with twelve_bit: 12 bits.
        assert_eq!(
            av1_codec_string(&[0x81, 0x48, 0x60, 0x00]).as_deref(),
            Some("av01.2.08M.12")
        );
        // No marker bit, or too short: not an `av1C`.
        assert_eq!(av1_codec_string(&[0x01, 0x04, 0x0c, 0x00]), None);
        assert_eq!(av1_codec_string(&[0x81, 0x04]), None);
    }

    #[test]
    fn a_vpcc_gives_profile_level_and_depth() {
        // Version 1: profile 0, level 3.1, 8 bits, 4:2:0.
        assert_eq!(
            vp9_codec_string(&[1, 0, 0, 0, 0, 31, 0x82, 1, 1, 1, 0, 0]).as_deref(),
            Some("vp09.00.31.08")
        );
        // Profile 2, 10 bits.
        assert_eq!(
            vp9_codec_string(&[1, 0, 0, 0, 2, 41, 0xa2, 9, 16, 9, 0, 0]).as_deref(),
            Some("vp09.02.41.10")
        );
        // A level left at 0 is read as 1.0.
        assert_eq!(
            vp9_codec_string(&[1, 0, 0, 0, 0, 0, 0x80, 1, 1, 1, 0, 0]).as_deref(),
            Some("vp09.00.10.08")
        );
        assert_eq!(vp9_codec_string(&[1, 0, 0, 0, 0]), None);
    }
}

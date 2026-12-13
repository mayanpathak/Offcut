#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! V6.6b (QT27): the generated AV1 file is convertible, with the codec
//! string its `av1C` gives and that body as the decoder's description; an
//! H.264 and an HEVC file are not; and the file is still refused for its
//! video codec, as before.

use std::path::PathBuf;

use offcut_mp4::convert_codec::{av1_codec_string, convertible};
use offcut_mp4::demux::Demuxer;
use offcut_mp4::probe::probe;
use offcut_mp4::reader::MemReader;
use offcut_mp4::validate::validate_probe;
use offcut_types::{Bytes, RejectReason, VideoCodec};

const STALE: &str = "the generated fixtures are stale or missing: run `pnpm fixtures`";

fn fixture(name: &str) -> Vec<u8> {
    let dir = std::env::var_os("OFFCUT_FIXTURES_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/.gen"));
    std::fs::read(dir.join(name)).expect(STALE)
}

fn opened(name: &str) -> Demuxer<MemReader> {
    Demuxer::open(MemReader(fixture(name))).unwrap()
}

#[test]
fn the_av1_fixture_is_convertible_with_its_av1c() {
    let mut d = opened("rej_av1.mp4");
    let found = convertible(&mut d).expect("an av01 entry with an av1C");
    assert_eq!(found.kind, VideoCodec::Av1);
    let av1c = found.description.clone().expect("the av1C body");
    assert_eq!(av1c[0], 0x81, "marker and version 1");
    assert_eq!(av1_codec_string(&av1c), Some(found.codec.clone()));
    // libaom's 320 x 180 at 30 fps: Main profile, main tier, 8 bits.
    assert!(found.codec.starts_with("av01.0."), "{}", found.codec);
    assert!(found.codec.ends_with("M.08"), "{}", found.codec);
}

#[test]
fn h264_and_hevc_are_not_converted() {
    for name in ["ok_bframes.mp4", "rej_hevc.mov"] {
        let mut d = opened(name);
        assert_eq!(convertible(&mut d), None, "{name}");
    }
}

#[test]
fn the_av1_fixture_is_still_refused_for_its_codec() {
    let bytes = fixture("rej_av1.mp4");
    let len = Bytes::new(bytes.len() as u64);
    let d = Demuxer::open(MemReader(bytes)).unwrap();
    let probed = probe(&d, len);
    assert_eq!(probed.video.as_ref().unwrap().codec, VideoCodec::Av1);
    assert_eq!(probed.video.as_ref().unwrap().codec_string, "av01");
    assert_eq!(validate_probe(&probed, true), Err(RejectReason::VideoCodec));
}

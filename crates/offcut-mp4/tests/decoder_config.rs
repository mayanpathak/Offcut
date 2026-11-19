#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
//! V6.3 (P233a, founder's CP 2a answer): `video_decoder_config`, what the
//! render worker's video decoder is configured with. An H.264 clip or part
//! gives its `avcC`, as V5's `video_decoder_description`; an HEVC clip gives
//! its `hvcC` (before P233a: nothing); an HEVC part file made by
//! `remux_range` gives the same `hvcC` as its source, so a short of an HEVC
//! source decodes with the source's configuration.
use std::path::PathBuf;

use offcut_mp4::decoder_config::video_decoder_config;
use offcut_mp4::demux::Demuxer;
use offcut_mp4::hevc::{HVCC_HEADER_LEN, codec_string, parse_hvcc};
use offcut_mp4::mux::MemSink;
use offcut_mp4::reader::MemReader;
use offcut_mp4::remux::remux_range;
use offcut_types::{DurMs, SourceMs, SourceSpan};

const STALE: &str = "the generated fixtures are missing: run `pnpm fixtures`";

fn fixture(name: &str) -> Vec<u8> {
    let dir = std::env::var_os("OFFCUT_FIXTURES_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/.gen"));
    std::fs::read(dir.join(name)).expect(STALE)
}

fn open(bytes: &[u8]) -> Demuxer<MemReader> {
    Demuxer::open(MemReader(bytes.to_vec())).unwrap()
}

/// A part file of `source` over `start..end` ms, as `prepare-short.ts` asks
/// `remux_range` for one.
fn part(source: &[u8], start: u32, end: u32) -> Vec<u8> {
    let mut reader = MemReader(source.to_vec());
    let mut sink = MemSink(Vec::new());
    let span = SourceSpan {
        start: SourceMs::new(start),
        end: SourceMs::new(end),
    };
    remux_range(&mut reader, span, DurMs::new(0), &mut sink).unwrap();
    sink.0
}

#[test]
fn an_h264_clip_and_its_part_give_the_avcc_as_before() {
    for name in ["ok_60fps.mp4", "speech/speech_60s_markers.mp4"] {
        let bytes = fixture(name);
        let mut d = open(&bytes);
        let before = d.video_decoder_description().map(<[u8]>::to_vec);
        assert!(before.is_some(), "{name}");
        assert_eq!(video_decoder_config(&mut d), before, "{name}");
    }
    let source = fixture("speech/speech_60s_markers.mp4");
    let avcc = open(&source)
        .video_decoder_description()
        .map(<[u8]>::to_vec);
    let mut p = open(&part(&source, 8_000, 16_000));
    assert_eq!(video_decoder_config(&mut p), avcc);
}

#[test]
fn an_hevc_clip_gives_its_hvcc_where_v5_gave_nothing() {
    let bytes = fixture("rej_hevc.mov");
    let mut d = open(&bytes);
    assert_eq!(d.video_decoder_description(), None);
    let expected = d
        .video_entry_boxes()
        .unwrap()
        .hvcc
        .expect("rej_hevc.mov has an hvcC");
    let config = video_decoder_config(&mut d).expect("an HEVC track is configured with its hvcC");
    assert_eq!(config, expected);
    assert!(config.len() > HVCC_HEADER_LEN);
    // A whole configuration record: version 1, the codec string the clip was routed with.
    assert_eq!(config.first(), Some(&1));
    assert_eq!(
        codec_string(&parse_hvcc(&config).unwrap(), *b"hvc1"),
        "hvc1.1.6.L93.90"
    );
    // The demuxer still reads samples after the second walk.
    let mut out = Vec::new();
    assert!(d.read_video_sample(0, &mut out).unwrap().is_keyframe);
    assert!(!out.is_empty());
}

#[test]
fn an_hevc_part_file_gives_its_sources_hvcc() {
    let source = fixture("rej_hevc.mov");
    let expected = video_decoder_config(&mut open(&source)).unwrap();
    for (start, end) in [(1_200, 1_600), (300, 700)] {
        let mut p = open(&part(&source, start, end));
        assert_eq!(p.video_decoder_description(), None, "{start}..{end}");
        assert_eq!(
            video_decoder_config(&mut p).as_ref(),
            Some(&expected),
            "{start}..{end}"
        );
    }
}

#[test]
fn the_hdr_hevc_fixture_gives_its_hvcc_too() {
    let bytes = fixture("rej_hdr_hlg.mov");
    let mut d = open(&bytes);
    let config = video_decoder_config(&mut d).expect("hvcC");
    assert_eq!(config.first(), Some(&1));
    assert!(parse_hvcc(&config).is_ok());
}

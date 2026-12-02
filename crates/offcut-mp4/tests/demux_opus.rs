#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! V6.4 (v6.4implementation §7.1, D-561, D-563, D-564; P242): Opus in MP4 as
//! the probe and the demuxer read it, on the derived fixtures of
//! `fixtures/manifest-v64.json`: the codec string, rate and channels; the
//! `dOps` fields; where the first sample sits with ffmpeg's edit list (312),
//! with yt-dlp's (336, a first `stts` delta of 1008), and with no edit list
//! (a copy made here from the fixture's bytes); no decoder description for
//! Opus, AAC's unchanged; a 6-channel family-1 track refused as `Other`.
use std::path::PathBuf;

use offcut_mp4::demux::Demuxer;
use offcut_mp4::opus::OpusConfig;
use offcut_mp4::probe::probe;
use offcut_mp4::reader::MemReader;
use offcut_types::{AudioCodec, Bytes, Hz, Micros, ProbeInfo};
use sha2::{Digest, Sha256};

const STALE: &str = "the generated fixtures are stale or missing: run `pnpm fixtures`";

fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

/// A generated fixture's bytes, after checking that `fixtures/.gen/` was built
/// from this checkout's `manifest-v64.json`.
fn fixture(name: &str) -> Vec<u8> {
    let dir = std::env::var_os("OFFCUT_FIXTURES_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| root().join("fixtures/.gen"));
    let stamp = std::fs::read_to_string(dir.join("STAMP")).expect(STALE);
    let manifest = std::fs::read(root().join("fixtures/manifest-v64.json")).expect(STALE);
    let sha: String = Sha256::digest(&manifest)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    assert!(
        stamp.contains(&format!("\"v64_manifest_sha256\": \"{sha}\"")),
        "{STALE}"
    );
    std::fs::read(dir.join(name)).expect(STALE)
}

fn open(bytes: Vec<u8>) -> Demuxer<MemReader> {
    Demuxer::open(MemReader(bytes)).expect("the fixture opens")
}

fn probed(bytes: Vec<u8>) -> ProbeInfo {
    let len = bytes.len() as u64;
    probe(&open(bytes), Bytes::new(len))
}

/// The presentation times of the first `n` audio samples, in microseconds.
fn first_audio_pts(bytes: Vec<u8>, n: u32) -> Vec<i64> {
    let mut d = open(bytes);
    let mut out = Vec::new();
    (0..n)
        .map(|i| d.read_audio_sample(i, &mut out).expect("sample").pts.get())
        .collect()
}

// --- A copy with no audio edit list -----------------------------------------------

/// `(type, body start, end)` of each box in `bytes[start..end]`.
fn children(bytes: &[u8], start: usize, end: usize) -> Vec<([u8; 4], usize, usize)> {
    let mut out = Vec::new();
    let mut at = start;
    while at + 8 <= end {
        let size = u32::from_be_bytes(bytes[at..at + 4].try_into().unwrap()) as usize;
        let kind: [u8; 4] = bytes[at + 4..at + 8].try_into().unwrap();
        assert!(
            size >= 8 && at + size <= end,
            "a 32-bit box inside its parent"
        );
        out.push((kind, at + 8, at + size));
        at += size;
    }
    out
}

fn child(bytes: &[u8], start: usize, end: usize, kind: &[u8; 4]) -> Option<(usize, usize, usize)> {
    children(bytes, start, end)
        .into_iter()
        .find(|(k, _, _)| k == kind)
        .map(|(_, body, end)| (body - 8, body, end))
}

/// The fixture with its audio track's `edts` renamed `free`: the same file
/// with no audio edit list (shape E0), every offset unchanged.
fn without_audio_edit_list(mut bytes: Vec<u8>) -> Vec<u8> {
    let len = bytes.len();
    let (_, moov, moov_end) = child(&bytes, 0, len, b"moov").expect("moov");
    let mut renamed = 0;
    for (kind, body, end) in children(&bytes, moov, moov_end) {
        if &kind != b"trak" {
            continue;
        }
        let (_, mdia, mdia_end) = child(&bytes, body, end, b"mdia").expect("mdia");
        let (_, hdlr, _) = child(&bytes, mdia, mdia_end, b"hdlr").expect("hdlr");
        if &bytes[hdlr + 8..hdlr + 12] != b"soun" {
            continue;
        }
        let (edts, _, _) =
            child(&bytes, body, end, b"edts").expect("the fixture has an audio edts");
        bytes[edts + 4..edts + 8].copy_from_slice(b"free");
        renamed += 1;
    }
    assert_eq!(renamed, 1);
    bytes
}

// --- The probe ---------------------------------------------------------------------

#[test]
fn ffmpegs_opus_mp4_probes_as_opus_48_khz_stereo() {
    let audio = probed(fixture("speech/speech_60s_opus.mp4")).audio.unwrap();
    assert_eq!(audio.codec, AudioCodec::Opus);
    assert_eq!(audio.codec_string, "opus");
    assert_eq!(audio.sample_rate, Hz::new(48_000));
    assert_eq!(audio.channels, 2);
}

#[test]
fn yt_dlps_structure_probes_the_same() {
    let audio = probed(fixture("speech/speech_60s_opus_webm_remux.mp4"))
        .audio
        .unwrap();
    assert_eq!(
        (
            audio.codec,
            audio.codec_string.as_str(),
            audio.sample_rate,
            audio.channels
        ),
        (AudioCodec::Opus, "opus", Hz::new(48_000), 2)
    );
}

#[test]
fn a_mono_opus_track_has_one_channel() {
    let audio = probed(fixture("speech/opus_clicks.mp4")).audio.unwrap();
    assert_eq!((audio.codec, audio.channels), (AudioCodec::Opus, 1));
}

#[test]
fn the_dops_fields_are_read() {
    let want = OpusConfig {
        channels: 2,
        pre_skip: 312,
        input_rate: 48_000,
        gain: 0,
        family: 0,
    };
    for name in [
        "speech/speech_60s_opus.mp4",
        "speech/speech_60s_opus_webm_remux.mp4",
        "long_12min_opus.mp4",
    ] {
        assert_eq!(
            open(fixture(name)).audio_opus_config(),
            Some(want),
            "{name}"
        );
    }
}

#[test]
fn six_channels_on_family_1_are_refused_as_other() {
    let bytes = fixture("rej_opus_surround.mp4");
    let config = open(bytes.clone()).audio_opus_config().unwrap();
    assert_eq!((config.channels, config.family), (6, 1));
    assert!(!config.is_supported());
    let audio = probed(bytes).audio.unwrap();
    assert_eq!(audio.codec, AudioCodec::Other);
    assert_eq!(audio.codec_string, "Opus");
}

// --- Placement ---------------------------------------------------------------------

#[test]
fn with_ffmpegs_edit_list_the_first_sample_is_312_samples_before_zero() {
    // 312 / 48000 s = 6.5 ms; then 960 samples (20 ms) a packet.
    assert_eq!(
        first_audio_pts(fixture("speech/speech_60s_opus.mp4"), 3),
        vec![-6_500, 13_500, 33_500]
    );
}

#[test]
fn with_yt_dlps_edit_list_the_first_sample_is_336_before_zero_and_lasts_1008() {
    // The list says 336 (7 ms), not the pre-skip's 312; the first packet is
    // 1008 samples (21 ms), then 960.
    assert_eq!(
        first_audio_pts(fixture("speech/speech_60s_opus_webm_remux.mp4"), 3),
        vec![-7_000, 14_000, 34_000]
    );
    let mut d = open(fixture("speech/speech_60s_opus_webm_remux.mp4"));
    let mut out = Vec::new();
    let first = d.read_audio_sample(0, &mut out).unwrap();
    assert_eq!(first.duration, Micros::new(21_000));
}

#[test]
fn with_no_edit_list_the_track_starts_at_minus_the_pre_skip() {
    for name in [
        "speech/speech_60s_opus.mp4",
        "speech/speech_60s_opus_webm_remux.mp4",
    ] {
        let pts = first_audio_pts(without_audio_edit_list(fixture(name)), 2);
        assert_eq!(pts.first(), Some(&-6_500), "{name}");
    }
}

#[test]
fn aacs_placement_without_an_edit_list_is_unchanged() {
    // No pre-skip for AAC: with its edit list removed it starts at 0.
    let pts = first_audio_pts(without_audio_edit_list(fixture("speech/aac_clicks.mp4")), 1);
    assert_eq!(pts, vec![0]);
}

// --- The decoder's description -----------------------------------------------------

#[test]
fn opus_has_no_decoder_description() {
    for name in [
        "speech/speech_60s_opus.mp4",
        "speech/speech_60s_opus_webm_remux.mp4",
        "speech/opus_clicks.mp4",
    ] {
        assert_eq!(
            open(fixture(name)).audio_decoder_description(),
            None,
            "{name}"
        );
    }
}

#[test]
fn aacs_description_is_still_its_audio_specific_config() {
    let d = open(fixture("speech/aac_clicks.mp4"));
    let asc = d.audio_decoder_description().unwrap();
    // AAC LC (object type 2), 48 kHz (index 3), one channel: 0x11 0x88.
    assert_eq!(asc.get(..2), Some([0x11u8, 0x88].as_slice()));
    assert_eq!(d.audio_opus_config(), None);
}

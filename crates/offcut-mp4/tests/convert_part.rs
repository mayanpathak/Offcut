#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! V6.6b (QT28): an AV1 range written as an H.264 part. The "encoded"
//! frames are the samples of an H.264 file of the same size and rate, so the
//! container is checked here; decoding them is the browser's test. The plan
//! is the range `remux_range` would copy; the part is read back as a clip
//! with H.264 video at the source's times, its sync samples the encoder's
//! key frames, and the source's audio byte for byte; an H.264 source, a
//! wrong frame count and a first frame that is not a key frame are refused.

use std::path::PathBuf;

use offcut_mp4::demux::Demuxer;
use offcut_mp4::mux::MemSink;
use offcut_mp4::probe::probe;
use offcut_mp4::reader::MemReader;
use offcut_mp4::remux::RemuxError;
use offcut_mp4::remux::convert_part::{Encoded, EncodedFrame, convert_plan, convert_range};
use offcut_mp4::validate::validate_probe;
use offcut_types::{Bytes, DurMs, SourceMs, SourceSpan, VideoCodec};

const STALE: &str = "the generated fixtures are stale or missing: run `pnpm fixtures`";

fn fixture(name: &str) -> Vec<u8> {
    let dir = std::env::var_os("OFFCUT_FIXTURES_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/.gen"));
    std::fs::read(dir.join(name)).expect(STALE)
}

fn span(start: u32, end: u32) -> SourceSpan {
    SourceSpan {
        start: SourceMs::new(start),
        end: SourceMs::new(end),
    }
}

/// The AV1 fixture: 320 x 180, 30 fps, 2 s (60 frames, a key frame every
/// 30), AAC.
fn av1() -> MemReader {
    MemReader(fixture("rej_av1.mp4"))
}

/// H.264 frames of the same size and rate, `count` of them, a key frame
/// every 30 (as the page asks its encoder), with that file's `avcC`.
fn encoded(count: usize) -> Encoded {
    let mut d = Demuxer::open(MemReader(fixture("rej_no_audio.mp4"))).unwrap();
    let avcc = d.video_decoder_description().unwrap().to_vec();
    let frames = (0..count)
        .map(|i| {
            let mut data = Vec::new();
            d.read_video_sample(u32::try_from(i % 60).unwrap(), &mut data)
                .unwrap();
            EncodedFrame {
                data,
                key: i % 30 == 0,
            }
        })
        .collect();
    Encoded { avcc, frames }
}

#[test]
fn the_whole_clip_converts_to_h264_with_the_sources_times_and_audio() {
    let all = span(0, 2_000);
    let plan = convert_plan(&mut av1(), all, DurMs::new(0)).unwrap();
    assert_eq!(plan.len(), 60, "every frame, from the first key frame");
    assert!(plan[0].key && plan[0].sample == 0 && plan[0].pts_us == 0);
    assert!(plan.windows(2).all(|w| w[1].pts_us > w[0].pts_us));
    let frames = encoded(plan.len());
    let mut out = MemSink(Vec::new());
    let info = convert_range(&mut av1(), all, DurMs::new(0), &frames, &mut out).unwrap();
    assert_eq!(info.bytes, Bytes::new(out.0.len() as u64));
    assert_eq!(info.covers.start, SourceMs::new(0));

    // Read back: a clip with H.264 video and the source's audio.
    let source = Demuxer::open(av1()).unwrap();
    let source_probe = probe(&source, Bytes::new(fixture("rej_av1.mp4").len() as u64));
    assert_eq!(info.covers.end.get(), source_probe.duration.get());
    let len = Bytes::new(out.0.len() as u64);
    let mut part = Demuxer::open(MemReader(out.0)).unwrap();
    let probed = probe(&part, len);
    let video = probed.video.as_ref().unwrap();
    assert_eq!(video.codec, VideoCodec::H264);
    assert_eq!(
        (video.coded_width.get(), video.coded_height.get()),
        (320, 180)
    );
    assert_eq!(part.video_decoder_description(), Some(&frames.avcc[..]));
    assert_eq!(part.video_sample_count(), 60);
    assert!(
        (i64::from(probed.duration.get()) - i64::from(source_probe.duration.get())).abs() <= 1,
        "{} vs {}",
        probed.duration.get(),
        source_probe.duration.get()
    );
    let accepted = validate_probe(&probed, true).unwrap();
    assert!(accepted.video_codec_string.starts_with("avc1."));

    // Each frame: the encoder's bytes and key mark, at its source time.
    let mut src = Demuxer::open(av1()).unwrap();
    let (mut got, mut want) = (Vec::new(), Vec::new());
    for (i, planned) in plan.iter().enumerate() {
        let n = u32::try_from(i).unwrap();
        let meta = part.read_video_sample(n, &mut got).unwrap();
        assert_eq!(got, frames.frames[i].data, "frame {i}");
        assert_eq!(meta.is_keyframe, frames.frames[i].key, "frame {i}");
        assert_eq!(meta.pts.get(), planned.pts_us, "frame {i}");
        let source_meta = src.read_video_sample(planned.sample, &mut want).unwrap();
        assert_eq!(meta.pts, source_meta.pts);
    }
    // The audio: every sample, byte for byte.
    assert_eq!(part.audio_sample_count(), src.audio_sample_count());
    for n in 0..src.audio_sample_count() {
        part.read_audio_sample(n, &mut got).unwrap();
        src.read_audio_sample(n, &mut want).unwrap();
        assert_eq!(got, want, "audio sample {n}");
    }
}

#[test]
fn a_span_starts_at_the_key_frame_before_it_as_a_copy_does() {
    // 1.2 s to 1.8 s: from the key frame at 1.0 s (frame 30).
    let part_span = span(1_200, 1_800);
    let plan = convert_plan(&mut av1(), part_span, DurMs::new(0)).unwrap();
    assert_eq!(plan[0].sample, 30);
    assert!(plan[0].key);
    assert_eq!(plan[0].pts_us, 1_000_000);
    let frames = encoded(plan.len());
    let mut out = MemSink(Vec::new());
    let info = convert_range(&mut av1(), part_span, DurMs::new(0), &frames, &mut out).unwrap();
    assert_eq!(info.covers.start, SourceMs::new(1_000));
    assert_eq!(info.starts_at, SourceMs::new(1_000));
    assert!(info.covers.end.get() >= 1_800, "{info:?}");
    let len = Bytes::new(out.0.len() as u64);
    let part = Demuxer::open(MemReader(out.0)).unwrap();
    let probed = probe(&part, len);
    assert_eq!(probed.video.as_ref().unwrap().codec, VideoCodec::H264);
    assert_eq!(
        part.video_sample_count(),
        u32::try_from(plan.len()).unwrap()
    );
    // Its audio starts from before the part: the pre-roll, behind the edit.
    assert!(part.audio_sample_count() > 0);
}

#[test]
fn wrong_inputs_are_refused_and_h264_is_not_converted() {
    let all = span(0, 2_000);
    let plan = convert_plan(&mut av1(), all, DurMs::new(0)).unwrap();
    let mut out = MemSink(Vec::new());
    // A frame short.
    let short = encoded(plan.len() - 1);
    assert_eq!(
        convert_range(&mut av1(), all, DurMs::new(0), &short, &mut out),
        Err(RemuxError::Read)
    );
    // A first frame that is not a key frame.
    let mut late = encoded(plan.len());
    late.frames[0].key = false;
    assert_eq!(
        convert_range(&mut av1(), all, DurMs::new(0), &late, &mut out),
        Err(RemuxError::NoSyncSample)
    );
    // An H.264 source is copied, never converted.
    let mut h264 = MemReader(fixture("ok_bframes.mp4"));
    assert_eq!(
        convert_plan(&mut h264, all, DurMs::new(0)),
        Err(RemuxError::Codec)
    );
}

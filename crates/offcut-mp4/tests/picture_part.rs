#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! V6.11 (P570, D-1172): a file of pictures only, read back with our own
//! demuxer. The "pictures" are plain bytes: the container is checked here,
//! and a real encoder's chunks in a browser.

use offcut_mp4::colr::{Colr, parse_colr};
use offcut_mp4::demux::Demuxer;
use offcut_mp4::mux::{MemSink, MuxSink};
use offcut_mp4::picture_part::{PictureFile, PictureMatrix, PicturePart, PictureSpec, PictureTime};
use offcut_mp4::probe::probe;
use offcut_mp4::reader::MemReader;
use offcut_mp4::{ContainerError, IoError, MuxError};
use offcut_types::{Bytes, Micros, Px, Rotation, VideoCodec};

/// An `avcC` of the High profile, level 4.0, its parameter sets one byte each.
const AVCC: [u8; 13] = [1, 0x64, 0, 40, 0xFF, 0xE1, 0, 1, 0x67, 1, 0, 1, 0x68];

fn spec() -> PictureSpec {
    PictureSpec {
        width: Px::new(1_088),
        height: Px::new(1_920),
        avcc: AVCC.to_vec(),
        matrix: PictureMatrix::Bt709,
        full_range: false,
    }
}

fn time(pts: i64, dts: i64, duration: i64, key: bool) -> PictureTime {
    PictureTime {
        pts: Micros::new(pts),
        dts: Micros::new(dts),
        duration: Micros::new(duration),
        key,
    }
}

/// Picture `n`: its own bytes, its own length.
fn picture(n: usize) -> Vec<u8> {
    (0..20 + n % 7).map(|i| (n * 31 + i) as u8).collect()
}

fn write(spec: &PictureSpec, times: &[PictureTime]) -> (Vec<u8>, PictureFile) {
    let mut sink = MemSink::default();
    let mut part = PicturePart::new(&mut sink, spec).unwrap();
    for (n, time) in times.iter().enumerate() {
        part.add(&picture(n), *time).unwrap();
    }
    let file = part.finish().unwrap();
    (sink.0, file)
}

/// Every sample in decode order: its bytes, pts, duration and key mark.
fn read(bytes: &[u8]) -> Vec<(Vec<u8>, i64, i64, bool)> {
    let mut demux = Demuxer::open(MemReader(bytes.to_vec())).unwrap();
    (0..demux.video_sample_count())
        .map(|n| {
            let mut data = Vec::new();
            let meta = demux.read_video_sample(n, &mut data).unwrap();
            (data, meta.pts.get(), meta.duration.get(), meta.is_keyframe)
        })
        .collect()
}

/// Pictures of a recording that skips some and runs unevenly, a key every 60.
fn uneven(count: usize) -> Vec<PictureTime> {
    let gaps = [33_333, 33_334, 41_708, 33_333, 100_000, 33_366];
    let mut at = 0;
    (0..count)
        .map(|n| {
            let gap = gaps[n % gaps.len()];
            let time = time(at, at, gap, n % 60 == 0);
            at += gap;
            time
        })
        .collect()
}

#[test]
fn every_picture_comes_back_with_its_own_time_length_and_key() {
    let times = uneven(300);
    let (bytes, file) = write(&spec(), &times);
    let got = read(&bytes);
    assert_eq!(got.len(), 300);
    for (n, ((data, pts, duration, key), want)) in got.iter().zip(&times).enumerate() {
        assert_eq!(data, &picture(n), "picture {n}");
        assert_eq!(*pts, want.pts.get(), "picture {n}");
        assert_eq!(*duration, want.duration.get(), "picture {n}");
        assert_eq!(*key, want.key, "picture {n}");
    }
    let last = times.last().unwrap();
    assert_eq!(file.frames, 300);
    assert_eq!(
        file.duration.get(),
        last.pts.get() + last.duration.get(),
        "to the end of the last picture"
    );
    assert_eq!(file.bytes, Bytes::new(bytes.len() as u64));
}

#[test]
fn the_file_says_its_size_codec_and_length_and_has_no_sound() {
    let (bytes, file) = write(&spec(), &uneven(90));
    let len = Bytes::new(bytes.len() as u64);
    let demux = Demuxer::open(MemReader(bytes)).unwrap();
    assert_eq!(demux.video_decoder_description(), Some(&AVCC[..]));
    assert_eq!(demux.audio_sample_count(), 0);
    let probed = probe(&demux, len);
    assert!(probed.audio.is_none());
    let video = probed.video.unwrap();
    assert_eq!(video.codec, VideoCodec::H264);
    assert_eq!(
        (video.coded_width.get(), video.coded_height.get()),
        (1_088, 1_920)
    );
    assert_eq!(video.rotation, Rotation::R0, "upright");
    let ms = file.duration.get() / 1_000;
    assert!((i64::from(probed.duration.get()) - ms).abs() <= 1);
}

#[test]
fn the_colour_is_the_one_it_was_told() {
    let cases = [
        (PictureMatrix::Bt709, false, 1),
        (PictureMatrix::Bt709, true, 1),
        (PictureMatrix::Bt601, false, 6),
        (PictureMatrix::Bt601, true, 6),
    ];
    for (matrix, full_range, code) in cases {
        let told = PictureSpec {
            matrix,
            full_range,
            ..spec()
        };
        let (bytes, _) = write(&told, &uneven(3));
        let mut demux = Demuxer::open(MemReader(bytes)).unwrap();
        let body = demux.video_entry_boxes().unwrap().colr.unwrap();
        assert_eq!(
            parse_colr(&body).unwrap(),
            Colr::Coded {
                primaries: code,
                transfer: code,
                matrix: code,
                full_range
            }
        );
    }
}

#[test]
fn pictures_decoded_out_of_the_order_they_are_shown_in_come_back_in_it() {
    // I P B B, P B B: decoded 0 3 1 2 6 4 5, at 25 a second.
    let shown = [0, 3, 1, 2, 6, 4, 5];
    let times: Vec<_> = (0i64..)
        .zip(shown)
        .map(|(n, at)| time(at * 40_000, (n - 1) * 40_000, 40_000, n == 0))
        .collect();
    let (bytes, file) = write(&spec(), &times);
    let got = read(&bytes);
    let pts: Vec<i64> = got.iter().map(|g| g.1).collect();
    assert_eq!(pts, shown.map(|at| at * 40_000));
    for (n, g) in got.iter().enumerate() {
        assert_eq!(g.0, picture(n), "in decode order, bytes and all");
    }
    let mut ordered = pts;
    ordered.sort_unstable();
    assert_eq!(ordered, [0, 1, 2, 3, 4, 5, 6].map(|at| at * 40_000));
    assert_eq!(file.duration.get(), 7 * 40_000);
}

#[test]
fn the_first_picture_shown_is_at_zero_wherever_the_recording_began() {
    let times: Vec<_> = uneven(10)
        .into_iter()
        .map(|t| PictureTime {
            pts: Micros::new(t.pts.get() + 7_654_321),
            dts: Micros::new(t.dts.get() + 7_654_321),
            ..t
        })
        .collect();
    let (moved, file) = write(&spec(), &times);
    let (plain, same) = write(&spec(), &uneven(10));
    assert_eq!(moved, plain);
    assert_eq!(file, same);
}

#[test]
fn one_picture_is_a_file() {
    let (bytes, file) = write(&spec(), &[time(0, 0, 33_333, true)]);
    assert_eq!(read(&bytes), [(picture(0), 0, 33_333, true)]);
    assert_eq!((file.frames, file.duration.get()), (1, 33_333));
}

#[test]
fn the_file_opens_only_after_finish() {
    let times = uneven(40);
    let mut sink = MemSink::default();
    let mut part = PicturePart::new(&mut sink, &spec()).unwrap();
    for (n, time) in times.iter().enumerate() {
        part.add(&picture(n), *time).unwrap();
    }
    drop(part);
    assert!(
        sink.0.len() > 40 * 20,
        "the pictures are written as they come"
    );
    let opened = Demuxer::open(MemReader(sink.0.clone()));
    assert!(opened.is_err(), "a stopped file does not open");

    // And one with its head cut anywhere does not open either.
    let (whole, _) = write(&spec(), &times);
    assert!(Demuxer::open(MemReader(whole.clone())).is_ok());
    for cut in [1, 100, whole.len() - sink.0.len()] {
        let bytes = whole[..whole.len() - cut].to_vec();
        assert!(
            Demuxer::open(MemReader(bytes)).is_err(),
            "{cut} bytes short"
        );
    }
}

/// Fails its `left`-th write.
struct Failing {
    left: u32,
}

impl MuxSink for Failing {
    fn write_at(&mut self, _: Bytes, _: &[u8]) -> Result<(), IoError> {
        self.left = self.left.checked_sub(1).ok_or(IoError::Write)?;
        Ok(())
    }
}

#[test]
fn what_cannot_be_a_file_is_refused() {
    let new = |spec: &PictureSpec| PicturePart::new(MemSink::default(), spec).err();
    let bad = |what| Some(MuxError::BadConfig(what));
    let no_avcc = PictureSpec {
        avcc: Vec::new(),
        ..spec()
    };
    assert_eq!(new(&no_avcc), bad("avcc"));
    for width in [0, 70_000] {
        let size = PictureSpec {
            width: Px::new(width),
            ..spec()
        };
        assert_eq!(new(&size), bad("size"));
    }

    let mut part = PicturePart::new(MemSink::default(), &spec()).unwrap();
    let mut add = |data: &[u8], t| part.add(data, t).err();
    assert_eq!(add(&[1], time(0, 0, 10, false)), bad("first frame"));
    assert_eq!(add(&[1], time(0, 0, 0, true)), bad("duration"));
    assert_eq!(add(&[], time(0, 0, 10, true)), bad("sample"));
    assert_eq!(add(&[1], time(0, 0, 10, true)), None);
    assert_eq!(
        add(&[1], time(10, 0, 10, false)),
        Some(MuxError::OutOfOrder),
        "two at one decode time"
    );
    assert_eq!(add(&[1], time(0, 10, 10, false)), None);
    assert_eq!(
        part.finish().err(),
        Some(MuxError::OutOfOrder),
        "two shown at one time"
    );

    let empty = PicturePart::new(MemSink::default(), &spec()).unwrap();
    assert_eq!(empty.finish().err(), bad("no frame"));

    // A disk that is full, at each of the writes.
    for left in 0..5 {
        let made = PicturePart::new(Failing { left }, &spec()).and_then(|mut part| {
            part.add(&[1], time(0, 0, 10, true))?;
            part.finish()
        });
        assert_eq!(
            made.err(),
            Some(MuxError::Io(IoError::Write)),
            "write {left}"
        );
    }
}

#[test]
fn an_error_of_a_stopped_file_is_a_plain_one() {
    let mut sink = MemSink::default();
    drop(PicturePart::new(&mut sink, &spec()).unwrap());
    let error = Demuxer::open(MemReader(sink.0)).err().unwrap();
    assert!(!matches!(error, ContainerError::Io(_)), "{error:?}");
}

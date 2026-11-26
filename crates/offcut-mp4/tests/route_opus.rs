#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! `route_probe_with` (v6.4implementation D-562, DC-23): Opus is accepted only
//! with both the build's acceptance (`opus_audio`) and the browser's answer;
//! rule 1 (`validate_probe`, `high_res` off) still refuses it; with Opus
//! closed it is `route_probe` on every generated fixture, and for a file
//! that is not Opus the two answers change nothing.

use std::path::PathBuf;

use offcut_mp4::demux::Demuxer;
use offcut_mp4::probe::{probe, video_detail};
use offcut_mp4::reader::MemReader;
use offcut_mp4::route::{AudioAccept, DecodeAnswers, route_probe, route_probe_with};
use offcut_types::{
    AudioCodec, AudioTrackInfo, Bytes, ContainerKind, DurMs, Entry, FpsMilli, Hz, ProbeInfo, Px,
    RejectReason, Rotation, Route, RouteFlags, RouteReject, SourceReject, VideoCodec, VideoDetail,
    VideoTrackInfo,
};
use sha2::{Digest, Sha256};

const STALE: &str = "the generated fixtures are stale or missing: run `pnpm fixtures`";

fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn gen_dir() -> PathBuf {
    std::env::var_os("OFFCUT_FIXTURES_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| root().join("fixtures/.gen"))
}

/// The manifest's entries, after checking that `fixtures/.gen/STAMP` holds its hash under `key`.
fn manifest(file: &str, key: &str) -> Vec<serde_json::Value> {
    let stamp = std::fs::read_to_string(gen_dir().join("STAMP")).expect(STALE);
    let bytes = std::fs::read(root().join("fixtures").join(file)).expect(STALE);
    let sha: String = Sha256::digest(&bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    assert!(stamp.contains(&format!("\"{key}\": \"{sha}\"")), "{STALE}");
    let value: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
    value["fixtures"].as_array().unwrap().clone()
}

fn v5_names() -> Vec<String> {
    manifest("manifest.json", "manifest_sha256")
        .iter()
        .map(|f| f["name"].as_str().unwrap().to_owned())
        .collect()
}

/// `manifest-v64.json`'s names with the route each must take with `opus_audio` on.
fn v64_expected() -> Vec<(String, String)> {
    manifest("manifest-v64.json", "v64_manifest_sha256")
        .iter()
        .map(|f| {
            (
                f["name"].as_str().unwrap().to_owned(),
                f["expect"]["opus_audio"].as_str().unwrap().to_owned(),
            )
        })
        .collect()
}

/// The probe and the detail of a fixture, or `None` for a file the demuxer refuses.
fn probed(name: &str) -> Option<(ProbeInfo, VideoDetail)> {
    let bytes = std::fs::read(gen_dir().join(name)).expect(STALE);
    let size = Bytes::new(bytes.len() as u64);
    let mut d = Demuxer::open(MemReader(bytes)).ok()?;
    let p = probe(&d, size);
    Some((p, video_detail(&mut d)))
}

const OFF: RouteFlags = RouteFlags {
    long_video: false,
    high_res: false,
    hdr_ok: false,
};
const LONG: RouteFlags = RouteFlags {
    long_video: true,
    high_res: false,
    hdr_ok: false,
};
const HIGH: RouteFlags = RouteFlags {
    long_video: false,
    high_res: true,
    hdr_ok: false,
};
const BOTH: RouteFlags = RouteFlags {
    long_video: true,
    high_res: true,
    hdr_ok: false,
};
const ALL_FLAGS: [RouteFlags; 5] = [
    OFF,
    LONG,
    HIGH,
    BOTH,
    RouteFlags {
        long_video: true,
        high_res: true,
        hdr_ok: true,
    },
];

const OPEN: AudioAccept = AudioAccept { opus: true };
const CLOSED: AudioAccept = AudioAccept { opus: false };

fn answers(video: bool, opus: bool) -> DecodeAnswers {
    DecodeAnswers { video, opus }
}

/// 10 minutes of 1920x1080 H.264 at 30 fps with one stereo Opus track: a long source every rule but 8 accepts.
fn long_opus() -> ProbeInfo {
    ProbeInfo {
        container: ContainerKind::Mp4,
        file_size: Bytes::new(1_200_000_000),
        duration: DurMs::new(600_000),
        video_tracks: 1,
        audio_tracks: 1,
        video: Some(VideoTrackInfo {
            codec: VideoCodec::H264,
            codec_string: "avc1.640028".to_owned(),
            coded_width: Px::new(1920),
            coded_height: Px::new(1080),
            rotation: Rotation::R0,
            avg_fps: FpsMilli::new(30_000),
            max_fps: FpsMilli::new(30_000),
            is_vfr: false,
            frame_count: 18_000,
        }),
        audio: Some(AudioTrackInfo {
            codec: AudioCodec::Opus,
            codec_string: "opus".to_owned(),
            sample_rate: Hz::new(48_000),
            channels: 2,
        }),
    }
}

fn with(change: impl FnOnce(&mut ProbeInfo)) -> ProbeInfo {
    let mut p = long_opus();
    change(&mut p);
    p
}

fn video(p: &mut ProbeInfo) -> &mut VideoTrackInfo {
    p.video.as_mut().unwrap()
}

fn sdr() -> VideoDetail {
    VideoDetail::default()
}

fn rejected(r: RejectReason) -> Result<Route, RouteReject> {
    Err(RouteReject::Clip(r))
}

fn opened(p: &ProbeInfo, entry: Entry, flags: RouteFlags) -> Result<Route, RouteReject> {
    route_probe_with(p, &sdr(), answers(true, true), entry, flags, OPEN)
}

#[test]
fn with_opus_closed_route_probe_with_is_route_probe_on_every_fixture() {
    let mut names = v5_names();
    names.extend(v64_expected().into_iter().map(|(name, _)| name));
    let mut compared = 0;
    for name in &names {
        let Some((p, detail)) = probed(name) else {
            continue;
        };
        for flags in ALL_FLAGS {
            for entry in [Entry::Clip, Entry::Long] {
                for video_ok in [false, true] {
                    let old = route_probe(&p, &detail, video_ok, entry, flags);
                    // Closed by the build, whatever the browser says.
                    for opus_ok in [false, true] {
                        assert_eq!(
                            route_probe_with(
                                &p,
                                &detail,
                                answers(video_ok, opus_ok),
                                entry,
                                flags,
                                CLOSED
                            ),
                            old,
                            "{name} {flags:?} {entry:?} video {video_ok} opus {opus_ok}"
                        );
                    }
                    // Open by the build, refused by the browser.
                    assert_eq!(
                        route_probe_with(&p, &detail, answers(video_ok, false), entry, flags, OPEN),
                        old,
                        "{name} {flags:?} {entry:?} video {video_ok}, browser says no"
                    );
                    compared += 1;
                }
            }
        }
    }
    assert!(compared > 100, "only {compared} comparisons");
}

#[test]
fn for_a_file_that_is_not_opus_both_answers_change_nothing() {
    let mut seen_aac = false;
    for name in v5_names() {
        let Some((p, detail)) = probed(&name) else {
            continue;
        };
        if p.audio.as_ref().map(|a| a.codec) == Some(AudioCodec::Opus) {
            continue;
        }
        seen_aac |= p.audio.as_ref().map(|a| a.codec) == Some(AudioCodec::Aac);
        for flags in ALL_FLAGS {
            for entry in [Entry::Clip, Entry::Long] {
                for video_ok in [false, true] {
                    assert_eq!(
                        route_probe_with(&p, &detail, answers(video_ok, true), entry, flags, OPEN),
                        route_probe(&p, &detail, video_ok, entry, flags),
                        "{name} {flags:?} {entry:?} video {video_ok}"
                    );
                }
            }
        }
    }
    assert!(seen_aac);
}

#[test]
fn opus_is_accepted_only_with_both_the_build_and_the_browser() {
    let p = long_opus();
    assert!(matches!(
        opened(&p, Entry::Long, LONG),
        Ok(Route::Long(ref s)) if s.audio_codec_string == "opus" && s.audio_sample_rate == Hz::new(48_000) && s.audio_channels == 2
    ));
    for (accept, opus_ok) in [(OPEN, false), (CLOSED, true), (CLOSED, false)] {
        assert_eq!(
            route_probe_with(
                &p,
                &sdr(),
                answers(true, opus_ok),
                Entry::Long,
                LONG,
                accept
            ),
            rejected(RejectReason::AudioCodec),
            "{accept:?} browser {opus_ok}"
        );
    }
    // A short Opus file from the clip page with `high_res` on is a clip.
    let short = with(|p| p.duration = DurMs::new(60_000));
    assert!(matches!(
        opened(&short, Entry::Clip, HIGH),
        Ok(Route::Clip(ref c)) if c.audio_codec_string == "opus"
    ));
    assert_eq!(
        route_probe_with(
            &short,
            &sdr(),
            answers(true, false),
            Entry::Clip,
            HIGH,
            OPEN
        ),
        rejected(RejectReason::AudioCodec)
    );
}

#[test]
fn rule_1_still_refuses_opus_with_high_res_off() {
    let short = with(|p| p.duration = DurMs::new(60_000));
    for flags in [OFF, LONG] {
        assert_eq!(
            opened(&short, Entry::Clip, flags),
            rejected(RejectReason::AudioCodec),
            "{flags:?}"
        );
    }
    // The long page with its flag off is the clip page: rule 1 again.
    assert_eq!(
        opened(&short, Entry::Long, OFF),
        rejected(RejectReason::AudioCodec)
    );
}

#[test]
fn opus_accepted_still_meets_every_other_rule_in_its_order() {
    // Earlier rules win over an accepted Opus track.
    let earlier = [
        (
            with(|p| p.container = ContainerKind::Other),
            RejectReason::Container,
        ),
        (
            with(|p| (p.video_tracks, p.video) = (0, None)),
            RejectReason::NoVideo,
        ),
        (
            with(|p| video(p).codec = VideoCodec::Hevc),
            RejectReason::Hevc,
        ),
        (
            with(|p| video(p).codec = VideoCodec::Vp9),
            RejectReason::VideoCodec,
        ),
    ];
    for (p, reason) in earlier {
        assert_eq!(
            opened(&p, Entry::Long, LONG),
            rejected(reason),
            "{reason:?}"
        );
    }
    // Later rules still apply once rule 8 lets Opus through; refused at rule 8 otherwise.
    let later = [
        (
            with(|p| video(p).coded_width = Px::new(1_921)),
            RejectReason::Resolution,
        ),
        (
            with(|p| video(p).avg_fps = FpsMilli::new(60_501)),
            RejectReason::FrameRate,
        ),
        (
            with(|p| p.duration = DurMs::new(2_700_001)),
            RejectReason::Duration,
        ),
        (
            with(|p| (p.duration, p.audio_tracks) = (DurMs::new(60_000), 2)),
            RejectReason::MultiAudioTrack,
        ),
    ];
    for (p, reason) in later {
        assert_eq!(
            opened(&p, Entry::Long, LONG),
            rejected(reason),
            "{reason:?}"
        );
        assert_eq!(
            route_probe_with(&p, &sdr(), answers(true, true), Entry::Long, LONG, CLOSED),
            rejected(RejectReason::AudioCodec),
            "{reason:?} closed"
        );
    }
    let hdr = VideoDetail {
        is_hdr: true,
        hevc_codec_string: None,
    };
    assert_eq!(
        route_probe_with(
            &long_opus(),
            &hdr,
            answers(true, true),
            Entry::Long,
            LONG,
            OPEN
        ),
        Err(RouteReject::Source(SourceReject::Hdr))
    );
    assert_eq!(
        route_probe_with(
            &long_opus(),
            &sdr(),
            answers(false, true),
            Entry::Long,
            LONG,
            OPEN
        ),
        rejected(RejectReason::DecodeUnsupported)
    );
    // Another codec is refused whatever the answers say.
    for codec in [AudioCodec::Mp3, AudioCodec::Pcm, AudioCodec::Other] {
        let p = with(|p| p.audio.as_mut().unwrap().codec = codec);
        assert_eq!(
            opened(&p, Entry::Long, LONG),
            rejected(RejectReason::AudioCodec),
            "{codec:?}"
        );
    }
}

#[test]
fn each_v64_fixture_routes_as_its_manifest_says_with_opus_open() {
    let expected = v64_expected();
    assert_eq!(expected.len(), 7);
    for (name, outcome) in expected {
        let (p, detail) = probed(&name).expect("an Opus fixture opens");
        let (entry, flags) = if outcome == "long" {
            (Entry::Long, BOTH)
        } else {
            (Entry::Clip, HIGH)
        };
        let routed = route_probe_with(&p, &detail, answers(true, true), entry, flags, OPEN);
        match outcome.as_str() {
            "clip" => assert!(matches!(routed, Ok(Route::Clip(_))), "{name}: {routed:?}"),
            "long" => assert!(matches!(routed, Ok(Route::Long(_))), "{name}: {routed:?}"),
            "REJECT_AUDIO_CODEC" => {
                assert_eq!(routed, rejected(RejectReason::AudioCodec), "{name}");
            }
            other => panic!("{name}: unknown expectation {other}"),
        }
        // With the flag off every Opus entry is refused, as before V6.4.
        if p.audio.as_ref().map(|a| a.codec) != Some(AudioCodec::Aac) {
            assert_eq!(
                route_probe_with(&p, &detail, answers(true, true), entry, flags, CLOSED),
                rejected(RejectReason::AudioCodec),
                "{name} closed"
            );
        }
    }
    // V5's MP3 fixture stays refused with Opus open.
    let (p, detail) = probed("rej_mp3_audio.mp4").unwrap();
    assert_eq!(
        route_probe_with(&p, &detail, answers(true, true), Entry::Clip, HIGH, OPEN),
        rejected(RejectReason::AudioCodec)
    );
}

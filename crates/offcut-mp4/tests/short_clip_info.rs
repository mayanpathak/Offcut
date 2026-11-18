//! `short_clip_info` (v6.3 plan D-539, TS §10.8): a short's `ClipInfo` takes
//! its duration from the assembly and everything else from the source; and
//! `source_info`, now public, describes a dropped clip as `validate_probe`
//! does, so a whole assembly over it gives V5's `ClipInfo` on every accepted
//! fixture.

use std::path::PathBuf;

use offcut_mp4::demux::Demuxer;
use offcut_mp4::probe::{probe, video_detail};
use offcut_mp4::reader::MemReader;
use offcut_mp4::route::{short_clip_info, source_info};
use offcut_mp4::validate::validate_probe;
use offcut_types::{
    Assembly, Bytes, ClipInfo, DurMs, FpsMilli, Hz, Orientation, Part, PartRole, ProbeInfo, Px,
    Rotation, SourceInfo, SourceMs, SourceSpan, VideoCodec, VideoDetail,
};
use sha2::{Digest, Sha256};

const STALE: &str = "the generated fixtures are stale or missing: run `pnpm fixtures`";

fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

/// A 45-minute portrait HEVC source, as `route_probe` would describe it.
fn long_source() -> SourceInfo {
    SourceInfo {
        duration: DurMs::new(2_700_000),
        display_width: Px::new(2160),
        display_height: Px::new(3840),
        rotation: Rotation::R90,
        orientation: Orientation::Portrait,
        is_vfr: true,
        is_hdr: false,
        avg_fps: FpsMilli::new(29_970),
        video_codec: VideoCodec::Hevc,
        video_codec_string: "hvc1.2.4.L153.B0".to_owned(),
        audio_codec_string: "mp4a.40.2".to_owned(),
        audio_sample_rate: Hz::new(48_000),
        audio_channels: 2,
        audio_track: 0,
        audio_tracks: 2,
    }
}

fn part(start: u32, end: u32, role: PartRole) -> Part {
    Part {
        src: SourceSpan {
            start: SourceMs::new(start),
            end: SourceMs::new(end),
        },
        role,
    }
}

#[test]
fn a_short_takes_its_duration_from_the_assembly_and_the_rest_from_the_source() {
    let source = long_source();
    let assembly = Assembly::from_parts(
        vec![
            part(1_800_000, 1_806_500, PartRole::Hook),
            part(600_000, 640_250, PartRole::Body),
            part(2_660_000, 2_700_000, PartRole::Payoff),
        ],
        source.duration,
    )
    .unwrap();
    let info = short_clip_info(&source, &assembly);
    assert_eq!(
        info,
        ClipInfo {
            duration: DurMs::new(6_500 + 40_250 + 40_000),
            display_width: Px::new(2160),
            display_height: Px::new(3840),
            rotation: Rotation::R90,
            orientation: Orientation::Portrait,
            is_vfr: true,
            video_codec_string: "hvc1.2.4.L153.B0".to_owned(),
            audio_codec_string: "mp4a.40.2".to_owned(),
            audio_sample_rate: Hz::new(48_000),
            audio_channels: 2,
        }
    );
    assert_eq!(info.duration, assembly.duration());
}

#[test]
fn a_landscape_source_gives_a_landscape_short() {
    let source = SourceInfo {
        display_width: Px::new(1920),
        display_height: Px::new(1080),
        rotation: Rotation::R0,
        orientation: Orientation::Landscape,
        is_vfr: false,
        video_codec: VideoCodec::H264,
        video_codec_string: "avc1.640028".to_owned(),
        audio_sample_rate: Hz::new(44_100),
        audio_channels: 1,
        ..long_source()
    };
    let assembly = Assembly::from_parts(vec![part(0, 30_000, PartRole::Body)], source.duration);
    let info = short_clip_info(&source, &assembly.unwrap());
    assert_eq!(info.duration, DurMs::new(30_000));
    assert_eq!(info.orientation, Orientation::Landscape);
    assert_eq!(
        (info.display_width, info.display_height),
        (Px::new(1920), Px::new(1080))
    );
    assert_eq!(info.rotation, Rotation::R0);
    assert!(!info.is_vfr);
    assert_eq!(info.video_codec_string, "avc1.640028");
    assert_eq!(info.audio_sample_rate, Hz::new(44_100));
    assert_eq!(info.audio_channels, 1);
}

/// A generated fixture's bytes, after checking `fixtures/.gen/` matches this
/// checkout's manifest.
fn fixture(name: &str) -> Result<Vec<u8>, String> {
    let dir = std::env::var_os("OFFCUT_FIXTURES_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| root().join("fixtures/.gen"));
    let stamp = std::fs::read_to_string(dir.join("STAMP")).map_err(|_| STALE.to_owned())?;
    let manifest =
        std::fs::read(root().join("fixtures/manifest.json")).map_err(|_| STALE.to_owned())?;
    let sha: String = Sha256::digest(&manifest)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    if !stamp.contains(&format!("\"manifest_sha256\": \"{sha}\"")) {
        return Err(STALE.to_owned());
    }
    std::fs::read(dir.join(name)).map_err(|_| STALE.to_owned())
}

/// Every fixture `manifest.json` names.
fn fixture_names() -> Result<Vec<String>, String> {
    let text = std::fs::read_to_string(root().join("fixtures/manifest.json"))
        .map_err(|e| e.to_string())?;
    let manifest: serde_json::Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let rows = manifest
        .get("fixtures")
        .and_then(|f| f.as_array())
        .ok_or("no fixtures array")?;
    Ok(rows
        .iter()
        .filter_map(|f| f.get("name").and_then(|n| n.as_str()).map(str::to_owned))
        .collect())
}

/// The probe and the detail of a fixture, or `None` for a file the demuxer refuses.
fn probed(bytes: Vec<u8>) -> Option<(ProbeInfo, VideoDetail)> {
    let size = Bytes::new(bytes.len() as u64);
    let mut d = Demuxer::open(MemReader(bytes)).ok()?;
    let p = probe(&d, size);
    Some((p, video_detail(&mut d)))
}

#[test]
fn a_whole_assembly_over_a_dropped_clip_is_the_v5_clip_info() {
    let mut accepted = 0;
    for name in fixture_names().unwrap() {
        let Some((p, detail)) = probed(fixture(&name).unwrap()) else {
            continue;
        };
        let Ok(clip) = validate_probe(&p, true) else {
            continue;
        };
        let source = source_info(&p, &detail).unwrap();
        let whole = Assembly::whole(source.duration);
        assert_eq!(short_clip_info(&source, &whole), clip, "{name}");
        accepted += 1;
    }
    assert!(accepted >= 8, "only {accepted} accepted fixtures");
}

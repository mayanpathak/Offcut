//! V6.8 (v6.8implementation §6.3, D-845 to D-854): the B-roll of a session.
//! `set_scene` hands its input here to read the edit's rows, and its finished
//! scene to place them; the page then asks what is shown when, what was
//! refused, and for the room there is, and the worker draws the frame of a
//! B-roll in the place of the speaker's. A scene whose edit has no B-roll has
//! `SceneLayers::none()`, and nothing here is asked of it.
//!
//! `describe_asset` needs no session: it says what a person's clip is.
//!
//! `highlighted` is `scene_api.rs`' own, moved here unchanged: that file is at
//! its line limit (plan §6.3).

use offcut_mp4::demux::Demuxer;
use offcut_mp4::probe::{probe, video_detail};
use offcut_render::VideoSources;
use offcut_render::scene::layers::{Placed, Refusal, SceneLayers, config};
use offcut_render::scene::{ImageSet, Scene};
use offcut_types::{
    Broll, BrollAt, BrollFit, Bytes, DurMs, EditState, Enhance, ErrorCode, FpsMilli, OutMs,
    OutSpan, PlacedBy, ProbeInfo, Px, Rotation, VideoCodec, VideoDetail, Word,
};
use serde::{Deserialize, Serialize};
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;
use web_sys::{FileSystemSyncAccessHandle, VideoFrame};

use crate::session::{JsRandomAccess, RenderSession, container_error_name, render_error_value};
use crate::{failure, from_js, to_js};

/// `EditState`'s default for `highlight_numbers`, read from its one home.
pub(crate) fn highlighted() -> bool {
    EditState::default().highlight_numbers
}

/// What the B-roll needs of `set_scene`'s input, read on its own, as the
/// path and the poster are.
#[derive(Deserialize)]
struct RowsInput {
    edit: RowsOfEdit,
}

#[derive(Deserialize)]
struct RowsOfEdit {
    /// V6.8 (D-845, D-854): absent in every record before V6.8 and while empty.
    #[serde(default)]
    broll: Vec<Broll>,
    /// V6.8 (P409, D-855): absent in every record before V6.8 and while false.
    #[serde(default)]
    join_zoom: bool,
    /// Absent in every record before V6.2, as in `scene_api.rs`.
    #[serde(default = "Enhance::v5")]
    enhance: Enhance,
}

/// The transcript's words; read only for an edit that has a B-roll.
#[derive(Deserialize)]
struct WordsInput {
    transcript: WordsOfTranscript,
}

#[derive(Deserialize)]
struct WordsOfTranscript {
    words: Vec<Word>,
}

/// The B-rolls `set_scene` was given, and whether its joins zoom.
pub(crate) struct GivenLayers {
    broll: Vec<Broll>,
    words: Vec<Word>,
    join_zoom: bool,
    motion: bool,
}

impl GivenLayers {
    /// Those of `input`; `None` for an edit without a B-roll and a join
    /// zoom. Rows that cannot be read are none, never a failure: the speaker
    /// is shown. The words are read only for an edit with a B-roll.
    pub(crate) fn of(input: &JsValue) -> Option<GivenLayers> {
        let rows: RowsInput = serde_wasm_bindgen::from_value(input.clone()).ok()?;
        if rows.edit.broll.is_empty() && !rows.edit.join_zoom {
            return None;
        }
        let words = if rows.edit.broll.is_empty() {
            Vec::new()
        } else {
            let spoken: WordsInput = serde_wasm_bindgen::from_value(input.clone()).ok()?;
            spoken.transcript.words
        };
        Some(GivenLayers::new(rows, words))
    }

    fn new(rows: RowsInput, words: Vec<Word>) -> GivenLayers {
        GivenLayers {
            broll: rows.edit.broll,
            words,
            join_zoom: rows.edit.join_zoom,
            motion: rows.edit.enhance.motion,
        }
    }

    fn on(&self, scene: &Scene) -> SceneLayers {
        SceneLayers::of(scene, &self.words, &self.broll, self.join_zoom, self.motion)
    }
}

/// Whether a frame of `layers` is drawn over a blurred fill.
fn has_fill(layers: &SceneLayers) -> bool {
    layers.placed().iter().any(|b| b.fit == BrollFit::Whole)
}

/// A B-roll that is shown, as the page lists it.
#[derive(Debug, PartialEq, Serialize)]
struct PlacedValue {
    id: String,
    span: OutSpan,
    fit: BrollFit,
    by: PlacedBy,
}

impl PlacedValue {
    fn of(placed: &Placed) -> PlacedValue {
        PlacedValue {
            id: placed.id.clone(),
            span: placed.span,
            fit: placed.fit,
            by: placed.by,
        }
    }
}

#[derive(Debug, PartialEq, Serialize)]
struct RefusedValue {
    id: String,
    why: Refusal,
}

/// What `broll_report` answers.
#[derive(Debug, Default, PartialEq, Serialize)]
struct BrollReport {
    /// In time order.
    placed: Vec<PlacedValue>,
    refused: Vec<RefusedValue>,
    /// How many of the AI's this short may hold (W-4).
    ai_most: usize,
}

fn report_of(scene: &Scene, layers: &SceneLayers) -> BrollReport {
    let refused = |(id, why): &(String, Refusal)| RefusedValue {
        id: id.clone(),
        why: *why,
    };
    BrollReport {
        placed: layers.placed().iter().map(PlacedValue::of).collect(),
        refused: layers.refused().iter().map(refused).collect(),
        ai_most: config::ai_most(scene.duration().get()),
    }
}

/// What `broll_room` answers: `{ span }` or `{ refused }`.
#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Room {
    Span(OutSpan),
    Refused(Refusal),
}

impl RenderSession {
    /// Places the B-rolls `given` on the scene just set. A scene set for a
    /// poster has none (X-3: a poster shows the speaker).
    pub(crate) fn keep_layers(&mut self, given: Option<GivenLayers>) {
        let given = given.filter(|_| !self.poster);
        self.layers = match (given, self.scene.as_ref()) {
            (Some(given), Some(scene)) => given.on(scene),
            _ => SceneLayers::none(),
        };
        // A B-roll shown whole stands over its own blur: the fill's passes
        // are made ready as for a shot shown whole (`needs_fill`).
        self.layered |= has_fill(&self.layers);
        // P409 (§6.3): a join that zooms draws a frost: the blur is made ready
        // before the first frame (`ready_fill`), as for the reveal.
        self.frosted |= self.layers.zooms();
    }
}

#[wasm_bindgen]
impl RenderSession {
    /// The B-roll on screen at the program time `t_out_ms`:
    /// `{ id, asset, at, span }`, `at` being the clip's own time; `null`
    /// where the speaker is shown, and before a scene is set.
    pub fn broll_at(&self, t_out_ms: u32) -> Result<JsValue, JsValue> {
        to_js(&self.layers.at(OutMs::new(t_out_ms)))
    }

    /// The next B-roll that starts after `t_out_ms`, at its first instant, so
    /// that its file is opened ahead; `null` when there is none.
    pub fn next_broll(&self, t_out_ms: u32) -> Result<JsValue, JsValue> {
        to_js(&self.layers.next(OutMs::new(t_out_ms)))
    }

    /// Where a person's B-roll on the words `at` (a `BrollAt`) would stand
    /// beside the ones placed, asked before a clip is chosen (§8): `{ span }`,
    /// or `{ refused }` with the reason; `null` before a scene is set.
    /// `words` are the transcript's: a scene without a B-roll holds none.
    pub fn broll_room(&self, words: JsValue, at: JsValue) -> Result<JsValue, JsValue> {
        let words: Vec<Word> = from_js(words, "words")?;
        let at: BrollAt = from_js(at, "at")?;
        let room = self
            .scene
            .as_ref()
            .map(|scene| match self.layers.room(scene, &words, at) {
                Ok(span) => Room::Span(span),
                Err(why) => Room::Refused(why),
            });
        to_js(&room)
    }

    /// What is placed, what is refused and why, and how many B-rolls of the
    /// AI's this short may hold: `{ placed, refused, ai_most }`.
    pub fn broll_report(&self) -> Result<JsValue, JsValue> {
        let report = self.scene.as_ref().map(|s| report_of(s, &self.layers));
        to_js(&report.unwrap_or_default())
    }

    /// Draws the frame at `t_out_ms` with `frame`, a frame of its B-roll's
    /// file turned by `rotation`, in the speaker's place. A failure where no
    /// B-roll stands then. The speaker's subtitle cut (`text_crop.rs`) is not
    /// applied: it belongs to their video. The frame stays the caller's.
    pub fn render_broll(
        &mut self,
        frame: &VideoFrame,
        rotation: JsValue,
        t_out_ms: u32,
    ) -> Result<(), JsValue> {
        let rotation: Rotation = from_js(rotation, "rotation")?;
        let Some(scene) = self.scene.as_ref() else {
            return Err(failure(ErrorCode::Internal, "NoScene"));
        };
        let Some(renderer) = self.renderer.as_mut() else {
            return Err(failure(ErrorCode::Internal, "NoCanvas"));
        };
        let Some(list) = self.layers.broll_list(scene, OutMs::new(t_out_ms)) else {
            return Err(failure(ErrorCode::Internal, "NoBroll"));
        };
        // As `render_frame`: the big emoji's pictures, before a list that can name one.
        if !self.big_images && scene.draws_big_emoji() {
            renderer
                .set_images(&ImageSet::embedded().with(&ImageSet::embedded_big()))
                .map_err(render_error_value)?;
            self.big_images = true;
        }
        let sources = VideoSources {
            main: (frame, rotation),
        };
        renderer
            .render(&sources, &list, scene.fonts())
            .map_err(render_error_value)
    }
}

/// What a video file is, for its place in the person's clips and for its
/// decoder.
#[derive(Debug, PartialEq, Serialize)]
struct AssetDetail {
    /// What the browser is asked about, as for a clip (`route.rs`).
    video_codec_string: String,
    /// As shown: after its rotation.
    width: Px,
    /// As shown: after its rotation.
    height: Px,
    rotation: Rotation,
    duration: DurMs,
    avg_fps: FpsMilli,
    is_hdr: bool,
}

/// `None` for a file without a picture.
fn detail_of(probe: &ProbeInfo, detail: &VideoDetail) -> Option<AssetDetail> {
    let video = probe.video.as_ref()?;
    let (coded_width, coded_height) = (video.coded_width, video.coded_height);
    let (width, height) = match video.rotation {
        Rotation::R0 | Rotation::R180 => (coded_width, coded_height),
        Rotation::R90 | Rotation::R270 => (coded_height, coded_width),
    };
    // HEVC's string is built from its `hvcC` (D-397); without it, the bare name.
    let built = detail
        .hevc_codec_string
        .as_ref()
        .filter(|_| video.codec == VideoCodec::Hevc);
    Some(AssetDetail {
        video_codec_string: built.unwrap_or(&video.codec_string).clone(),
        width,
        height,
        rotation: video.rotation,
        duration: probe.duration,
        avg_fps: video.avg_fps,
        is_hdr: detail.is_hdr,
    })
}

/// Describes the video file behind `source`, with or without a sound track.
/// A file that is not one the app reads, or holds no picture, is a failure
/// (`E_DECODE_VIDEO`; `E_STORAGE_IO` when it cannot be read). The handle is
/// the caller's to close.
#[wasm_bindgen]
pub fn describe_asset(source: FileSystemSyncAccessHandle) -> Result<JsValue, JsValue> {
    let size = source
        .get_size()
        .map_err(|_| failure(ErrorCode::StorageIo, "Read"))?;
    let size = Bytes::new(size as u64);
    let mut demuxer = Demuxer::open(JsRandomAccess::of(source, size)).map_err(|error| {
        let code = if matches!(error, offcut_mp4::ContainerError::Io(_)) {
            ErrorCode::StorageIo
        } else {
            ErrorCode::DecodeVideo
        };
        failure(code, container_error_name(error))
    })?;
    let detail = video_detail(&mut demuxer);
    match detail_of(&probe(&demuxer, size), &detail) {
        Some(detail) => to_js(&detail),
        None => Err(failure(ErrorCode::DecodeVideo, "NoVideo")),
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::panic, clippy::indexing_slicing)]

    use offcut_plan::{PlanConfig, from_rules, validate};
    use offcut_render::scene::{FontSet, SceneInput, Theme, build_scene};
    use offcut_types::{
        BitsPerSec, ClipInfo, ContainerKind, ExportProfile, Hz, Orientation, ProfileKind, StyleId,
        TimeMap, Transcript, VideoTrackInfo,
    };
    use serde_json::{Value, json};

    use super::*;

    const LENGTH: DurMs = DurMs::new(30_000);

    /// 30 s of speech, a word each 500 ms.
    fn transcript() -> Transcript {
        let words: Vec<Value> = (0..60)
            .map(|i| {
                let (start, end) = (i * 500, i * 500 + 400);
                json!({ "text": "word", "start_ms": start, "end_ms": end, "confidence": 1.0 })
            })
            .collect();
        serde_json::from_value(json!({
            "words": words,
            "sentences": [{ "words": { "start": 0, "end": 60 }, "start_ms": 0, "end_ms": 29_900 }],
            "numbers": [],
            "model_version": "test",
        }))
        .unwrap()
    }

    /// The page's edit, with `broll` as its rows.
    fn edit(broll: Value) -> Value {
        let mut edit = serde_json::to_value(EditState::default()).unwrap();
        edit["broll"] = broll;
        edit
    }

    fn row(id: char, (start, end): (u32, u32), fit: &str) -> Value {
        json!({
            "id": id.to_string().repeat(16),
            "at": { "kind": "words", "start": start, "end": end },
            "asset": {
                "id": "0123456789abcdef", "picture": false, "width": 1920, "height": 1080,
                "rotation": "r0", "duration": 20_000, "start": 1_500,
            },
            "fit": fit, "by": "person",
        })
    }

    fn scene(edit: &Value) -> Scene {
        let transcript = transcript();
        let edit: EditState = serde_json::from_value(edit.clone()).unwrap();
        let plan = from_rules(&[], &transcript);
        let cfg = PlanConfig::default();
        let (plan, _) = validate(plan, &transcript, &edit.word_edits, &cfg).unwrap();
        build_scene(SceneInput {
            transcript: &transcript,
            plan: &plan,
            edit: &edit,
            clip: &ClipInfo {
                duration: LENGTH,
                display_width: Px::new(1080),
                display_height: Px::new(1920),
                rotation: Rotation::R0,
                orientation: Orientation::Portrait,
                is_vfr: false,
                video_codec_string: "avc1.640028".to_owned(),
                audio_codec_string: "mp4a.40.2".to_owned(),
                audio_sample_rate: Hz::new(48_000),
                audio_channels: 2,
            },
            profile: &ExportProfile {
                kind: ProfileKind::Preview,
                width: Px::new(540),
                height: Px::new(960),
                watermark: false,
                video_bitrate: BitsPerSec::new(4_000_000),
                audio_bitrate: BitsPerSec::new(128_000),
            },
            time_map: &TimeMap::identity(LENGTH),
            theme: &Theme::default_for(StyleId::Clean),
            fonts: &FontSet::embedded(),
        })
        .unwrap()
    }

    /// The rows of `edit`, read as `set_scene` reads them, on their scene.
    fn layers(edit: &Value) -> (Scene, SceneLayers) {
        let input = json!({ "edit": edit, "transcript": transcript() });
        let rows = serde_json::from_value(input.clone()).unwrap();
        let spoken: WordsInput = serde_json::from_value(input).unwrap();
        let scene = scene(edit);
        let layers = GivenLayers::new(rows, spoken.transcript.words).on(&scene);
        (scene, layers)
    }

    #[test]
    fn a_b_roll_in_the_page_s_edit_comes_out_of_the_report() {
        let rows = json!([row('a', (20, 25), "cover"), row('b', (21, 23), "cover")]);
        let (scene, layers) = layers(&edit(rows));
        let report = serde_json::to_value(report_of(&scene, &layers)).unwrap();
        assert_eq!(
            report,
            json!({
                "placed": [{
                    "id": "aaaaaaaaaaaaaaaa", "span": { "start": 9_920, "end": 12_400 },
                    "fit": "cover", "by": "person",
                }],
                "refused": [{ "id": "bbbbbbbbbbbbbbbb", "why": "too_many" }],
                "ai_most": 2,
            })
        );
        // What the worker is told: the clip's own time, from where it starts.
        let shown = serde_json::to_value(layers.at(OutMs::new(10_920))).unwrap();
        assert_eq!(
            (&shown["at"], &shown["id"]),
            (&json!(2_500), &json!("aaaaaaaaaaaaaaaa"))
        );
        assert_eq!(
            serde_json::to_value(layers.at(OutMs::new(13_000))).unwrap(),
            Value::Null
        );
        assert!(!has_fill(&layers));
    }

    #[test]
    fn an_edit_s_rows_change_no_frame_and_no_cue_of_the_scene_itself() {
        let (with, placed) = layers(&edit(json!([row('a', (20, 25), "whole")])));
        assert!(has_fill(&placed));
        let without = scene(&serde_json::to_value(EditState::default()).unwrap());
        assert_eq!(with.sound_cues(), without.sound_cues());
        for t in (0..LENGTH.get()).step_by(100).map(OutMs::new) {
            assert_eq!(with.frame_at(t), without.frame_at(t), "{t:?}");
            assert_eq!(SceneLayers::none().broll_list(&without, t), None);
        }
    }

    #[test]
    fn rows_that_cannot_be_read_are_refused_by_the_reader_and_none_reads_as_empty() {
        let read = |edit: Value| serde_json::from_value::<RowsInput>(json!({ "edit": edit }));
        assert!(read(edit(json!([row('G', (20, 25), "cover")]))).is_err());
        assert!(read(json!({})).unwrap().edit.broll.is_empty());
        // P409: `join_zoom` is absent before V6.8 and while false.
        assert!(!read(json!({})).unwrap().edit.join_zoom);
        assert!(read(json!({ "join_zoom": true })).unwrap().edit.join_zoom);
    }

    #[test]
    fn the_room_is_a_span_or_a_reason() {
        let (scene, layers) = layers(&edit(json!([row('a', (20, 25), "cover")])));
        let room = |start: u32, end: u32| {
            let at = serde_json::from_value(json!({ "kind": "words", "start": start, "end": end }));
            let room = layers.room(&scene, &transcript().words, at.unwrap());
            serde_json::to_value(room.map_or_else(Room::Refused, Room::Span)).unwrap()
        };
        assert_eq!(
            room(40, 44),
            json!({ "span": { "start": 19_920, "end": 21_900 } })
        );
        assert_eq!(room(21, 23), json!({ "refused": "too_many" }));
    }

    /// A phone's clip: HEVC, HDR, stored on its side, with no sound track.
    #[test]
    fn a_silent_turned_hdr_clip_is_described_as_it_is_shown() {
        let mut file = ProbeInfo {
            container: ContainerKind::Mov,
            file_size: Bytes::new(1_000),
            duration: DurMs::new(6_000),
            video_tracks: 1,
            audio_tracks: 0,
            video: Some(VideoTrackInfo {
                codec: VideoCodec::Hevc,
                codec_string: "hvc1".to_owned(),
                coded_width: Px::new(1920),
                coded_height: Px::new(1080),
                rotation: Rotation::R90,
                avg_fps: FpsMilli::new(30_000),
                max_fps: FpsMilli::new(30_000),
                is_vfr: false,
                frame_count: 180,
            }),
            audio: None,
        };
        let detail = VideoDetail {
            is_hdr: true,
            hevc_codec_string: Some("hvc1.2.4.L150.90".to_owned()),
        };
        assert_eq!(
            serde_json::to_value(detail_of(&file, &detail)).unwrap(),
            json!({
                "video_codec_string": "hvc1.2.4.L150.90", "width": 1080, "height": 1920,
                "rotation": "r90", "duration": 6_000, "avg_fps": 30_000, "is_hdr": true,
            })
        );
        file.video = None;
        assert_eq!(detail_of(&file, &detail), None);
    }
}

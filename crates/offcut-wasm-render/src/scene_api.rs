//! The scene of a session (TS §19.6, §40.8): the rules plan of the detected
//! events, and the scene built from the transcript, a plan the binding
//! validates, the user's choices and the time map, summed up for the page. A
//! second `#[wasm_bindgen] impl RenderSession` block; JavaScript sees one
//! class. Moved from `session.rs` (v4implementation D-150, §11.1).

use std::collections::BTreeMap;
use std::collections::BTreeSet;

use offcut_plan::{Dropped, PlanConfig, RejectReason, from_rules, validate};
// The scene crate, through the renderer: this crate does not depend on it (D-61).
use offcut_render::scene::safe_area::{CANVAS_HEIGHT, CANVAS_WIDTH};
use offcut_render::scene::{Hit, Rect, Rgba, Scene, SceneInput, brand};
// V6.2 (P209, DC-16): the video mirror.
use offcut_render::scene::{CropRect, DrawCmd, VideoSlot};
use offcut_types::Enhance;
// V6.6b (D-673): the look of the edit.
use offcut_types::Look;
// V6.7 (D-748): the sound of the edit.
use offcut_types::Sound;
// V6.3 (D-541): the cut restores of the edit.
use offcut_types::CutKey;
// V6.3 (DC-5, P223): the cuts the map applied, and the check of its length.
use offcut_plan::timemap::AppliedCut;
// V6.6b (P315, D-686): a map that ends in the end card's hold.
use offcut_types::Segment;
use offcut_types::{
    CaptionPlacement, ClipInfo, CropOffset, DetectedEvent, EditPlan, EditState, ErrorCode, EventId,
    ExportProfile, OutMs, SrcPos, StyleId, TimeMap, Transcript, WordRange,
};
// V6.5 (P277, D-633): the path `set_scene` may be given.
use offcut_types::{FrameKey, FrameLayout, FramePath};
use serde::{Deserialize, Serialize};
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::session::{RenderSession, scene_error_name};
use crate::{failure, from_js, to_js, to_plain, word_edits};

/// The user's choices as JavaScript holds them: the keys of `word_edits` are
/// strings there. A record V3 stored has no `caption_position` and no
/// `highlight_numbers`: they take `EditState`'s defaults (D-169, D-171).
#[derive(Deserialize)]
struct EditInput {
    word_edits: BTreeMap<String, String>,
    event_overrides: BTreeMap<EventId, bool>,
    style: StyleId,
    crop_offset: CropOffset,
    #[serde(default = "CaptionPlacement::bottom")]
    caption_position: CaptionPlacement,
    #[serde(default = "crate::layers_api::highlighted")]
    highlight_numbers: bool,
    /// V6.2 (D-485): absent in every record before V6.2 and in every `v5()` one.
    #[serde(default = "Enhance::v5")]
    enhance: Enhance,
    /// V6.3 (D-541): absent in every record before V6.3 and while empty.
    #[serde(default)]
    cut_restores: BTreeSet<CutKey>,
    /// V6.3 (D-541): absent in every record before V6.3 and while `false`.
    #[serde(default)]
    filler_cuts: bool,
    /// V6.4 (D-587): absent in every record before V6.4 and while empty.
    #[serde(default)]
    part_removals: BTreeSet<u32>,
    /// V6.6b (D-673): absent in every record before V6.6b and while `none()`.
    #[serde(default = "Look::none")]
    look: Look,
    /// V6.7 (D-748, D-769): absent in every record before V6.7 and while `none()`.
    #[serde(default = "Sound::none")]
    sound: Sound,
}

/// What `set_scene` takes: everything but the clip, which the session has.
#[derive(Deserialize)]
struct SceneInputValue {
    transcript: Transcript,
    plan: EditPlan,
    edit: EditInput,
    profile: ExportProfile,
    #[serde(rename = "timeMap")]
    time_map: TimeMap,
    /// V6.3 (P223): what `offcut-plan::timemap::build` applied to make
    /// `time_map`; none for the identity map.
    #[serde(default, rename = "appliedCuts")]
    applied_cuts: Vec<AppliedCut>,
    /// V6.6b (D-691): the catalog the plan is validated against; absent, catalog 2.
    #[serde(default)]
    catalog: Option<u32>,
    /// V6.6b (QT23, Entry 310): whether the edit names a look (`LookGiven`), set by `set_scene`.
    #[serde(skip)]
    looked: bool,
    #[serde(skip)]
    brand: Option<crate::brand_api::Kit>, // V6.10 (D-1115): the person's brand, set by `set_scene`.
}

/// V6.6b (QT23, Entry 310): whether `set_scene`'s input names a look in its
/// edit. The page gives one only for a clip with the finished look
/// (`drawnEdit`; the preview's with its reveal off, so with the glass and the
/// bar off it reads as `Look::none()`), never for a clip of before, one
/// started as catalog 2, or any scene of a build without the flag. Read on its
/// own, as `PosterInput` is.
#[derive(Deserialize)]
struct LookGiven {
    edit: LookMember,
}

#[derive(Deserialize)]
struct LookMember {
    #[serde(default)]
    look: Option<Look>,
}

/// V6.6b (Entry 305): what `scene_of` reads of its input once the plan is validated, the
/// transcript as the captions show it.
struct YearsShown<'a> {
    transcript: std::borrow::Cow<'a, Transcript>,
    profile: ExportProfile,
    /// Borrowed: `validate` above holds the map until the scene is built.
    time_map: std::borrow::Cow<'a, TimeMap>,
    applied_cuts: Vec<AppliedCut>,
}

/// V6.5 (v6.5implementation D-633, DC-9): the one member `set_scene` reads
/// beside `SceneInputValue`'s: the keys of the clip's stored `FramePath`.
/// Absent, there is no path.
#[derive(Deserialize)]
struct FrameInput {
    #[serde(default)]
    frame: Vec<FrameKey>,
}

impl FrameInput {
    /// The path of the keys; none when they break any of its bounds
    /// (`FramePath::from_stored`).
    fn path(self) -> FramePath {
        FramePath::from_stored(self.frame)
    }
}

/// V6.5 (P288c): read beside `SceneInputValue`'s like `FrameInput`: `true`
/// when the scene is set for a short's poster (`drawPoster`). Absent, or
/// not a boolean, it is not.
#[derive(Deserialize)]
struct PosterInput {
    #[serde(default)]
    poster: bool,
}

/// A chunk of the captions as the transcript editor reads it (D-182):
/// `{ start, end, at }`, its transcript words and the program time it is
/// shown from.
#[derive(Debug, PartialEq, Serialize)]
struct ChunkValue {
    start: u32,
    end: u32,
    at: u32,
}

/// What `set_scene` answers: the plan's items and fields it left out, and
/// why, and the chunks of the captions (`Scene::chunk_ranges`).
#[derive(Serialize)]
struct SceneReport {
    dropped: Vec<Dropped>,
    chunks: Vec<ChunkValue>,
}

/// V6.2 (P211a, D-504): `set_scene`'s answer, `SceneReport` and the ids of
/// the plan's items the validation kept, so the visuals list shows what the
/// scene can draw and nothing it left out.
#[derive(Serialize)]
struct KeptReport {
    #[serde(flatten)]
    report: SceneReport,
    kept: Vec<EventId>,
}

fn chunks_of(scene: &Scene) -> Vec<ChunkValue> {
    let chunk = |(range, at): (WordRange, OutMs)| ChunkValue {
        start: range.start.get(),
        end: range.end.get(),
        at: at.get(),
    };
    scene.chunk_ranges().into_iter().map(chunk).collect()
}

/// Where the main video's source is, as JavaScript reads it:
/// `{ at: number }` or `{ held: number }`.
#[derive(Serialize)]
#[serde(rename_all = "snake_case")]
enum SourcePos {
    At(u32),
    Held(u32),
}

/// A box of the canvas, as fractions of its width and height.
#[derive(Debug, PartialEq, Serialize)]
struct CanvasBox {
    x: f32,
    y: f32,
    w: f32,
    h: f32,
}

impl CanvasBox {
    fn of(r: Rect) -> Self {
        Self {
            x: r.x / CANVAS_WIDTH,
            y: r.y / CANVAS_HEIGHT,
            w: r.w / CANVAS_WIDTH,
            h: r.h / CANVAS_HEIGHT,
        }
    }
}

/// What a point of the canvas is on, as JavaScript reads it (D-174):
/// `{ kind: "word", word: number, rect }`, `{ kind: "captions", rect }` or
/// `{ kind: "video" }`. `rect` is the word's glyph box or the caption
/// block, which the page outlines and drags (D-183).
/// V6.5 (v6.5implementation D-640): `{ kind: "picture" }` for the picture
/// and the fill of a frame shown whole or split: it has no crop to drag.
#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
enum HitValue {
    Word { word: u32, rect: CanvasBox },
    Captions { rect: CanvasBox },
    Picture,
    Video,
}

/// What the point `(x, y)` is on at `t_out_ms`, `x` and `y` fractions of the
/// canvas's width and height. `None` outside the canvas.
fn hit_of(scene: &Scene, t_out_ms: u32, x: f32, y: f32) -> Option<HitValue> {
    let at = OutMs::new(t_out_ms);
    // V6.5 (D-637, D-640): a frame shown whole or split. Its caption block
    // is the one on screen, and what is not a caption is the picture.
    if scene.stage_at(at).is_some() {
        return Some(match scene.hit(at, x * CANVAS_WIDTH, y * CANVAS_HEIGHT)? {
            Hit::Word(word) => HitValue::Word {
                word: word.get(),
                rect: CanvasBox::of(scene.word_box(at, word)?),
            },
            Hit::Captions => HitValue::Captions {
                rect: CanvasBox::of(scene.caption_block_at(at)),
            },
            Hit::Video => HitValue::Picture,
        });
    }
    Some(match scene.hit(at, x * CANVAS_WIDTH, y * CANVAS_HEIGHT)? {
        Hit::Word(word) => HitValue::Word {
            word: word.get(),
            rect: CanvasBox::of(scene.word_box(at, word)?),
        },
        Hit::Captions => HitValue::Captions {
            rect: CanvasBox::of(scene.caption_block()),
        },
        Hit::Video => HitValue::Video,
    })
}

/// The caption shown at a time as it is drawn, for the tests of development
/// builds (D-155): its words joined by spaces, and each word's fill as
/// `#rrggbbaa`.
#[derive(Debug, PartialEq, Serialize)]
struct CaptionMirror {
    text: String,
    colors: Vec<String>,
}

/// V6.2 (P209, DC-16): what the main video shows at a time, for development
/// and test builds: `src`, the part of the source the frame shows, and
/// `crop`, the clip's crop, which `src` equals with motion off.
#[derive(Debug, PartialEq, Serialize)]
struct VideoMirror {
    src: CropRect,
    crop: CropRect,
}

fn video_mirror_of(scene: &Scene, t_out_ms: u32) -> Option<VideoMirror> {
    let list = scene.frame_at(OutMs::new(t_out_ms));
    list.cmds.iter().find_map(|cmd| {
        if let DrawCmd::Video {
            slot: VideoSlot::Main,
            src,
            ..
        } = cmd
        {
            Some(VideoMirror {
                src: *src,
                crop: scene.video_crop(),
            })
        } else {
            None
        }
    })
}

fn mirror_of(scene: &Scene, t_out_ms: u32) -> Option<CaptionMirror> {
    let words = scene.caption_words(OutMs::new(t_out_ms));
    if words.is_empty() {
        return None;
    }
    let hex = |c: Rgba| format!("#{:02x}{:02x}{:02x}{:02x}", c.r, c.g, c.b, c.a);
    Some(CaptionMirror {
        text: words
            .iter()
            .map(|(text, _)| text.as_str())
            .collect::<Vec<_>>()
            .join(" "),
        colors: words.iter().map(|(_, fill)| hex(*fill)).collect(),
    })
}

/// The plan of the detector's events: the plan the page holds and hands back
/// to `set_scene` (D-124). `transcript` is a `Transcript`, `events` the
/// `DetectedEvent[]` of `detect` or `redetect_sentence`.
#[wasm_bindgen]
pub fn rules_plan(transcript: JsValue, events: JsValue) -> Result<JsValue, JsValue> {
    let transcript: Transcript = from_js(transcript, "Transcript")?;
    let events: Vec<DetectedEvent> = from_js(events, "DetectedEvent")?;
    to_js(&from_rules(&events, &transcript))
}

/// What `validate_plan` takes (V6.2, v6.2implementation §8.1): the
/// transcript, a plan and the user's word edits, keyed by strings as
/// JavaScript holds them.
#[derive(Deserialize)]
struct PlanCheckInput {
    transcript: Transcript,
    plan: EditPlan,
    #[serde(rename = "wordEdits")]
    word_edits: BTreeMap<String, String>,
    /// V6.6b (D-691): the catalog the plan is validated against; absent, catalog 2.
    #[serde(default)]
    catalog: Option<u32>,
}

/// What `validate_plan` answers: how many items the plan keeps and what it
/// left out, `{ kept, dropped, extras }`, or why it was refused whole, `{ refused }`.
#[derive(Debug, PartialEq, Serialize)]
#[serde(untagged)]
enum PlanCheck {
    Valid {
        kept: u32,
        dropped: Vec<Dropped>,
        extras: ExtrasValue,
    },
    Refused {
        refused: &'static str,
    },
}

/// V6.2 (P194, D-454): the text extras that passed, for the text extras
/// panel: "the panel shows only what passed". `ValidExtras` as JavaScript reads it.
#[derive(Debug, Default, PartialEq, Serialize)]
struct ExtrasValue {
    hook: Option<String>,
    post_caption: Option<String>,
    hashtags: Vec<String>,
}

/// `validate` alone, without a scene: what `set_scene` would keep of `input`'s
/// plan. `Err` is a detail of `E_INTERNAL`: the page built every part.
fn check_plan(input: PlanCheckInput) -> Result<PlanCheck, &'static str> {
    let edits = word_edits(input.word_edits).ok_or("PlanCheckInput")?;
    // V6.6b (P295, D-691): `validate` below is `validate` at the input's catalog: a stored
    // plan stamped 4 is read, and the config is read at that catalog. Absent: catalog 2.
    let validate = crate::look_api::validate_at(input.catalog, validate);
    match validate(
        input.plan,
        &input.transcript,
        &edits,
        &PlanConfig::default(),
    ) {
        Ok((plan, dropped)) => {
            let kept = u32::try_from(plan.items().len()).map_err(|_| "PlanCheckInput")?;
            let valid = plan.extras();
            let extras = ExtrasValue {
                hook: valid.hook.clone(),
                post_caption: valid.post_caption.clone(),
                hashtags: valid.hashtags.clone(),
            };
            Ok(PlanCheck::Valid {
                kept,
                dropped,
                extras,
            })
        }
        Err(rejected) => Ok(PlanCheck::Refused {
            refused: reject_name(rejected.reason),
        }),
    }
}

/// V6.2 (v6.2implementation D-467, §8.1): what the plan validation would keep
/// of a model's plan, before the page chooses it over the rules plan. The
/// session and its scene are not touched. `input` is
/// `{ transcript, plan, wordEdits }`; the answer `{ kept, dropped }` or
/// `{ refused: "PlanFormat" | "PlanCatalog" }`.
#[wasm_bindgen]
pub fn validate_plan(input: JsValue) -> Result<JsValue, JsValue> {
    let input: PlanCheckInput = from_js(input, "PlanCheckInput")?;
    let check = check_plan(input).map_err(|detail| failure(ErrorCode::Internal, detail))?;
    to_js(&check)
}

/// The variant's name: the `detail` of a refused plan.
fn reject_name(reason: RejectReason) -> &'static str {
    match reason {
        RejectReason::Format => "PlanFormat",
        RejectReason::Catalog => "PlanCatalog",
    }
}

/// The scene of `input` on `clip`, and what its plan left out. Every failure
/// is `E_INTERNAL`, with the detail returned here: the page built every part
/// of the input.
fn scene_of(
    input: SceneInputValue,
    clip: &ClipInfo,
) -> Result<(Scene, Vec<Dropped>), &'static str> {
    let word_edits = word_edits(input.edit.word_edits).ok_or("SceneInput")?;
    // V6.3 (DC-5, founder B3-Q13): a map is refused only when its length is
    // not the program audio's, the clip less what its applied cuts removed.
    if !program_length_agrees(&input.time_map, &input.applied_cuts, clip) {
        return Err("TimeMapDuration");
    }
    let edit = EditState {
        word_edits,
        event_overrides: input.edit.event_overrides,
        style: input.edit.style,
        crop_offset: input.edit.crop_offset,
        caption_position: input.edit.caption_position,
        highlight_numbers: input.edit.highlight_numbers,
        enhance: input.edit.enhance,
        cut_restores: input.edit.cut_restores,
        filler_cuts: input.edit.filler_cuts,
        part_removals: input.edit.part_removals,
        look: input.edit.look,
        sound: input.edit.sound,
        ..EditState::default()
    };
    // V6.6b (P295, D-691): `validate` below is `validate` at the input's catalog: a stored
    // plan stamped 4 is read, and the config is read at that catalog. Absent: catalog 2.
    // V6.6b (P321f, D-711 as run): then the text moment's rule on the scene's map.
    let validate = crate::look_api::validate_on_map_at(input.catalog, validate, &input.time_map);
    let (plan, dropped) = validate(
        input.plan,
        &input.transcript,
        &edit.word_edits,
        &PlanConfig::default(),
    )
    .map_err(|rejected| reject_name(rejected.reason))?;
    // V6.7 part T (P359, F8b): under a look, a plan of the rules shows the hook the page gave it
    // (the short's title); every other plan, and every scene without a look, as validated.
    let plan = if input.looked {
        plan.with_rules_hook(&input.transcript)
    } else {
        plan
    };
    let (theme, fonts) = crate::brand_api::dress(&input.brand, &edit, &plan, &input.transcript);
    // V6.6b (Entry 305, known issue 5): at catalog 4 (the flag), a year in the captions is shown
    // as one ("1947"); without it, the transcript as it is. Validation above read it as it is.
    // QT23 (Entry 310): and only for an edit that names a look: a clip of before, or one started
    // as catalog 2, is drawn as V6.5.1 draws it on a build with the flag too (§15.1 (3)).
    let shown_at = input.catalog.filter(|_| input.looked);
    let input = YearsShown {
        transcript: crate::look_api::years_for_look(&input.transcript, shown_at),
        profile: input.profile,
        time_map: std::borrow::Cow::Borrowed(&input.time_map),
        applied_cuts: input.applied_cuts,
    };
    let scene = brand::build(SceneInput {
        transcript: &input.transcript,
        plan: &plan,
        edit: &edit,
        clip,
        profile: &input.profile,
        time_map: &input.time_map,
        theme: &theme,
        fonts: &fonts,
    })
    .map_err(scene_error_name)?;
    let scene = scene.with_applied_cuts(&input.applied_cuts);
    // V6.6b (P303, D-673): the edit's look; a scene with no card is not changed by it.
    let scene = scene.with_look(edit.look);
    Ok((scene, dropped))
}

/// V6.6b (P312, D-674, D-682): `scene` as `set_scene` keeps it: opening with the reveal when the
/// edit's look asks for it and Motion is on. A scene set for a poster never does: a poster is a
/// picture of the short, not a frame of its opening.
fn opening(scene: Scene, (look, motion): (Look, bool), poster: bool) -> Scene {
    scene.with_reveal(look, motion && !poster)
}

/// V6.3 (DC-5, founder B3-Q13): whether `map` lasts as long as the program
/// audio `offcut-dsp::assemble_cuts` makes for these cuts: `clip.duration`
/// less the union of the applied cuts' removed spans (`build` merges spans
/// that touch and reports each cut's own, so two may overlap; P224). The
/// identity map with no cut is V4's input and always agrees.
fn program_length_agrees(map: &TimeMap, applied: &[AppliedCut], clip: &ClipInfo) -> bool {
    // V6.6b (P315, D-686): a map that ends in the end card's hold is the clip
    // less what was removed, plus the hold.
    if let Some(Segment::Hold { dur, .. }) = map.segments().last() {
        return held_length_agrees(map, dur.get(), applied, clip);
    }
    if map.is_identity() && applied.is_empty() {
        return true;
    }
    let mut spans: Vec<(u32, u32)> = applied
        .iter()
        .map(|cut| (cut.removed.start.get(), cut.removed.end.get()))
        .collect();
    spans.sort_unstable();
    let (mut removed, mut until) = (0u64, 0u32);
    for (start, end) in spans {
        let from = start.max(until);
        removed += u64::from(end.saturating_sub(from));
        until = until.max(end);
    }
    let program = u64::from(clip.duration.get()).checked_sub(removed);
    program == Some(u64::from(map.out_duration().get()))
}

/// V6.6b (P315, D-686): `program_length_agrees` for a map whose last
/// segment is a hold of `hold` ms: the clip less what `applied` removed, plus
/// the hold, is the map's length; one hold only (any other is counted in the
/// map and not here, so it disagrees).
fn held_length_agrees(map: &TimeMap, hold: u32, applied: &[AppliedCut], clip: &ClipInfo) -> bool {
    let mut spans: Vec<(u32, u32)> = applied
        .iter()
        .map(|cut| (cut.removed.start.get(), cut.removed.end.get()))
        .collect();
    spans.sort_unstable();
    let (mut removed, mut until) = (0u64, 0u32);
    for (start, end) in spans {
        let from = start.max(until);
        removed += u64::from(end.saturating_sub(from));
        until = until.max(end);
    }
    let played = u64::from(clip.duration.get()).checked_sub(removed);
    played.map(|played| played + u64::from(hold)) == Some(u64::from(map.out_duration().get()))
}

/// V6.3 (P224): the detail of a refused plan, for `cuts_api.rs`' entries.
pub(crate) fn refused_name(reason: RejectReason) -> &'static str {
    reject_name(reason)
}

/// V6.2 (P211a, D-504): the ids of `input`'s plan items that its validation
/// keeps, validated as `scene_of` validates them; none when the plan or the
/// edits are refused (`scene_of` then fails too).
fn kept_ids(input: SceneInputValue) -> Vec<EventId> {
    let Some(edits) = word_edits(input.edit.word_edits) else {
        return Vec::new();
    };
    // V6.6b (P295, D-691): `validate` below is `validate` at the input's catalog: a stored
    // plan stamped 4 is read, and the config is read at that catalog. Absent: catalog 2.
    // V6.6b (P321f, D-711 as run): then the text moment's rule on the scene's map.
    let validate = crate::look_api::validate_on_map_at(input.catalog, validate, &input.time_map);
    validate(
        input.plan,
        &input.transcript,
        &edits,
        &PlanConfig::default(),
    )
    .map(|(plan, _)| plan.items().iter().map(|item| item.id).collect())
    .unwrap_or_default()
}

#[wasm_bindgen]
impl RenderSession {
    /// `input` is `{ transcript, plan, edit, profile, timeMap }`; the clip is
    /// the one the session was opened with. Validates the plan against the
    /// transcript as edited, builds the scene and keeps it in place of the
    /// one before, and answers `{ dropped }`. The renderer is not touched.
    /// V6.3 (P223, DC-5): the input also has `appliedCuts`, empty when absent.
    pub fn set_scene(&mut self, input: JsValue) -> Result<JsValue, JsValue> {
        // V6.2 (P211a, D-504): the input is read twice, so `scene_of` stays as it was.
        let kept = kept_ids(from_js(input.clone(), "SceneInput")?);
        // V6.5 (P277, D-633): `frame`, the keys of the clip's path, read on
        // their own; keys that cannot be read are no path, never a failure.
        let frame = serde_wasm_bindgen::from_value::<FrameInput>(input.clone())
            .map_or_else(|_| FramePath::none(), FrameInput::path);
        self.poster = serde_wasm_bindgen::from_value::<PosterInput>(input.clone())
            .is_ok_and(|input| input.poster);
        // V6.6b (QT23): whether the edit names a look, read on its own.
        let looked = serde_wasm_bindgen::from_value::<LookGiven>(input.clone())
            .is_ok_and(|given| given.edit.look.is_some());
        // V6.7 part T (P361, F3): under a look, the cut above the source's burnt-in subtitles (QT11: kept with its scene, below).
        let text_top = serde_wasm_bindgen::from_value::<crate::text_crop::TextInput>(input.clone())
            .ok()
            .and_then(|text| text.cut(looked));
        let layers = crate::layers_api::GivenLayers::of(&input); // V6.8 (D-845): the B-rolls, read on their own.
        let brand = crate::behind_api::given(&input, &mut self.logo, &mut self.behind);
        let mut input: SceneInputValue = from_js(input, "SceneInput")?;
        (input.looked, input.brand) = (looked, brand);
        let offset = input.edit.crop_offset;
        // V6.6b (P302, D-680): glass is what makes a scene draw a frost.
        let glass = input.edit.look.glass;
        // V6.6b (P312, D-674, D-682): the opening reveal, when the look asks for it under Motion.
        let (look, motion) = (input.edit.look, input.edit.enhance.motion);
        let (scene, dropped) =
            scene_of(input, &self.clip).map_err(|detail| failure(ErrorCode::Internal, detail))?;
        // V6.3 (P224, D-552, TS §44.3): the `Assembly`'s joins are the
        // scene's join points; none for `Assembly::whole`.
        let scene = scene.with_join_points(&self.assembly.joins());
        // V6.5 (P277, DC-9): the crop follows the path; with none, the scene is the one above.
        let scene = scene.with_frame_path(&frame, &self.clip, offset);
        // V6.5 (P288): only a path with a shot shown whole or split draws a fill.
        self.layered = frame
            .keys()
            .iter()
            .any(|key| !matches!(key.layout, FrameLayout::Single));
        let scene = opening(scene, (look, motion), self.poster);
        // V6.7 part T (P359, F8b): under a look, the hook title clear of the face over its time.
        let scene = scene.with_hook_off_eyes(look);
        // V6.7 part T (P359b, F8b): and on its dark panel.
        let scene = crate::behind_api::titled(scene, look, &mut self.behind, &self.clip, text_top);
        self.frosted = glass && scene.frosted();
        // V6.6b (P312): the reveal's first frames hold a frost of the whole canvas.
        self.frosted |= scene.reveals();
        // V6.6b (P323, D-684): a shape frame's video is masked; none where the device has no mask.
        let scene = self.maskable(scene);
        let chunks = chunks_of(&scene);
        self.scene = Some(scene);
        self.text_top = text_top;
        self.keep_layers(layers);
        let report = SceneReport { dropped, chunks };
        to_js(&KeptReport { report, kept })
    }

    /// Where the main video's source is at the program time `t_out_ms`;
    /// `null` before a scene is set.
    pub fn source_at(&self, t_out_ms: u32) -> JsValue {
        let at = self
            .scene
            .as_ref()
            .map(|scene| match scene.source_at(OutMs::new(t_out_ms)) {
                SrcPos::At(t) => SourcePos::At(t.get()),
                SrcPos::Held(t) => SourcePos::Held(t.get()),
            });
        // One number in one field always serializes.
        at.and_then(|at| to_plain(&at).ok())
            .unwrap_or(JsValue::NULL)
    }

    /// What the point `(x, y)` of the canvas is on at the program time
    /// `t_out_ms` (D-174), `x` and `y` fractions of its width and height:
    /// `{ kind: "word", word, rect }`, `{ kind: "captions", rect }`,
    /// `{ kind: "video" }`; `null` outside the canvas or before a scene is
    /// set. The worker's `hitTest`.
    pub fn hit(&self, t_out_ms: u32, x: f32, y: f32) -> JsValue {
        let hit = self
            .scene
            .as_ref()
            .and_then(|scene| hit_of(scene, t_out_ms, x, y));
        // A tag, a number and four more always serialize.
        hit.and_then(|hit| to_plain(&hit).ok())
            .unwrap_or(JsValue::NULL)
    }

    /// `{ text, colors }` of the caption shown at `t_out_ms`; `null` when
    /// none is shown or before a scene is set. Only development and test
    /// builds of the page ask (D-155).
    pub fn caption_mirror(&self, t_out_ms: u32) -> JsValue {
        let mirror = self
            .scene
            .as_ref()
            .and_then(|scene| mirror_of(scene, t_out_ms));
        // A string and a list of strings always serialize.
        mirror
            .and_then(|mirror| to_plain(&mirror).ok())
            .unwrap_or(JsValue::NULL)
    }

    /// V6.2 (P209, DC-16): `{ src, crop }` of the main video at `t_out_ms`
    /// (`src` equals `crop` with motion off); `null` before a scene is set.
    /// Only development and test builds of the page ask (D-155).
    pub fn video_mirror(&self, t_out_ms: u32) -> JsValue {
        let mirror = self
            .scene
            .as_ref()
            .and_then(|scene| video_mirror_of(scene, t_out_ms));
        // Two plain rectangles always serialize.
        mirror
            .and_then(|mirror| to_plain(&mirror).ok())
            .unwrap_or(JsValue::NULL)
    }

    /// The `ChangeSummary` of the scene; `null` before a scene is set.
    pub fn summary(&self) -> JsValue {
        let summary = self.scene.as_ref().map(Scene::summary);
        // Three plain fields always serialize.
        summary
            .and_then(|summary| to_plain(&summary).ok())
            .unwrap_or(JsValue::NULL)
    }
}

#[cfg(test)]
mod tests {
    use offcut_types::{BitsPerSec, DurMs, Hz, Orientation, ProfileKind, Px, Rotation};
    use serde_json::{Value, json};
    // V6.3 (P223): the cut map's source positions.
    use offcut_types::TimeMs;

    use super::*;

    fn clip() -> ClipInfo {
        ClipInfo {
            duration: DurMs::new(10_000),
            display_width: Px::new(1080),
            display_height: Px::new(1920),
            rotation: Rotation::R0,
            orientation: Orientation::Portrait,
            is_vfr: false,
            video_codec_string: "avc1.640028".to_owned(),
            audio_codec_string: "mp4a.40.2".to_owned(),
            audio_sample_rate: Hz::new(48_000),
            audio_channels: 2,
        }
    }

    /// The input the page sends, as JSON, with `change` made to it.
    fn input(change: impl FnOnce(&mut Value)) -> SceneInputValue {
        let profile = ExportProfile {
            kind: ProfileKind::Preview,
            width: Px::new(540),
            height: Px::new(960),
            watermark: false,
            video_bitrate: BitsPerSec::new(4_000_000),
            audio_bitrate: BitsPerSec::new(128_000),
        };
        let transcript = Transcript {
            words: Vec::new(),
            sentences: Vec::new(),
            numbers: Vec::new(),
            model_version: "test".to_owned(),
        };
        let plan = from_rules(&[], &transcript);
        let mut value = json!({
            "transcript": transcript,
            "plan": plan,
            "edit": { "word_edits": {}, "event_overrides": {}, "style": "clean", "crop_offset": 0.0 },
            "profile": profile,
            "timeMap": TimeMap::identity(DurMs::new(10_000)),
        });
        change(&mut value);
        serde_json::from_value(value).unwrap()
    }

    fn refused(input: SceneInputValue) -> &'static str {
        match scene_of(input, &clip()) {
            Ok(_) => panic!("the input was not refused"),
            Err(detail) => detail,
        }
    }

    #[test]
    fn the_rules_plan_on_the_identity_map_builds_a_scene() {
        let (scene, dropped) = scene_of(input(|_| {}), &clip()).unwrap();
        assert_eq!(dropped, []);
        assert_eq!(scene.duration(), DurMs::new(10_000));
        assert_eq!(
            scene.source_at(OutMs::new(33)),
            SrcPos::At(offcut_types::TimeMs::new(33))
        );
        let chunks = chunks_of(&scene);
        let report = serde_json::to_value(SceneReport { dropped, chunks }).unwrap();
        // No words, no chunks.
        assert_eq!(report, json!({ "dropped": [], "chunks": [] }));
        let chunk = ChunkValue {
            start: 3,
            end: 7,
            at: 1_250,
        };
        assert_eq!(
            serde_json::to_value(chunk).unwrap(),
            json!({ "start": 3, "end": 7, "at": 1_250 })
        );
        let at = serde_json::to_value(SourcePos::At(33)).unwrap();
        assert_eq!(at, json!({ "at": 33 }));
    }

    #[test]
    fn a_map_that_is_not_the_identity_and_a_plan_of_another_build_are_refused() {
        // A cut between 1 s and 2 s: V4 constructs none outside tests (D-164).
        let cut = json!({ "segments": [
            { "kind": "source", "src": { "start": 0, "end": 1_000 } },
            { "kind": "source", "src": { "start": 2_000, "end": 10_000 } },
        ] });
        // V6.3 (DC-5, founder B3-Q14): refused only when its length is not
        // the program's; with its applied cut it builds (see the test below).
        assert_eq!(refused(input(|v| v["timeMap"] = cut)), "TimeMapDuration");
        assert_eq!(
            refused(input(|v| v["plan"]["format"] = json!(2))),
            "PlanFormat"
        );
        assert_eq!(
            // V6.2 (D-449): catalog 2 is this build's; a newer one is refused.
            refused(input(|v| v["plan"]["catalog"] = json!(3))),
            "PlanCatalog"
        );
        assert_eq!(
            refused(input(|v| v["edit"]["word_edits"] = json!({ "01": "x" }))),
            "SceneInput"
        );
    }

    #[test]
    fn a_field_v4_does_not_apply_is_dropped_and_reported() {
        // V6.2 keeps a valid hook (D-454, D-440 (2)); the music cue is still not applied (D-455).
        let music = input(|v| v["plan"]["music"] = json!({ "fits": true, "energy": "calm" }));
        let (_, dropped) = scene_of(music, &clip()).unwrap();
        let report = serde_json::to_value(SceneReport {
            dropped,
            chunks: Vec::new(),
        })
        .unwrap();
        assert_eq!(
            report,
            json!({ "dropped": [{ "kind": null, "reason": "not_in_this_build" }], "chunks": [] })
        );
    }

    #[test]
    fn a_point_is_read_as_fractions_of_the_canvas_and_answered_as_a_tagged_object() {
        let (scene, _) = scene_of(input(|_| {}), &clip()).unwrap();
        // No words: the caption block's middle is the video, and no caption
        // is mirrored; off the canvas, nothing.
        assert_eq!(hit_of(&scene, 0, 0.5, 0.5), Some(HitValue::Video));
        assert_eq!(hit_of(&scene, 0, 1.01, 0.5), None);
        assert_eq!(hit_of(&scene, 0, 0.5, -0.01), None);
        assert_eq!(mirror_of(&scene, 0), None);
        let as_json = |hit: HitValue| serde_json::to_value(hit).unwrap();
        let half = || {
            CanvasBox::of(Rect {
                x: 540.0,
                y: 960.0,
                w: 540.0,
                h: 960.0,
            })
        };
        assert_eq!(
            as_json(HitValue::Word {
                word: 7,
                rect: half()
            }),
            json!({ "kind": "word", "word": 7, "rect": { "x": 0.5, "y": 0.5, "w": 0.5, "h": 0.5 } })
        );
        assert_eq!(
            as_json(HitValue::Captions { rect: half() }),
            json!({ "kind": "captions", "rect": { "x": 0.5, "y": 0.5, "w": 0.5, "h": 0.5 } })
        );
        assert_eq!(as_json(HitValue::Video), json!({ "kind": "video" }));
        let mirror = CaptionMirror {
            text: "WE MADE IT".to_owned(),
            colors: vec!["#ffffffff".to_owned()],
        };
        assert_eq!(
            serde_json::to_value(mirror).unwrap(),
            json!({ "text": "WE MADE IT", "colors": ["#ffffffff"] })
        );
    }

    /// "We grew ten times." as a transcript of four timed words, one sentence.
    fn four_words() -> Transcript {
        serde_json::from_value(json!({
            "words": [
                { "text": "We", "start_ms": 500, "end_ms": 800, "confidence": 1.0 },
                { "text": "grew", "start_ms": 900, "end_ms": 1_200, "confidence": 1.0 },
                { "text": "ten", "start_ms": 1_300, "end_ms": 1_600, "confidence": 1.0 },
                { "text": "times.", "start_ms": 1_700, "end_ms": 2_000, "confidence": 1.0 },
            ],
            "sentences": [{ "words": { "start": 0, "end": 4 }, "start_ms": 500, "end_ms": 2_000 }],
            "numbers": [],
            "model_version": "test",
        }))
        .unwrap()
    }

    /// A model's plan of emphasis items, one on each word given.
    fn model_plan(words: &[u32]) -> EditPlan {
        use offcut_types::{
            EmphasisSize, EventKind, ItemParams, PlanItem, PlanSource, Treatment, WordIdx,
        };
        let mut plan = from_rules(&[], &four_words());
        plan.source = PlanSource::Model {
            provider: "deepseek".to_owned(),
            model: "test".to_owned(),
        };
        plan.items = (1u64..)
            .zip(words)
            .map(|(id, &word)| PlanItem {
                id: EventId::new(id),
                kind: EventKind::Emphasis,
                anchors: WordRange {
                    start: WordIdx::new(word),
                    end: WordIdx::new(word + 1),
                },
                params: ItemParams::Emphasis {
                    word: WordIdx::new(word),
                    treatment: Treatment::Colour,
                    size: EmphasisSize::Normal,
                },
                confidence: None,
            })
            .collect();
        plan
    }

    fn check(plan: EditPlan, edits: Value) -> Result<PlanCheck, &'static str> {
        let input = json!({ "transcript": four_words(), "plan": plan, "wordEdits": edits });
        check_plan(serde_json::from_value(input).unwrap())
    }

    #[test]
    fn validate_plan_counts_the_items_kept_and_reports_the_drops_without_a_session() {
        // V6.2 (P193): one item on a word, one anchored past the last word.
        let checked = check(model_plan(&[1, 9]), json!({})).unwrap();
        let PlanCheck::Valid { kept, dropped, .. } = &checked else {
            panic!("refused: {checked:?}");
        };
        assert_eq!(*kept, 1);
        assert_eq!(dropped.len(), 1);
        assert_eq!(dropped[0].kind, Some(offcut_types::EventKind::Emphasis));
        assert_eq!(
            serde_json::to_value(&checked).unwrap(),
            json!({ "kept": 1, "dropped": [{ "kind": "emphasis", "reason": serde_json::to_value(dropped[0].reason).unwrap() }], "extras": { "hook": null, "post_caption": null, "hashtags": [] } })
        );
        // Every item dropped is still an answer: kept 0.
        let none = check(model_plan(&[9]), json!({})).unwrap();
        assert!(matches!(none, PlanCheck::Valid { kept: 0, .. }), "{none:?}");
        // The rules plan of no events keeps nothing and drops nothing.
        let rules = check(from_rules(&[], &four_words()), json!({})).unwrap();
        assert_eq!(
            serde_json::to_value(rules).unwrap(),
            json!({ "kept": 0, "dropped": [], "extras": { "hook": null, "post_caption": null, "hashtags": [] } })
        );
    }

    #[test]
    fn validate_plan_answers_a_refused_plan_and_refuses_a_bad_input() {
        let mut newer = model_plan(&[1]);
        newer.catalog = offcut_plan::CATALOG_VERSION + 1;
        assert_eq!(
            serde_json::to_value(check(newer, json!({})).unwrap()).unwrap(),
            json!({ "refused": "PlanCatalog" })
        );
        let mut other = serde_json::to_value(model_plan(&[1])).unwrap();
        other["format"] = json!(2);
        assert_eq!(
            check(serde_json::from_value(other).unwrap(), json!({})).unwrap(),
            PlanCheck::Refused {
                refused: "PlanFormat"
            }
        );
        assert_eq!(
            check(model_plan(&[1]), json!({ "01": "x" })),
            Err("PlanCheckInput")
        );
    }

    #[test]
    fn validate_plan_answers_the_text_extras_that_passed_and_only_those() {
        // V6.2 (P194, D-454): a valid hook and caption kept, a bad hashtag left out.
        let mut plan = model_plan(&[1]);
        plan.extras.hook = Some(serde_json::from_value(json!("We grew ten times")).unwrap());
        plan.extras.post_caption = Some("How we grew, in one minute.".to_owned());
        plan.extras.hashtags = vec![
            serde_json::from_value(json!("#growth")).unwrap(),
            serde_json::from_value(json!("#not a tag")).unwrap(),
        ];
        let checked = serde_json::to_value(check(plan, json!({})).unwrap()).unwrap();
        assert_eq!(
            checked["extras"],
            json!({ "hook": "We grew ten times", "post_caption": "How we grew, in one minute.", "hashtags": ["#growth"] })
        );
        // D-440 (23), P206c: the valid hook with no hook item gains one (D-503).
        assert_eq!(checked["kept"], json!(2));
        assert_eq!(checked["dropped"].as_array().map(Vec::len), Some(1));
    }

    /// V6.2 (P209, DC-16): the video mirror. With motion off every frame's
    /// main video shows the clip's crop; with it on, the camera's drift moves
    /// `src` off the crop, and the crop answered stays the clip's.
    #[test]
    fn the_video_mirror_shows_the_crop_with_motion_off_and_the_drift_with_it_on() {
        let times = (0..10_000).step_by(250);
        let (off, _) = scene_of(input(|_| {}), &clip()).unwrap();
        let crop = off.video_crop();
        for t in times.clone() {
            let mirror = video_mirror_of(&off, t).unwrap();
            assert_eq!((mirror.src, mirror.crop), (crop, crop), "{t}");
        }
        let (on, _) = scene_of(
            input(|v| v["edit"]["enhance"] = json!({ "voice": "clean", "motion": true })),
            &clip(),
        )
        .unwrap();
        let moved = times
            .filter(|&t| video_mirror_of(&on, t).is_some_and(|m| m.src != crop && m.crop == crop))
            .count();
        assert!(moved > 0, "the drift moved no frame");
        assert_eq!(
            serde_json::to_value(video_mirror_of(&off, 0).unwrap()).unwrap()["crop"]["w"],
            json!(1080.0)
        );
    }

    #[test]
    fn set_scene_reports_the_ids_of_the_items_its_validation_keeps() {
        // V6.2 (P211a, D-504): item 1 on a word is kept, item 2 past the last word is dropped.
        let with = |plan: EditPlan| {
            input(|v| {
                v["transcript"] = json!(four_words());
                v["plan"] = json!(plan);
            })
        };
        assert_eq!(kept_ids(with(model_plan(&[1, 9]))), vec![EventId::new(1)]);
        // With a word edit: as many as `validate_plan` keeps of the same plan and edits.
        let edited = input(|v| {
            v["transcript"] = json!(four_words());
            v["plan"] = json!(model_plan(&[1, 2]));
            v["edit"]["word_edits"] = json!({ "2": "edited" });
        });
        let PlanCheck::Valid { kept, .. } =
            check(model_plan(&[1, 2]), json!({ "2": "edited" })).unwrap()
        else {
            panic!("refused");
        };
        assert_eq!(u32::try_from(kept_ids(edited).len()).unwrap(), kept);
        // A plan refused whole keeps nothing.
        let mut newer = model_plan(&[1]);
        newer.catalog = offcut_plan::CATALOG_VERSION + 1;
        assert_eq!(kept_ids(with(newer)), Vec::<EventId>::new());
        // The answer is V4's report with `kept` beside it.
        let report = KeptReport {
            report: SceneReport {
                dropped: Vec::new(),
                chunks: Vec::new(),
            },
            kept: vec![EventId::new(3)],
        };
        assert_eq!(
            serde_json::to_value(report).unwrap(),
            json!({ "dropped": [], "chunks": [], "kept": [EventId::new(3)] })
        );
    }

    // V6.3 (D-541): the edit's two cut fields reach `scene_of`.

    #[test]
    fn an_edit_without_the_cut_fields_reads_them_empty() {
        let read = input(|_| {});
        assert!(read.edit.cut_restores.is_empty());
        assert!(!read.edit.filler_cuts);
    }

    #[test]
    fn an_edit_with_restores_and_fillers_reads_them_and_builds_a_scene() {
        let read = input(|value| {
            value["edit"]["cut_restores"] = json!(["words:4", "gap:3"]);
            value["edit"]["filler_cuts"] = json!(true);
        });
        let keys: Vec<&str> = read.edit.cut_restores.iter().map(CutKey::as_str).collect();
        assert_eq!(keys, ["gap:3", "words:4"]);
        assert!(read.edit.filler_cuts);
        let (scene, dropped) = scene_of(read, &clip()).unwrap();
        assert_eq!(dropped, []);
        assert_eq!(scene.duration(), DurMs::new(10_000));
    }

    #[test]
    fn an_edit_with_a_bad_cut_key_is_refused() {
        let mut value = serde_json::to_value(json!({
            "word_edits": {}, "event_overrides": {}, "style": "clean", "crop_offset": 0.0,
            "cut_restores": ["gap:03"],
        }))
        .unwrap();
        assert!(serde_json::from_value::<EditInput>(value.clone()).is_err());
        value["cut_restores"] = json!(["gap:3"]);
        assert!(serde_json::from_value::<EditInput>(value).is_ok());
    }

    /// V6.3 (P223, DC-5): a map that removes 1-2 s and 9.5-10 s, and the
    /// applied cuts `build` reports for it.
    fn cut_input(applied: Value) -> SceneInputValue {
        input(|v| {
            v["timeMap"] = json!({ "segments": [
                { "kind": "source", "src": { "start": 0, "end": 1_000 } },
                { "kind": "source", "src": { "start": 2_000, "end": 9_500 } },
            ] });
            v["appliedCuts"] = applied;
        })
    }

    #[test]
    fn a_cut_map_whose_length_is_the_programs_builds_and_is_summed_up() {
        let applied = json!([
            { "key": "gap:3", "kind": "gap", "removed": { "start": 1_000, "end": 2_000 } },
            { "key": "trail", "kind": "trail", "removed": { "start": 9_500, "end": 10_000 } },
        ]);
        let (scene, dropped) = scene_of(cut_input(applied), &clip()).unwrap();
        assert_eq!(dropped, []);
        assert_eq!(scene.duration(), DurMs::new(8_500));
        assert_eq!(
            scene.source_at(OutMs::new(999)),
            SrcPos::At(TimeMs::new(999))
        );
        assert_eq!(
            scene.source_at(OutMs::new(1_000)),
            SrcPos::At(TimeMs::new(2_000))
        );
        let summary = serde_json::to_value(scene.summary()).unwrap();
        assert_eq!(summary["pauses_shortened"], json!(1));
        assert_eq!(summary["time_removed"], json!(1_500));
    }

    /// V6.4 (D-587): a removed part is an applied cut of kind `part`; the
    /// length check counts it, the pauses count does not, and the edit's
    /// `part_removals` is read.
    #[test]
    fn a_removed_part_counts_in_the_length_check_and_the_edit_reads_it() {
        let applied = json!([
            { "key": "part:1", "kind": "part", "removed": { "start": 1_000, "end": 2_000 } },
            { "key": "trail", "kind": "trail", "removed": { "start": 9_500, "end": 10_000 } },
        ]);
        let mut value = cut_input(applied);
        value.edit.part_removals = BTreeSet::from([1]);
        let (scene, dropped) = scene_of(value, &clip()).unwrap();
        assert_eq!(dropped, []);
        assert_eq!(scene.duration(), DurMs::new(8_500));
        let summary = serde_json::to_value(scene.summary()).unwrap();
        assert_eq!(summary.get("pauses_shortened"), None);
        assert_eq!(summary["time_removed"], json!(1_500));
        let edit: EditInput = serde_json::from_value(json!({
            "word_edits": {}, "event_overrides": {}, "style": "clean", "crop_offset": 0.0,
            "part_removals": [2, 0],
        }))
        .unwrap();
        assert_eq!(edit.part_removals, BTreeSet::from([0, 2]));
    }

    #[test]
    fn a_map_whose_length_is_not_the_programs_is_refused() {
        // One applied cut missing, one too many, and a cut on the identity map.
        let gap =
            json!({ "key": "gap:3", "kind": "gap", "removed": { "start": 1_000, "end": 2_000 } });
        assert_eq!(refused(cut_input(json!([gap.clone()]))), "TimeMapDuration");
        let extra = json!({ "key": "lead", "kind": "lead", "removed": { "start": 0, "end": 400 } });
        let trail = json!({ "key": "trail", "kind": "trail", "removed": { "start": 9_500, "end": 10_000 } });
        assert_eq!(
            refused(cut_input(json!([gap.clone(), trail, extra]))),
            "TimeMapDuration"
        );
        let identity = input(|v| v["appliedCuts"] = json!([gap]));
        assert_eq!(refused(identity), "TimeMapDuration");
        // A bad key in an applied cut is not an input.
        let bad =
            json!({ "key": "gap:03", "kind": "gap", "removed": { "start": 1_000, "end": 2_000 } });
        let value = json!({ "appliedCuts": [bad] });
        assert!(serde_json::from_value::<Vec<AppliedCut>>(value["appliedCuts"].clone()).is_err());
    }

    /// V6.6b (P315, D-686): a map that ends in the end card's hold is the
    /// clip less what was removed, plus the hold; held in the hold; a wrong
    /// count is refused as before.
    #[test]
    fn a_map_that_ends_in_a_hold_counts_the_hold_and_holds_its_frame() {
        let hold = json!({ "kind": "hold", "at": 9_499, "dur": 2_500 });
        let gap =
            json!({ "key": "gap:3", "kind": "gap", "removed": { "start": 1_000, "end": 2_000 } });
        let trail = json!({ "key": "trail", "kind": "trail", "removed": { "start": 9_500, "end": 10_000 } });
        let held = |applied: Value| {
            let mut value = cut_input(applied);
            let mut map = serde_json::to_value(&value.time_map).unwrap();
            map["segments"].as_array_mut().unwrap().push(hold.clone());
            value.time_map = serde_json::from_value(map).unwrap();
            value
        };
        let (scene, dropped) =
            scene_of(held(json!([gap.clone(), trail.clone()])), &clip()).unwrap();
        assert_eq!(dropped, []);
        assert_eq!(scene.duration(), DurMs::new(8_500 + 2_500));
        assert_eq!(
            scene.source_at(OutMs::new(8_499)),
            SrcPos::At(TimeMs::new(9_499))
        );
        for t in [8_500, 9_750, 10_999, 11_000] {
            assert_eq!(
                scene.source_at(OutMs::new(t)),
                SrcPos::Held(TimeMs::new(9_499))
            );
        }
        // The identity with a hold, and a held map one cut short.
        let identity = input(|v| {
            v["timeMap"] = json!({ "segments": [
                { "kind": "source", "src": { "start": 0, "end": 10_000 } },
                { "kind": "hold", "at": 9_999, "dur": 2_500 },
            ] });
        });
        let (scene, _) = scene_of(identity, &clip()).unwrap();
        assert_eq!(scene.duration(), DurMs::new(12_500));
        assert_eq!(refused(held(json!([gap]))), "TimeMapDuration");
        // A hold that is not the last segment is counted in the map and not here.
        let middle = input(|v| {
            v["timeMap"] = json!({ "segments": [
                { "kind": "source", "src": { "start": 0, "end": 5_000 } },
                { "kind": "hold", "at": 4_999, "dur": 2_500 },
                { "kind": "source", "src": { "start": 5_000, "end": 10_000 } },
            ] });
        });
        assert_eq!(refused(middle), "TimeMapDuration");
    }

    #[test]
    fn without_applied_cuts_the_identity_scene_is_summed_up_as_before() {
        let read = input(|_| {});
        assert!(read.applied_cuts.is_empty());
        let (scene, _) = scene_of(read, &clip()).unwrap();
        let summary = serde_json::to_value(scene.summary()).unwrap();
        // D-542: zero cut fields are not written.
        assert_eq!(summary.get("pauses_shortened"), None);
        assert_eq!(summary.get("time_removed"), None);
    }

    #[test]
    fn applied_cuts_that_overlap_count_their_union_once() {
        // V6.3 (P224): `build` merges spans that touch and reports each cut's
        // own, so 1.0-1.8 s and 1.5-2.0 s remove 1.0 s, not 1.3 s.
        let applied = json!([
            { "key": "gap:3", "kind": "gap", "removed": { "start": 1_000, "end": 1_800 } },
            { "key": "words:4", "kind": "words", "removed": { "start": 1_500, "end": 2_000 } },
            { "key": "trail", "kind": "trail", "removed": { "start": 9_500, "end": 10_000 } },
        ]);
        let (scene, _) = scene_of(cut_input(applied), &clip()).unwrap();
        assert_eq!(scene.duration(), DurMs::new(8_500));
        assert_eq!(scene.summary().pauses_shortened, 1);
    }

    // --- V6.5 (P277, D-633): the path `set_scene` is given ---

    /// What `set_scene` reads of `value` for the path.
    fn frame_of(value: Value) -> FramePath {
        serde_json::from_value::<FrameInput>(value)
            .map_or_else(|_| FramePath::none(), FrameInput::path)
    }

    #[test]
    fn set_scene_reads_no_path_from_an_input_without_one_and_from_keys_it_cannot_take() {
        let key = |at: u32, cx: f32| json!({ "at": at, "cx": cx, "cut": at == 0 });
        // The input of every caller before V6.5.
        assert!(frame_of(json!({ "edit": {}, "timeMap": {} })).is_none());
        assert!(frame_of(json!({ "frame": [] })).is_none());
        // Keys as the worker stores them: the layout and the zone may be left out.
        let path = frame_of(json!({ "frame": [key(0, 0.3), key(2_000, 0.6)] }));
        assert_eq!(path.keys().len(), 2);
        assert_eq!(path.cx_at(TimeMs::new(0)), Some(0.3));
        assert_eq!(path.cx_at(TimeMs::new(2_000)), Some(0.6));
        let with_layout = frame_of(json!({ "frame": [
            { "at": 0, "cx": 0.5, "cut": true, "layout": { "kind": "fit" }, "zone": null },
        ] }));
        assert_eq!(with_layout.keys().len(), 1);
        // Out of order, a centre outside the frame, not keys at all: no path.
        assert!(frame_of(json!({ "frame": [key(2_000, 0.3), key(0, 0.6)] })).is_none());
        assert!(frame_of(json!({ "frame": [key(0, 1.5)] })).is_none());
        assert!(frame_of(json!({ "frame": "left" })).is_none());
        assert!(frame_of(json!({ "frame": [{ "at": 0 }] })).is_none());
    }

    #[test]
    fn a_path_moves_only_the_crop_of_a_landscape_clip() {
        let landscape = ClipInfo {
            display_width: Px::new(1920),
            display_height: Px::new(1080),
            orientation: Orientation::Landscape,
            ..clip()
        };
        let path = frame_of(json!({ "frame": [{ "at": 0, "cx": 0.3, "cut": true }] }));
        let src = |scene: &Scene| match scene.frame_at(OutMs::new(500)).cmds.first() {
            Some(DrawCmd::Video { src, .. }) => *src,
            other => panic!("not the video: {other:?}"),
        };
        let offset = CropOffset::new(0.0).unwrap();
        let (plain, _) = scene_of(input(|_| {}), &landscape).unwrap();
        let framed = plain.clone().with_frame_path(&path, &landscape, offset);
        assert_eq!(src(&plain).x, 656.25);
        assert_eq!(src(&framed).x, 272.25);
        assert_eq!(
            framed.frame_at(OutMs::new(500)).cmds.get(1..),
            plain.frame_at(OutMs::new(500)).cmds.get(1..)
        );
        // No path, and the portrait clip: the scene `scene_of` made.
        assert_eq!(
            plain
                .clone()
                .with_frame_path(&FramePath::none(), &landscape, offset),
            plain
        );
        let (tall, _) = scene_of(input(|_| {}), &clip()).unwrap();
        assert_eq!(tall.clone().with_frame_path(&path, &clip(), offset), tall);
    }

    #[test]
    fn in_a_frame_shown_whole_or_split_what_is_not_a_caption_is_the_picture() {
        let landscape = ClipInfo {
            display_width: Px::new(1920),
            display_height: Px::new(1080),
            orientation: Orientation::Landscape,
            ..clip()
        };
        let offset = CropOffset::new(0.0).unwrap();
        let (plain, _) = scene_of(input(|_| {}), &landscape).unwrap();
        assert_eq!(hit_of(&plain, 0, 0.5, 0.5), Some(HitValue::Video));
        let part = |x: f32, y: f32, w: f32, h: f32| json!({ "x": x, "y": y, "w": w, "h": h });
        let split = json!({
            "kind": "split",
            "top": part(0.0, 0.0, 1.0, 1.0),
            "bottom": part(0.7, 0.6, 0.25, 0.35),
        });
        for layout in [json!({ "kind": "fit" }), split] {
            let key = json!({ "at": 0, "cx": 0.5, "cut": true, "layout": layout });
            let path = frame_of(json!({ "frame": [key] }));
            assert_eq!(path.keys().len(), 1);
            let staged = plain.clone().with_frame_path(&path, &landscape, offset);
            // On a picture, and on the fill above it: no crop to drag.
            assert_eq!(hit_of(&staged, 0, 0.5, 0.4), Some(HitValue::Picture));
            assert_eq!(hit_of(&staged, 0, 0.5, 0.05), Some(HitValue::Picture));
            assert_eq!(hit_of(&staged, 0, 1.01, 0.5), None);
        }
        // A path of the 9:16 crop alone: the video, as before.
        let single = frame_of(json!({ "frame": [{ "at": 0, "cx": 0.3, "cut": true }] }));
        let cropped = plain.clone().with_frame_path(&single, &landscape, offset);
        assert_eq!(hit_of(&cropped, 0, 0.5, 0.4), Some(HitValue::Video));
        assert_eq!(
            serde_json::to_value(HitValue::Picture).unwrap(),
            json!({ "kind": "picture" })
        );
    }

    #[test]
    fn the_edit_reads_its_look_and_none_without_one() {
        // V6.6b (D-673, DC-29): every record of before V6.6b has no `look`.
        assert_eq!(input(|_| {}).edit.look, Look::none());
        let with = input(|v| {
            v["edit"]["look"] = json!({ "progress_bar": true, "reveal": true, "glass": false });
        });
        let look = Look {
            progress_bar: true,
            reveal: true,
            glass: false,
        };
        assert_eq!(with.edit.look, look);
        // This plan has no card: the scene is built, and nothing is dropped.
        let (_, dropped) = scene_of(with, &clip()).unwrap();
        assert_eq!(dropped, []);
    }
    /// V6.6b (P295, D-691): `validate_plan`'s input may name its catalog.
    /// Absent, it is catalog 2: the answer of before, whatever the key says
    /// for a plan that holds none of catalog 4's own kinds.
    #[test]
    fn validate_plan_s_optional_catalog_absent_is_catalog_2() {
        let with = |catalog: Value| {
            let mut input =
                json!({ "transcript": four_words(), "plan": model_plan(&[1, 9]), "wordEdits": {} });
            if !catalog.is_null() {
                input["catalog"] = catalog;
            }
            check_plan(serde_json::from_value(input).unwrap()).unwrap()
        };
        let absent = with(Value::Null);
        assert_eq!(absent, check(model_plan(&[1, 9]), json!({})).unwrap());
        assert!(
            matches!(absent, PlanCheck::Valid { kept: 1, .. }),
            "{absent:?}"
        );
        assert_eq!(with(json!(offcut_plan::CATALOG_VERSION)), absent);
        assert_eq!(with(json!(offcut_plan::CATALOG_LOOK)), absent);
        // A stored plan stamped 4 is read at either catalog; before V6.6b's stamp 3 is not.
        let stamped = |stamp: u32, catalog: Value| {
            let mut plan = model_plan(&[1, 9]);
            plan.catalog = stamp;
            let mut input = json!({ "transcript": four_words(), "plan": plan, "wordEdits": {} });
            if !catalog.is_null() {
                input["catalog"] = catalog;
            }
            check_plan(serde_json::from_value(input).unwrap()).unwrap()
        };
        for catalog in [Value::Null, json!(2), json!(4)] {
            assert_eq!(stamped(offcut_plan::CATALOG_LOOK, catalog.clone()), absent);
            assert_eq!(
                stamped(3, catalog),
                PlanCheck::Refused {
                    refused: "PlanCatalog"
                }
            );
        }
    }

    /// V6.6b (P295, D-691): the same for `set_scene`'s input and the ids it keeps.
    #[test]
    fn set_scene_s_optional_catalog_absent_is_catalog_2() {
        let scene = |catalog: Option<u32>| {
            let made = input(|value| {
                if let Some(catalog) = catalog {
                    value["catalog"] = json!(catalog);
                }
            });
            assert_eq!(made.catalog, catalog);
            let ids = kept_ids(input(|value| {
                if let Some(catalog) = catalog {
                    value["catalog"] = json!(catalog);
                }
            }));
            let (scene, dropped) = scene_of(made, &clip()).unwrap();
            (format!("{scene:?}"), dropped, ids)
        };
        let absent = scene(None);
        assert_eq!(scene(Some(offcut_plan::CATALOG_VERSION)), absent);
        assert_eq!(scene(Some(offcut_plan::CATALOG_LOOK)), absent);
    }

    /// V6.6b (P303, D-673): the scene is given the edit's look. A card of a
    /// catalog-4 plan is on glass when the look says so, and only such a
    /// scene asks for the renderer's frost (`RenderSession.frosted`).
    #[test]
    fn a_card_is_on_glass_when_the_edit_s_look_says_so() {
        let scene = |glass: bool| {
            let made = input(|value| {
                let mut plan = model_plan(&[]);
                plan.catalog = offcut_plan::CATALOG_LOOK;
                let quote = json!({
                    "id": "3", "kind": "quote_card",
                    "anchors": { "start": 0, "end": 4 },
                    "params": { "kind": "quote_card", "params": { "quote": { "start": 0, "end": 4 } } },
                    "confidence": null,
                });
                plan.items = vec![serde_json::from_value(quote).unwrap()];
                value["transcript"] = json!(four_words());
                value["plan"] = json!(plan);
                value["catalog"] = json!(offcut_plan::CATALOG_LOOK);
                value["edit"]["look"] =
                    json!({ "progress_bar": false, "reveal": false, "glass": glass });
            });
            let (scene, dropped) = scene_of(made, &clip()).unwrap();
            assert_eq!(dropped, []);
            scene
        };
        // While the card is held, after its last word.
        let frost = |scene: &Scene| {
            let cmds = scene.frame_at(OutMs::new(2_300)).cmds;
            assert!(cmds.len() > 1, "the card is drawn");
            cmds.iter().any(|cmd| matches!(cmd, DrawCmd::Frost { .. }))
        };
        let (solid, glazed) = (scene(false), scene(true));
        assert!(glazed.frosted() && frost(&glazed));
        assert!(!solid.frosted() && !frost(&solid));
    }

    /// V6.6b (P312, D-674, D-682): the scene `set_scene` keeps opens with the reveal when the
    /// edit's look asks for it under Motion, and only then: not with Motion off, not without
    /// the look's switch, and never for a poster. From `REVEAL_MS` on it is the scene's own frame.
    #[test]
    fn the_scene_opens_with_the_reveal_under_motion_and_never_for_a_poster() {
        use offcut_render::scene::reveal::REVEAL_MS;
        let (scene, _) = scene_of(input(|_| {}), &clip()).unwrap();
        let asked = Look {
            progress_bar: false,
            reveal: true,
            glass: false,
        };
        let frost = |scene: &Scene, ms: u32| {
            let cmds = scene.frame_at(OutMs::new(ms)).cmds;
            cmds.iter().any(|cmd| matches!(cmd, DrawCmd::Frost { .. }))
        };
        let revealed = opening(scene.clone(), (asked, true), false);
        assert!(revealed.reveals() && frost(&revealed, 0) && frost(&revealed, 366));
        assert!(!frost(&revealed, REVEAL_MS));
        assert_eq!(
            revealed.frame_at(OutMs::new(REVEAL_MS)),
            scene.frame_at(OutMs::new(REVEAL_MS))
        );
        for (edit, poster) in [
            ((asked, false), false),
            ((Look::none(), true), false),
            ((asked, true), true),
        ] {
            let plain = opening(scene.clone(), edit, poster);
            assert!(!plain.reveals() && !frost(&plain, 0), "{edit:?} {poster}");
            assert_eq!(plain, scene, "{edit:?} {poster}");
        }
    }

    /// V6.6b (Entry 305, known issue 5): at catalog 4 a year is captioned as one ("1947"); without
    /// a catalog (a build without `finished_look`) the caption is the transcript's, as before.
    #[test]
    fn at_catalog_4_a_year_is_captioned_without_its_comma() {
        let transcript: Transcript = serde_json::from_value(json!({
            "words": [
                { "text": "In", "start_ms": 500, "end_ms": 800, "confidence": 1.0 },
                { "text": "1947", "start_ms": 900, "end_ms": 1_400, "confidence": 1.0 },
                { "text": "we", "start_ms": 1_500, "end_ms": 1_700, "confidence": 1.0 },
                { "text": "started.", "start_ms": 1_800, "end_ms": 2_200, "confidence": 1.0 },
            ],
            "sentences": [{ "words": { "start": 0, "end": 4 }, "start_ms": 500, "end_ms": 2_200 }],
            "numbers": [{
                "words": { "start": 1, "end": 2 },
                "quantity": { "value": 1947.0, "unit": "none", "display": "1,947" },
            }],
            "model_version": "test",
        }))
        .unwrap();
        let caption = |catalog: Option<u32>, looked: bool| {
            let made = input(|value| {
                let mut plan = from_rules(&[], &transcript);
                if let Some(catalog) = catalog {
                    plan.catalog = catalog;
                    value["catalog"] = json!(catalog);
                }
                value["transcript"] = json!(transcript);
                value["plan"] = json!(plan);
            });
            let made = SceneInputValue { looked, ..made };
            let (scene, _) = scene_of(made, &clip()).unwrap();
            let words: Vec<String> = scene
                .caption_words(OutMs::new(1_000))
                .into_iter()
                .map(|(text, _)| text)
                .collect();
            words.join(" ")
        };
        let look = Some(offcut_plan::CATALOG_LOOK);
        let (before, looked) = (caption(None, false), caption(look, true));
        assert!(before.contains("1,947"), "{before}");
        assert!(
            looked.contains("1947") && !looked.contains("1,947"),
            "{looked}"
        );
        // QT23: at catalog 4 without a look in the edit (a clip of before, or started as
        // catalog 2, on a build with the flag), the caption of before.
        let unlooked = caption(look, false);
        assert!(unlooked.contains("1,947"), "{unlooked}");
        // A look named in the edit, even with every switch off (the preview's), is a look.
        let given = |edit: Value| {
            let read: LookGiven = serde_json::from_value(json!({ "edit": edit })).unwrap();
            read.edit.look.is_some()
        };
        assert!(given(
            json!({ "look": { "progress_bar": false, "reveal": false, "glass": false } })
        ));
        assert!(!given(json!({ "style": "clean" })) && !given(json!({ "look": null })));
    }

    /// QT19 (Entry 306, known issue 9): the Visuals list (`kept_ids`) and the
    /// picture keep the same text moments. "It is the game." (the `us-v`
    /// short's moment of Entry 289, its words placed in a 10 s clip): on the
    /// identity map it is listed and drawn (no caption over its frame); with
    /// "the" cut, three of its words would play, so the scene draws nothing,
    /// and the list no longer names it (was: listed, not drawn), the drop
    /// said. A shape frame is listed as before either way (founder's decision A).
    #[test]
    fn the_list_and_the_scene_keep_the_same_moments() {
        let said = [
            ("So", 500),
            ("here", 1_000),
            ("is", 1_500),
            ("what", 2_000),
            ("matters.", 2_500),
            ("It", 4_000),
            ("is", 4_300),
            ("the", 4_600),
            ("game.", 4_900),
            ("And", 6_500),
            ("that", 7_000),
            ("is", 7_500),
            ("everything.", 8_600),
        ];
        let words: Vec<Value> = said
            .iter()
            .map(|(text, at)| json!({ "text": text, "start_ms": at, "end_ms": at + 200, "confidence": 1.0 }))
            .collect();
        let transcript: Transcript = serde_json::from_value(json!({
            "words": words,
            "sentences": [
                { "words": { "start": 0, "end": 5 }, "start_ms": 500, "end_ms": 2_700 },
                { "words": { "start": 5, "end": 9 }, "start_ms": 4_000, "end_ms": 5_100 },
                { "words": { "start": 9, "end": 13 }, "start_ms": 6_500, "end_ms": 8_800 },
            ],
            "numbers": [],
            "model_version": "test",
        }))
        .unwrap();
        let mut plan = from_rules(&[], &transcript);
        plan.catalog = offcut_plan::CATALOG_LOOK;
        plan.source = offcut_types::PlanSource::Model {
            provider: "deepseek".to_owned(),
            model: "test".to_owned(),
        };
        let moment = json!({
            "id": "15", "kind": "kinetic_moment",
            "anchors": { "start": 5, "end": 9 },
            "params": { "kind": "kinetic_moment", "params": { "key": 8, "also": null } },
            "confidence": null,
        });
        let frame = json!({
            "id": "13", "kind": "shape_frame",
            "anchors": { "start": 9, "end": 13 },
            "params": { "kind": "shape_frame", "params": { "shape": "rounded" } },
            "confidence": null,
        });
        plan.items = vec![
            serde_json::from_value(moment).unwrap(),
            serde_json::from_value(frame).unwrap(),
        ];
        let made = |cut: bool| {
            input(|value| {
                value["transcript"] = json!(transcript);
                value["plan"] = json!(plan);
                value["catalog"] = json!(offcut_plan::CATALOG_LOOK);
                if cut {
                    // 4,550 to 4,650 is cut: the mark of "the" (4,600) is not played.
                    value["timeMap"] = json!({ "segments": [
                        { "kind": "source", "src": { "start": 0, "end": 4_550 } },
                        { "kind": "source", "src": { "start": 4_650, "end": 10_000 } },
                    ] });
                    value["appliedCuts"] = json!([
                        { "key": "gap:7", "kind": "gap", "removed": { "start": 4_550, "end": 4_650 } },
                    ]);
                }
            })
        };
        let (moment_id, frame_id) = (EventId::new(15), EventId::new(13));
        for cut in [false, true] {
            let listed = kept_ids(made(cut));
            let (scene, dropped) = scene_of(made(cut), &clip()).unwrap();
            // "game." is said at 4,900 in the recording, 4,800 in the cut program.
            let at = OutMs::new(if cut { 4_800 } else { 4_900 });
            let drawn = scene.caption_words(at).is_empty();
            assert_eq!(listed.contains(&moment_id), drawn, "cut {cut}");
            assert_eq!(drawn, !cut, "cut {cut}");
            assert!(
                listed.contains(&frame_id),
                "cut {cut}: the shape frame is listed as before"
            );
            let refused = dropped.iter().any(|d| {
                d.kind == Some(offcut_types::EventKind::KineticMoment)
                    && d.reason == offcut_plan::DropReason::AnchorRule
            });
            assert_eq!(refused, cut, "cut {cut}: the drop is said");
        }
    }
}

//! V6.3 (D-533, P224): the render worker's cut entries, apart from
//! `scene_api.rs`. `build_time_map` (D-551) validates a plan on the clip
//! (`validate_clip`) and builds its map (`timemap::build`); restoring a cut
//! calls it again (D-516). `validate_clip` is `validate_plan` with the clip's
//! duration, and also answers the cuts V-7 kept. A third `#[wasm_bindgen]
//! impl RenderSession` block gives the page the scene's joins and join points
//! (`video-source.ts`, P230).
//!
//! V6.3 (§12.2, P229b; DECLARED CHANGE, additive): the rest of the render
//! worker's entries, stateless: `rules_plan_cuts` (D-518), `backfill_rules_cuts`
//! (F-11, D-535), `check_assembly` (`Assembly::from_parts`),
//! `plan_part_files` (§11.3) and `short_clip_info` (D-539). As read (P229b):
//! §12.2 lists `rebaseTranscript` here too, but TS §7 does not let this crate
//! depend on `offcut-text`, so it is the core module's (`text_api.rs`). The session learns
//! where its media is with `use_whole` (a dropped clip) or `use_short` (a
//! short's `Assembly` and part files, checked once into a `SourceMedia`).

use std::collections::{BTreeMap, BTreeSet};

use offcut_plan::timemap::{AppliedCut, BuildInput, Unplaced, build};
// V6.4 (D-587): a short's removed parts.
use offcut_plan::timemap::{build_with_removals, removed_parts};
// V6.6b (P315, D-686): the end card's hold after the map.
use offcut_plan::config::END_CARD_DUR;
use offcut_plan::timemap::{BuiltMap, with_end_hold};
// V6.7 part T (P358, F8a).
use offcut_plan::timemap::opened_at_speech;
use offcut_plan::{Dropped, PlanConfig, ValidPlan};
// App (D-1257).
use offcut_plan::fillers::with_fillers;
use offcut_types::{
    Cut, CutKey, DurMs, EditPlan, ErrorCode, SilenceProfile, Span, TimeMap, Transcript, WordIdx,
};
use offcut_types::{EventId, EventKind};
// V6.3 (P229b): the short's types.
use offcut_types::TimeMs;
use offcut_types::limits::PART_COPY_HANDLE;
use offcut_types::{
    Assembly, AssemblyError, DetectedEvent, OpfsPath, Part, PartFile, SourceInfo, SourceMedia,
};
use serde::{Deserialize, Serialize};
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::scene_api::refused_name;
use crate::session::RenderSession;
use crate::{failure, from_js, to_js, word_edits};

/// What `validate_clip` takes: `validate_plan`'s input and the clip's duration.
#[derive(Deserialize)]
struct ClipCheckInput {
    transcript: Transcript,
    plan: EditPlan,
    #[serde(rename = "wordEdits")]
    word_edits: BTreeMap<String, String>,
    duration: DurMs,
    /// V6.6b (D-691): the catalog the plan is validated against; absent, catalog 2.
    #[serde(default)]
    catalog: Option<u32>,
}

/// What `build_time_map` takes (D-551), but the silence profile, which comes
/// as a `Float32Array` beside it, as `run_chain` and `assemble` take samples.
#[derive(Deserialize)]
struct TimeMapInput {
    transcript: Transcript,
    plan: EditPlan,
    #[serde(rename = "wordEdits")]
    word_edits: BTreeMap<String, String>,
    duration: DurMs,
    /// `EditState.cut_restores`: not applied.
    restores: BTreeSet<CutKey>,
    /// `EditState.filler_cuts`: `Words` cuts apply only when on.
    fillers: bool,
    /// V6.4 (D-587): a short's removed parts (`EditState.part_removals`) and
    /// its assembly, whose joins give each part's span; absent, none.
    #[serde(default, rename = "removedParts")]
    removed_parts: Option<RemovedPartsInput>,
    /// V6.6b (D-691): the catalog the plan is validated against; absent, catalog 2.
    #[serde(default)]
    catalog: Option<u32>,
    /// V6.6b (P315, D-686): the map ends in the end card's hold
    /// (`END_CARD_DUR`). The page sets it only under the development hook
    /// `holdEnd()`; from P316 a shown `EndCard` holds too; absent, false.
    #[serde(default, rename = "holdEnd")]
    hold_end: bool,
    /// V6.6b (P316, D-685): `EditState.event_overrides`. A plan whose valid
    /// items keep an `EndCard` that is not switched off ends in its hold
    /// too; absent, every item is shown.
    #[serde(default, rename = "eventOverrides")]
    event_overrides: BTreeMap<EventId, bool>,
    /// V6.7 part T (P358, F8a): the map of a short with the look opens on its first word
    /// (`with_open_at_speech`). The page sets it only with `finished_look`, for a short; absent,
    /// false, and the map is the one built.
    #[serde(default, rename = "openAtSpeech")]
    open_at_speech: bool,
}

/// V6.4 (D-587): `build_time_map`'s optional `removedParts`.
#[derive(Deserialize)]
struct RemovedPartsInput {
    assembly: Assembly,
    parts: BTreeSet<u32>,
}

/// A cut V-7 kept, as the page reads it.
#[derive(Debug, PartialEq, Serialize)]
struct CutValue {
    key: CutKey,
    cut: Cut,
    removes: Span,
}

/// The text extras that passed, as `validate_plan` answers them.
#[derive(Debug, Default, PartialEq, Serialize)]
struct ExtrasValue {
    hook: Option<String>,
    post_caption: Option<String>,
    hashtags: Vec<String>,
}

/// What `validate_clip` answers: `validate_plan`'s `{ kept, dropped, extras }`
/// and the kept `cuts`, ascending; or `{ refused }`.
#[derive(Debug, PartialEq, Serialize)]
#[serde(untagged)]
enum ClipCheck {
    Valid {
        kept: u32,
        dropped: Vec<Dropped>,
        extras: ExtrasValue,
        cuts: Vec<CutValue>,
    },
    Refused {
        refused: &'static str,
    },
}

/// A cut `build` did not apply, and why.
#[derive(Debug, PartialEq, Serialize)]
struct UnplacedValue {
    key: CutKey,
    why: Unplaced,
}

/// What `build_time_map` answers (D-551).
#[derive(Debug, PartialEq, Serialize)]
struct TimeMapAnswer {
    #[serde(rename = "timeMap")]
    time_map: TimeMap,
    applied: Vec<AppliedCut>,
    unplaced: Vec<UnplacedValue>,
}

/// `validate_clip` on `plan`, or the name of why it was refused.
fn valid_on_clip(
    plan: EditPlan,
    transcript: &Transcript,
    edits: &BTreeMap<WordIdx, String>,
    duration: DurMs,
) -> Result<(ValidPlan, Vec<Dropped>), &'static str> {
    offcut_plan::validate_clip(plan, transcript, edits, &PlanConfig::default(), duration)
        .map_err(|rejected| refused_name(rejected.reason))
}

fn check_clip(input: ClipCheckInput) -> Result<ClipCheck, &'static str> {
    let edits = word_edits(input.word_edits).ok_or("ClipCheckInput")?;
    // V6.6b (P295, D-691): `valid_on_clip` below validates at the input's catalog; absent, 2.
    let valid_on_clip = crate::look_api::valid_on_clip_at(input.catalog, valid_on_clip);
    let (plan, dropped) = match valid_on_clip(input.plan, &input.transcript, &edits, input.duration)
    {
        Ok(valid) => valid,
        Err(refused) => return Ok(ClipCheck::Refused { refused }),
    };
    let kept = u32::try_from(plan.items().len()).map_err(|_| "ClipCheckInput")?;
    let valid = plan.extras();
    let extras = ExtrasValue {
        hook: valid.hook.clone(),
        post_caption: valid.post_caption.clone(),
        hashtags: valid.hashtags.clone(),
    };
    let cuts = plan
        .cuts()
        .iter()
        .map(|c| CutValue {
            key: c.key.clone(),
            cut: c.cut.clone(),
            removes: c.removes,
        })
        .collect();
    Ok(ClipCheck::Valid {
        kept,
        dropped,
        extras,
        cuts,
    })
}

/// D-551: the plan validated on the clip, its cuts placed on `silence` (one
/// loudness value per 10 ms, `silence_profile`'s), and the map. A refused
/// plan is a failure here: the page validated it first (`validate_clip`).
fn time_map_of(input: TimeMapInput, silence: &[f32]) -> Result<TimeMapAnswer, &'static str> {
    let edits = word_edits(input.word_edits).ok_or("TimeMapInput")?;
    // V6.6b (P295, D-691): `valid_on_clip` below validates at the input's catalog; absent, 2.
    let valid_on_clip = crate::look_api::valid_on_clip_at(input.catalog, valid_on_clip);
    // App (D-1257): the plan's own cuts, for its filler words.
    let given = input.plan.cuts.clone();
    let (plan, _) = valid_on_clip(input.plan, &input.transcript, &edits, input.duration)?;
    // V6.6b (P316, D-685): the end card shown ends the map in its hold.
    let hold = input.hold_end || shows_end_card(&plan, &input.event_overrides);
    let silence = SilenceProfile {
        rms_db_10ms: silence.to_vec(),
    };
    // App (D-1257): with the switch on, the fillers too; one with no quiet edge gives its place
    // back to the pause cut beside it. Off: the plan's cuts as V-7 kept them.
    let mut without = input.restores.clone();
    let cuts_now = |without: &BTreeSet<CutKey>| {
        if input.fillers {
            with_fillers(&plan, &given, &input.transcript, input.duration, without)
        } else {
            plan.cuts().to_vec()
        }
    };
    let mut cuts = cuts_now(&without);
    if input.fillers {
        let tried = build(&BuildInput {
            cuts: &cuts,
            restores: &input.restores,
            fillers: true,
            transcript: &input.transcript,
            silence: &silence,
            duration: input.duration,
        });
        let words = |key: &CutKey| key.as_str().starts_with("words:");
        without.extend(tried.unplaced.into_iter().map(|u| u.0).filter(words));
        cuts = cuts_now(&without);
    }
    let build_input = BuildInput {
        cuts: &cuts,
        restores: &input.restores,
        fillers: input.fillers,
        transcript: &input.transcript,
        silence: &silence,
        duration: input.duration,
    };
    // V6.4 (D-587): with parts removed, `build_with_removals`; else `build`, as V6.3.
    let built = match &input.removed_parts {
        Some(r) if !r.parts.is_empty() => build_with_removals(
            &build_input,
            &removed_parts(&r.assembly, &r.parts, input.duration),
        ),
        _ => build(&build_input),
    };
    // V6.6b (P315, D-686): a map asked to end in a hold; any other as it was built.
    // V6.7 part T (P358, F8a): a short with the look opens on its first word; any other map as built.
    let built = opened(
        built,
        input.open_at_speech,
        &input.transcript,
        &input.restores,
    );
    let built = held_end(built, hold)?;
    let unplaced = built.unplaced.into_iter();
    Ok(TimeMapAnswer {
        time_map: built.map,
        applied: built.applied,
        unplaced: unplaced
            .map(|(key, why)| UnplacedValue { key, why })
            .collect(),
    })
}

/// V6.6b (P315, D-686): `built` with its map ended by the end card's hold
/// (`with_end_hold`, after `build` or `build_with_removals`, which are not
/// changed) when `hold` says so; what each cut removed is the same.
fn held_end(built: BuiltMap, hold: bool) -> Result<BuiltMap, &'static str> {
    if !hold {
        return Ok(built);
    }
    let map = with_end_hold(&built.map, END_CARD_DUR).map_err(|_| "EndHold")?;
    Ok(BuiltMap { map, ..built })
}

/// V6.7 part T (P358, F8a): `built` opened on the first word of `transcript` when `open` says so
/// and the word is late (`opened_at_speech`): what the open removed is reported as the lead cut,
/// so `set_scene`'s length check and the program's sound agree. A restored lead, or a map the
/// open does not apply to: the one built. Never a failure.
fn opened(
    built: BuiltMap,
    open: bool,
    transcript: &Transcript,
    restores: &BTreeSet<CutKey>,
) -> BuiltMap {
    if open {
        opened_at_speech(built, transcript, restores)
    } else {
        built
    }
}

/// V6.6b (P316, D-685): whether `plan` keeps an end card that `overrides`
/// does not switch off: the short then ends on it, held `END_CARD_DUR`.
fn shows_end_card(plan: &ValidPlan, overrides: &BTreeMap<EventId, bool>) -> bool {
    plan.items().iter().any(|item| {
        item.kind == EventKind::EndCard && overrides.get(&item.id).copied().unwrap_or(true)
    })
}

/// V6.3 (P224): what V-7 keeps of a plan on a clip of `duration`, before the
/// page chooses it. `input` is `{ transcript, plan, wordEdits, duration }`;
/// the answer `{ kept, dropped, extras, cuts }` or `{ refused }`.
#[wasm_bindgen]
pub fn validate_clip(input: JsValue) -> Result<JsValue, JsValue> {
    let input: ClipCheckInput = from_js(input, "ClipCheckInput")?;
    let check = check_clip(input).map_err(|detail| failure(ErrorCode::Internal, detail))?;
    to_js(&check)
}

/// V6.3 (D-551): `input` is `{ transcript, plan, wordEdits, duration,
/// restores, fillers }` (V6.4, D-587: and an optional `removedParts: {
/// assembly, parts }`, applied as `kind: "part"`, key `part:<index>`) and
/// `silence` the clip's silence profile; the answer
/// `{ timeMap, applied, unplaced: { key, why }[] }`, which `set_scene` takes
/// as `timeMap` and `appliedCuts`.
#[wasm_bindgen]
pub fn build_time_map(input: JsValue, silence: &[f32]) -> Result<JsValue, JsValue> {
    let input: TimeMapInput = from_js(input, "TimeMapInput")?;
    let answer =
        time_map_of(input, silence).map_err(|detail| failure(ErrorCode::Internal, detail))?;
    to_js(&answer)
}

/// What `rules_plan_cuts` takes (D-518): the clip's duration beside
/// `rules_plan`'s input.
#[derive(Deserialize)]
struct RulesCutsInput {
    transcript: Transcript,
    events: Vec<DetectedEvent>,
    duration: DurMs,
}

/// V6.3 (D-518, DC-21): the rules plan with the conservative cuts
/// (`from_rules_cuts`). `input` is `{ transcript, events, duration }`.
#[wasm_bindgen]
pub fn rules_plan_cuts(input: JsValue) -> Result<JsValue, JsValue> {
    let input: RulesCutsInput = from_js(input, "RulesCutsInput")?;
    to_js(&offcut_plan::from_rules_cuts(
        &input.events,
        &input.transcript,
        input.duration,
    ))
}

/// V6.3 (F-11, D-535): `model` with the rules' `Lead`, `Trail` and long `Gap`
/// cuts it left alone merged in (`backfill_rules_cuts`); `rules` is
/// `rules_plan_cuts`' plan. Both are `EditPlan`s.
#[wasm_bindgen]
pub fn backfill_rules_cuts(model: JsValue, rules: JsValue) -> Result<JsValue, JsValue> {
    let model: EditPlan = from_js(model, "EditPlan")?;
    let rules: EditPlan = from_js(rules, "EditPlan")?;
    to_js(&offcut_plan::backfill_rules_cuts(model, &rules))
}

/// What `check_assembly` answers: the `Assembly`, or why `from_parts`
/// refused the parts, by name.
#[derive(Debug, PartialEq, Serialize)]
#[serde(untagged)]
enum AssemblyCheck {
    Ok { ok: Assembly },
    Refused { refused: &'static str },
}

/// The variant's name: what `check_assembly` answers for a refusal.
fn assembly_refusal(error: AssemblyError) -> &'static str {
    match error {
        AssemblyError::NoParts => "NoParts",
        AssemblyError::EmptyPart { .. } => "EmptyPart",
        AssemblyError::OutsideSource { .. } => "OutsideSource",
        AssemblyError::Overlap { .. } => "Overlap",
        AssemblyError::TooManyParts => "TooManyParts",
        AssemblyError::TooLong => "TooLong",
        AssemblyError::BadPath => "BadPath",
        AssemblyError::BadFiles => "BadFiles",
    }
}

fn assembly_check(parts: Vec<Part>, source_duration: DurMs) -> AssemblyCheck {
    match Assembly::from_parts(parts, source_duration) {
        Ok(ok) => AssemblyCheck::Ok { ok },
        Err(error) => AssemblyCheck::Refused {
            refused: assembly_refusal(error),
        },
    }
}

/// V6.3 (D-536): `parts` (a `Part[]`, in play order) of a source of
/// `source_duration` ms checked by `Assembly::from_parts`: `{ ok: Assembly }`,
/// or `{ refused }` with the reason's name.
#[wasm_bindgen]
pub fn check_assembly(parts: JsValue, source_duration: u32) -> Result<JsValue, JsValue> {
    let parts: Vec<Part> = from_js(parts, "Parts")?;
    to_js(&assembly_check(parts, DurMs::new(source_duration)))
}

/// V6.3 (§11.3, P216): the source ranges a short's part files copy: each
/// part of `assembly` widened by `handle_ms` and clamped to the source, those
/// that overlap or touch merged, ascending (`plan_part_files`); a
/// `SourceSpan[]`. Each is copied with no further handle.
#[wasm_bindgen]
pub fn plan_part_files(assembly: JsValue, handle_ms: u32) -> Result<JsValue, JsValue> {
    let assembly: Assembly = from_js(assembly, "Assembly")?;
    to_js(&offcut_types::plan_part_files(
        &assembly,
        DurMs::new(handle_ms),
    ))
}

/// V6.3 (D-539): the `ClipInfo` of a short: the assembly's duration, the
/// source's picture and sound (`short_clip_info`).
#[wasm_bindgen]
pub fn short_clip_info(source: JsValue, assembly: JsValue) -> Result<JsValue, JsValue> {
    let source: SourceInfo = from_js(source, "SourceInfo")?;
    let assembly: Assembly = from_js(assembly, "Assembly")?;
    to_js(&offcut_mp4::route::short_clip_info(&source, &assembly))
}

/// Where recording time `t` is read from (§12.3): the file that holds its
/// source time, and the time inside that file.
#[derive(Debug, PartialEq, Serialize)]
struct FilePosition<'a> {
    path: &'a str,
    at: DurMs,
}

fn file_position<'a>(assembly: &Assembly, media: &'a SourceMedia, t: TimeMs) -> FilePosition<'a> {
    let (file, into) = media.file_at(assembly.to_source(t).at);
    FilePosition {
        path: file.path.as_str(),
        at: into,
    }
}

/// A short's media checked (§12.2): its assembly, and part files that hold
/// every part with its copy handle (`SourceMedia::from_files`).
fn short_media(
    assembly: Assembly,
    files: Vec<PartFile>,
) -> Result<(Assembly, SourceMedia), &'static str> {
    let media =
        SourceMedia::from_files(files, &assembly, PART_COPY_HANDLE).map_err(|_| "PartFiles")?;
    Ok((assembly, media))
}

#[wasm_bindgen]
impl RenderSession {
    /// V6.3 (§12.2, P229b): a dropped clip's media: its own file at `path`
    /// (`paths.clipSource`), `Assembly::whole` and `SourceMedia::whole`, the
    /// identity. `openSession` without `short` calls it.
    pub fn use_whole(&mut self, path: &str) -> Result<(), JsValue> {
        let path = OpfsPath::new(path).map_err(|_| failure(ErrorCode::Internal, "Path"))?;
        self.assembly = Assembly::whole(self.clip.duration);
        self.media = Some(SourceMedia::whole(path, self.clip.duration));
        Ok(())
    }

    /// V6.3 (§12.2, P229b): a short's media: its `Assembly` and its part files
    /// (`PartFile[]`), checked once into a `SourceMedia`. Files that do not
    /// hold every part with its handle are `E_INTERNAL` `PartFiles`; the
    /// session is left as it was.
    pub fn use_short(&mut self, assembly: JsValue, part_files: JsValue) -> Result<(), JsValue> {
        let assembly: Assembly = from_js(assembly, "Assembly")?;
        let files: Vec<PartFile> = from_js(part_files, "PartFiles")?;
        let (assembly, media) =
            short_media(assembly, files).map_err(|detail| failure(ErrorCode::Internal, detail))?;
        self.assembly = assembly;
        self.media = Some(media);
        Ok(())
    }

    /// V6.3 (P229b): the session's `Assembly`, for the page's reading of
    /// frames (`source-position.ts`, P230).
    pub fn assembly(&self) -> Result<JsValue, JsValue> {
        to_js(&self.assembly)
    }

    /// V6.3 (§12.3, INV-27, P230): where recording time `t_ms` of the clip is
    /// read from: `to_source` through the session's `Assembly` (the one door
    /// from recording time to source time), then `file_at` through its
    /// `SourceMedia`. `{ path, at }`: the part file, and the time inside it in
    /// ms. `null` before `use_whole` or `use_short`. For a dropped clip `at`
    /// is `t_ms` and `path` its own file.
    pub fn source_position(&self, t_ms: u32) -> Result<JsValue, JsValue> {
        let Some(media) = self.media.as_ref() else {
            return Ok(JsValue::NULL);
        };
        to_js(&file_position(&self.assembly, media, TimeMs::new(t_ms)))
    }

    /// V6.3 (P229b): the session's part files in source order; `null` before
    /// `use_whole` or `use_short`.
    pub fn part_files(&self) -> Result<JsValue, JsValue> {
        let files: Option<Vec<&PartFile>> = self.media.as_ref().map(|m| m.files().collect());
        to_js(&files)
    }
}

#[wasm_bindgen]
impl RenderSession {
    /// V6.3 (P224): the program times where the scene's map joins two kept
    /// parts; empty before a scene is set and on the identity map.
    pub fn joins(&self) -> Vec<u32> {
        let scene = self.scene.as_ref();
        scene.map_or_else(Vec::new, |s| s.joins().iter().map(|j| j.get()).collect())
    }

    /// V6.3 (P224, TS §44.3): a short's join points on program time; empty
    /// before a scene is set and for a dropped clip.
    pub fn join_points(&self) -> Vec<u32> {
        let scene = self.scene.as_ref();
        scene.map_or_else(Vec::new, |s| {
            s.join_points().iter().map(|j| j.get()).collect()
        })
    }
}

#[cfg(test)]
mod tests {
    use offcut_plan::CATALOG_VERSION;
    use offcut_types::{OutMs, PlanSource, TimeMs};
    use serde_json::{Value, json};
    // V6.7 part T (P358, F8a).
    use offcut_plan::timemap::CutKind;

    use super::*;

    fn part(start: u32, end: u32) -> Part {
        serde_json::from_value(json!({ "src": { "start": start, "end": end }, "role": "body" }))
            .unwrap()
    }

    #[test]
    fn an_assembly_is_checked_by_from_parts_and_a_refusal_named() {
        let ok = assembly_check(
            vec![part(20_000, 22_000), part(5_000, 7_000)],
            DurMs::new(60_000),
        );
        let AssemblyCheck::Ok { ok } = ok else {
            panic!("{ok:?}");
        };
        assert_eq!(ok.duration().get(), 4_000);
        for (parts, why) in [
            (vec![], "NoParts"),
            (vec![part(5_000, 7_000), part(6_000, 8_000)], "Overlap"),
            (vec![part(59_000, 61_000)], "OutsideSource"),
            (vec![part(7_000, 7_000)], "EmptyPart"),
        ] {
            assert_eq!(
                assembly_check(parts, DurMs::new(60_000)),
                AssemblyCheck::Refused { refused: why }
            );
        }
        let refusal = serde_json::to_value(AssemblyCheck::Refused { refused: "TooLong" }).unwrap();
        assert_eq!(refusal, json!({ "refused": "TooLong" }));
    }

    #[test]
    fn a_shorts_part_files_must_hold_every_part_with_its_handle() {
        let assembly = Assembly::from_parts(
            vec![part(10_000, 12_000), part(30_000, 32_000)],
            DurMs::new(60_000),
        )
        .unwrap();
        let file = |start: u32, end: u32, n: u32| -> PartFile {
            serde_json::from_value(json!({
                "covers": { "start": start, "end": end },
                "starts_at": start,
                "path": format!("clips/c1/parts/{n}.mp4"),
            }))
            .unwrap()
        };
        let (_, media) = short_media(
            assembly.clone(),
            vec![file(29_000, 33_000, 1), file(8_000, 13_040, 0)],
        )
        .unwrap();
        let starts: Vec<u32> = media.files().map(|f| f.covers.start.get()).collect();
        assert_eq!(starts, [8_000, 29_000]);
        // The second part's handle is not in any file.
        let short = short_media(
            assembly,
            vec![file(8_000, 13_040, 0), file(29_500, 33_000, 1)],
        );
        assert_eq!(short.err(), Some("PartFiles"));
    }

    #[test]
    fn a_recording_time_is_read_from_the_file_that_holds_its_source_time() {
        // Played: 30-32 s (file 1, from 29 s), then 10-12 s (file 0, from 8 s).
        let assembly = Assembly::from_parts(
            vec![part(30_000, 32_000), part(10_000, 12_000)],
            DurMs::new(60_000),
        )
        .unwrap();
        let file = |start: u32, end: u32, n: u32| -> PartFile {
            serde_json::from_value(json!({
                "covers": { "start": start, "end": end },
                "starts_at": start,
                "path": format!("clips/s1/parts/{n}.mp4"),
            }))
            .unwrap()
        };
        let (assembly, media) = short_media(
            assembly,
            vec![file(8_000, 13_040, 0), file(29_000, 33_000, 1)],
        )
        .unwrap();
        let at = |t: u32| {
            let p = file_position(&assembly, &media, TimeMs::new(t));
            (p.path.to_owned(), p.at.get())
        };
        assert_eq!(at(0), ("clips/s1/parts/1.mp4".to_owned(), 1_000));
        assert_eq!(at(1_999), ("clips/s1/parts/1.mp4".to_owned(), 2_999));
        // The join's instant belongs to the part after it.
        assert_eq!(at(2_000), ("clips/s1/parts/0.mp4".to_owned(), 2_000));
        // A dropped clip: its own file, at the recording time itself.
        let whole = Assembly::whole(DurMs::new(60_000));
        let own = SourceMedia::whole(
            OpfsPath::new("clips/c1/source").unwrap(),
            DurMs::new(60_000),
        );
        let p = file_position(&whole, &own, TimeMs::new(41_234));
        assert_eq!((p.path, p.at.get()), ("clips/c1/source", 41_234));
        let json = serde_json::to_value(&p).unwrap();
        assert_eq!(json, json!({ "path": "clips/c1/source", "at": 41_234 }));
    }

    /// Six words, a 2.4 s pause after the third, a 2.3 s one after the fifth;
    /// 12 s long. Three sentences, as `normalize_transcript` would end them.
    fn transcript() -> Transcript {
        let word = |text: &str, start: u32| json!({ "text": text, "start_ms": start, "end_ms": start + 400, "confidence": 1.0 });
        let sentence = |start: u32, end: u32, from: u32, to: u32| json!({ "words": { "start": start, "end": end }, "start_ms": from, "end_ms": to });
        serde_json::from_value(json!({
            "words": [
                word("We", 500), word("start", 1_000), word("here.", 1_500),
                word("Then", 4_300), word("this.", 5_300), word("Done.", 8_000),
            ],
            "sentences": [
                sentence(0, 3, 500, 1_900),
                sentence(3, 5, 4_300, 5_700),
                sentence(5, 6, 8_000, 8_400),
            ],
            "numbers": [],
            "model_version": "test",
        }))
        .unwrap()
    }

    fn plan(cuts: Vec<Cut>) -> EditPlan {
        EditPlan {
            cuts,
            ..EditPlan::empty_rules(CATALOG_VERSION)
        }
    }

    fn gap(after: u32) -> Cut {
        Cut::Gap {
            after: WordIdx::new(after),
            keep: DurMs::new(400),
        }
    }

    fn input(cuts: Vec<Cut>, change: impl FnOnce(&mut Value)) -> TimeMapInput {
        let mut value = json!({
            "transcript": transcript(),
            "plan": plan(cuts),
            "wordEdits": {},
            "duration": 12_000,
            "restores": [],
            "fillers": false,
        });
        change(&mut value);
        serde_json::from_value(value).unwrap()
    }

    /// Quiet everywhere: every edge snaps where it asks.
    const QUIET: [f32; 1_200] = [-70.0; 1_200];

    #[test]
    fn build_time_map_applies_the_plans_cuts_and_answers_the_map() {
        let answer = time_map_of(input(vec![gap(2), gap(4)], |_| {}), &QUIET).unwrap();
        let keys: Vec<&str> = answer.applied.iter().map(|c| c.key.as_str()).collect();
        assert_eq!(keys, ["gap:2", "gap:4"]);
        assert_eq!(answer.unplaced, []);
        let removed: u32 = answer
            .applied
            .iter()
            .map(|c| c.removed.end.get() - c.removed.start.get())
            .sum();
        assert_eq!(answer.time_map.out_duration(), DurMs::new(12_000 - removed));
        assert_eq!(answer.time_map.joins().len(), 2);
        // The words either side of a join keep their order and their times
        // relative to the join.
        assert_eq!(
            answer.time_map.to_out(TimeMs::new(500)),
            Some(OutMs::new(500))
        );
        let json = serde_json::to_value(&answer).unwrap();
        assert!(json.get("timeMap").is_some() && json.get("applied").is_some());
        assert_eq!(json.pointer("/applied/0/kind"), Some(&json!("gap")));
    }

    #[test]
    fn hold_end_ends_the_map_in_the_end_cards_hold_and_nothing_else_changes() {
        // V6.6b (P315, D-686): asked, the map ends in `END_CARD_DUR`'s hold.
        let plain = time_map_of(input(vec![gap(2), gap(4)], |_| {}), &QUIET).unwrap();
        let held = time_map_of(
            input(vec![gap(2), gap(4)], |v| v["holdEnd"] = json!(true)),
            &QUIET,
        )
        .unwrap();
        assert_eq!(
            held.time_map,
            with_end_hold(&plain.time_map, END_CARD_DUR).unwrap()
        );
        assert_eq!(
            held.time_map.out_duration().get(),
            plain.time_map.out_duration().get() + 2_500
        );
        assert_eq!(
            (held.applied, held.unplaced),
            (plain.applied, plain.unplaced)
        );
        // Absent or false, the map is the one built, as before.
        let off = time_map_of(
            input(vec![gap(2), gap(4)], |v| v["holdEnd"] = json!(false)),
            &QUIET,
        )
        .unwrap();
        assert_eq!(off.time_map, plain.time_map);
        assert!(
            plain
                .time_map
                .segments()
                .iter()
                .all(|s| matches!(s, offcut_types::Segment::Source { .. }))
        );
    }

    #[test]
    fn a_shown_end_card_ends_the_map_in_its_hold_and_switched_off_it_does_not() {
        // V6.6b (P316, D-685): a model's plan of catalog 4 keeping an end card.
        let with_card = |v: &mut Value, overrides: Value| {
            v["catalog"] = json!(offcut_plan::CATALOG_LOOK);
            v["plan"]["catalog"] = json!(offcut_plan::CATALOG_LOOK);
            v["plan"]["source"] =
                json!({ "kind": "model", "provider": "deepseek", "model": "test" });
            v["plan"]["items"] = json!([{
                "id": "7", "kind": "end_card", "anchors": { "start": 0, "end": 6 },
                "params": { "kind": "end_card", "params": { "cta": "Follow for more" } },
                "confidence": null,
            }]);
            v["eventOverrides"] = overrides;
        };
        let asked =
            time_map_of(input(vec![gap(2)], |v| v["holdEnd"] = json!(true)), &QUIET).unwrap();
        let shown = time_map_of(input(vec![gap(2)], |v| with_card(v, json!({}))), &QUIET).unwrap();
        assert_eq!(shown.time_map, asked.time_map, "held as the hook holds it");
        // Switched on in so many words: the same.
        let on = time_map_of(
            input(vec![gap(2)], |v| with_card(v, json!({ "7": true }))),
            &QUIET,
        )
        .unwrap();
        assert_eq!(on.time_map, asked.time_map);
        // Switched off: the map as built, the 2.5 s gone again.
        let plain = time_map_of(input(vec![gap(2)], |_| {}), &QUIET).unwrap();
        let off = time_map_of(
            input(vec![gap(2)], |v| with_card(v, json!({ "7": false }))),
            &QUIET,
        )
        .unwrap();
        assert_eq!(off.time_map, plain.time_map);
        assert_eq!(
            shown.time_map.out_duration().get(),
            off.time_map.out_duration().get() + END_CARD_DUR.get()
        );
        // Another item switched off changes nothing of the hold.
        let other = time_map_of(
            input(vec![gap(2)], |v| with_card(v, json!({ "8": false }))),
            &QUIET,
        )
        .unwrap();
        assert_eq!(other.time_map, asked.time_map);
    }

    /// V6.4 (D-587): the test transcript as a short of three parts, joined
    /// at 3,000 and 7,000; part 1 holds "Then this.".
    fn three_parts(parts: Value) -> Value {
        let part =
            |start: u32, end: u32| json!({ "src": { "start": start, "end": end }, "role": "body" });
        json!({
            "assembly": {
                "source_duration": 30_000,
                "parts": [part(0, 3_000), part(10_000, 14_000), part(20_000, 25_000)],
            },
            "parts": parts,
        })
    }

    #[test]
    fn removed_parts_are_applied_as_part_cuts_and_an_empty_list_is_v6_3s_map() {
        let one = input(vec![gap(2), gap(4)], |v| {
            v["removedParts"] = three_parts(json!([1]))
        });
        let answer = time_map_of(one, &QUIET).unwrap();
        // Both gaps touch part 1, so they remove nothing more.
        let keys: Vec<&str> = answer.applied.iter().map(|c| c.key.as_str()).collect();
        assert_eq!(keys, ["part:1"]);
        let removed = answer.applied[0].removed;
        assert!(
            removed.start.get() <= 4_300 && removed.end.get() >= 5_700,
            "{removed:?}"
        );
        assert_eq!(
            answer.time_map.out_duration(),
            DurMs::new(12_000 - (removed.end.get() - removed.start.get()))
        );
        assert_eq!(answer.time_map.to_out(TimeMs::new(5_000)), None);
        let json = serde_json::to_value(&answer).unwrap();
        assert_eq!(json.pointer("/applied/0/kind"), Some(&json!("part")));
        // No part, or no `removedParts` at all: V6.3's map exactly.
        let plain = time_map_of(input(vec![gap(2), gap(4)], |_| {}), &QUIET).unwrap();
        let empty = input(vec![gap(2), gap(4)], |v| {
            v["removedParts"] = three_parts(json!([]))
        });
        let empty = time_map_of(empty, &QUIET).unwrap();
        assert_eq!(
            (empty.time_map, empty.applied),
            (plain.time_map, plain.applied)
        );
    }

    #[test]
    fn a_restored_cut_is_not_applied_and_restoring_all_is_the_identity() {
        let one = input(vec![gap(2), gap(4)], |v| v["restores"] = json!(["gap:2"]));
        let answer = time_map_of(one, &QUIET).unwrap();
        let keys: Vec<&str> = answer.applied.iter().map(|c| c.key.as_str()).collect();
        assert_eq!(keys, ["gap:4"]);
        let all = input(vec![gap(2), gap(4)], |v| {
            v["restores"] = json!(["gap:2", "gap:4"]);
        });
        let answer = time_map_of(all, &QUIET).unwrap();
        assert_eq!(answer.time_map, TimeMap::identity(DurMs::new(12_000)));
        assert_eq!(answer.applied, []);
    }

    #[test]
    fn a_cut_too_short_to_place_is_unplaced_with_its_reason() {
        // As `timemap_build.rs` does it: "Done." ends at 8,400, the trail keeps
        // 400 and the clip is 8,810 long. The grid point 8,766 is louder than
        // 8,800, so the trail starts at 8,800 and 10 ms remain, under `CUT_XFADE`.
        let trail = Cut::Trail {
            keep: DurMs::new(400),
        };
        let mut silence = vec![-70.0f32; 881];
        silence[876] = -20.0;
        let clip = input(vec![trail], |v| v["duration"] = json!(8_810));
        let answer = time_map_of(clip, &silence).unwrap();
        assert_eq!(answer.applied, []);
        assert_eq!(answer.time_map, TimeMap::identity(DurMs::new(8_810)));
        let json = serde_json::to_value(&answer.unplaced).unwrap();
        assert_eq!(json, json!([{ "key": "trail", "why": "too_short" }]));
    }

    #[test]
    fn a_refused_plan_or_a_bad_input_is_a_failure_detail() {
        let refused = input(vec![], |v| v["plan"]["format"] = json!(2));
        assert_eq!(time_map_of(refused, &QUIET), Err("PlanFormat"));
        let bad = input(vec![], |v| v["wordEdits"] = json!({ "01": "x" }));
        assert_eq!(time_map_of(bad, &QUIET), Err("TimeMapInput"));
        // A bad key among the restores is not an input at all.
        let value = json!({
            "transcript": transcript(), "plan": plan(vec![]), "wordEdits": {},
            "duration": 12_000, "restores": ["gap:02"], "fillers": false,
        });
        assert!(serde_json::from_value::<TimeMapInput>(value).is_err());
    }

    #[test]
    fn validate_clip_answers_the_kept_cuts_beside_validate_plans_answer() {
        let check = |plan: EditPlan| {
            let value = json!({
                "transcript": transcript(), "plan": plan, "wordEdits": {}, "duration": 12_000,
            });
            check_clip(serde_json::from_value(value).unwrap()).unwrap()
        };
        let ClipCheck::Valid { kept, cuts, .. } = check(plan(vec![gap(2), gap(4)])) else {
            panic!("refused");
        };
        assert_eq!(kept, 0);
        let keys: Vec<&str> = cuts.iter().map(|c| c.key.as_str()).collect();
        assert_eq!(keys, ["gap:2", "gap:4"]);
        // A rules plan's `Words` cut is dropped (V-7 step 1), with its reason.
        let words = Cut::Words {
            range: offcut_types::WordRange {
                start: WordIdx::new(3),
                end: WordIdx::new(4),
            },
            why: offcut_types::CutWhy::Filler,
        };
        let ClipCheck::Valid { dropped, cuts, .. } = check(plan(vec![words])) else {
            panic!("refused");
        };
        assert_eq!((dropped.len(), cuts.len()), (1, 0));
        let mut newer = plan(vec![]);
        newer.format = 2;
        assert_eq!(
            check(newer),
            ClipCheck::Refused {
                refused: "PlanFormat"
            }
        );
        let model = EditPlan {
            source: PlanSource::Model {
                provider: "test".to_owned(),
                model: "test".to_owned(),
            },
            ..plan(vec![gap(2)])
        };
        let ClipCheck::Valid { cuts, .. } = check(model) else {
            panic!("refused");
        };
        assert_eq!(cuts.len(), 1);
    }
    /// V6.6b (P295, D-691): `build_time_map`'s and `validate_clip`'s inputs may
    /// name their catalog. Absent, it is catalog 2: the answer of before
    /// (and catalog 4's, for a plan that holds none of catalog 4's own kinds).
    #[test]
    fn the_optional_catalog_absent_is_catalog_2() {
        let named = |value: &mut Value, catalog: Option<u32>| {
            if let Some(catalog) = catalog {
                value["catalog"] = json!(catalog);
            }
        };
        let map = |catalog: Option<u32>| {
            let made = input(vec![gap(2), gap(4)], |value| named(value, catalog));
            assert_eq!(made.catalog, catalog);
            time_map_of(made, &QUIET).unwrap()
        };
        let absent = map(None);
        assert_eq!(map(Some(offcut_plan::CATALOG_VERSION)), absent);
        assert_eq!(map(Some(offcut_plan::CATALOG_LOOK)), absent);
        assert_eq!(absent.applied.len(), 2);

        let clip = |stamp: u32, catalog: Option<u32>| {
            let mut plan = plan(vec![gap(2), gap(4)]);
            plan.catalog = stamp;
            let mut value = json!({
                "transcript": transcript(), "plan": plan, "wordEdits": {}, "duration": 12_000,
            });
            named(&mut value, catalog);
            check_clip(serde_json::from_value(value).unwrap()).unwrap()
        };
        let before = clip(CATALOG_VERSION, None);
        assert!(matches!(before, ClipCheck::Valid { .. }), "{before:?}");
        for catalog in [
            None,
            Some(offcut_plan::CATALOG_VERSION),
            Some(offcut_plan::CATALOG_LOOK),
        ] {
            assert_eq!(clip(CATALOG_VERSION, catalog), before, "{catalog:?}");
            // A stored plan stamped 4 is read; one stamped 3 is refused, as before.
            assert_eq!(
                clip(offcut_plan::CATALOG_LOOK, catalog),
                before,
                "{catalog:?}"
            );
            assert_eq!(
                clip(3, catalog),
                ClipCheck::Refused {
                    refused: "PlanCatalog"
                },
                "{catalog:?}"
            );
        }
    }
    #[test]
    fn open_at_speech_starts_a_late_first_word_within_150_ms_and_nothing_else_changes() {
        // V6.7 part T (P358, F8a): "We" is said at 500 ms; asked, the map opens 400 ms later.
        let plain = time_map_of(input(vec![gap(2), gap(4)], |_| {}), &QUIET).unwrap();
        let open = time_map_of(
            input(vec![gap(2), gap(4)], |v| v["openAtSpeech"] = json!(true)),
            &QUIET,
        )
        .unwrap();
        assert_eq!(
            open.time_map,
            offcut_plan::timemap::with_open_at_speech(&plain.time_map, &transcript()).unwrap()
        );
        let first = |map: &TimeMap| match map.segments().first() {
            Some(offcut_types::Segment::Source { src }) => src.start.get(),
            other => panic!("{other:?}"),
        };
        assert_eq!((first(&plain.time_map), first(&open.time_map)), (0, 400));
        assert_eq!(
            open.time_map.out_duration().get(),
            plain.time_map.out_duration().get() - 400
        );
        let said = Span {
            start: TimeMs::new(500),
            end: TimeMs::new(900),
        };
        let at = open.time_map.out_span(said).unwrap().start.get();
        assert!(at > 50 && at <= 150, "the first word at {at} ms");
        // Every later segment as built; what each cut removed the same, and the open reported as
        // the lead, so the program is still the clip less what was removed (`set_scene`'s check).
        assert_eq!(
            open.time_map.segments().get(1..),
            plain.time_map.segments().get(1..)
        );
        let lead = AppliedCut {
            key: CutKey::of(&Cut::Lead {
                keep: DurMs::new(0),
            })
            .unwrap(),
            kind: CutKind::Lead,
            removed: Span {
                start: TimeMs::new(0),
                end: TimeMs::new(400),
            },
        };
        let mut reported = plain.applied.clone();
        reported.insert(0, lead);
        assert_eq!(open.applied, reported);
        assert_eq!(open.unplaced, plain.unplaced);
        let removed = |cuts: &[AppliedCut]| -> u32 {
            cuts.iter()
                .map(|cut| cut.removed.end.get() - cut.removed.start.get())
                .sum()
        };
        assert_eq!(
            open.time_map.out_duration().get() + removed(&open.applied),
            plain.time_map.out_duration().get() + removed(&plain.applied)
        );
        // The cuts list's "keep" on the lead: the map as built.
        let kept = time_map_of(
            input(vec![gap(2), gap(4)], |v| {
                v["openAtSpeech"] = json!(true);
                v["restores"] = json!(["lead"]);
            }),
            &QUIET,
        )
        .unwrap();
        assert_eq!(kept.time_map, plain.time_map);
        // With the end card's hold: opened, then held.
        let both = time_map_of(
            input(vec![gap(2), gap(4)], |v| {
                v["openAtSpeech"] = json!(true);
                v["holdEnd"] = json!(true);
            }),
            &QUIET,
        )
        .unwrap();
        assert_eq!(
            both.time_map,
            with_end_hold(&open.time_map, END_CARD_DUR).unwrap()
        );
        // Absent or false: the map as built.
        let off = time_map_of(
            input(vec![gap(2), gap(4)], |v| v["openAtSpeech"] = json!(false)),
            &QUIET,
        )
        .unwrap();
        assert_eq!(off.time_map, plain.time_map);
    }

    #[test]
    fn open_at_speech_leaves_a_first_word_within_150_ms_as_built() {
        // V6.7 part T (P358, F8a): "We" at 150 ms: the map as built, asked or not.
        let early = |v: &mut Value| {
            v["transcript"]["words"][0]["start_ms"] = json!(150);
            v["transcript"]["sentences"][0]["start_ms"] = json!(150);
        };
        let plain = time_map_of(input(vec![gap(2)], early), &QUIET).unwrap();
        let open = time_map_of(
            input(vec![gap(2)], |v| {
                early(v);
                v["openAtSpeech"] = json!(true);
            }),
            &QUIET,
        )
        .unwrap();
        assert_eq!(open.time_map, plain.time_map);
    }
}

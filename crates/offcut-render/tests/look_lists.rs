//! V6.6b P326 (v6.6bimplementation §15.5): a render can never fail because of
//! the look. 200 seeded plans of catalog 4 over the labeled clips: every kind
//! a model writes, on random words, in a random style, with a random `Look`,
//! on a tall recording or a wide one that follows a random frame path. Each
//! plan is validated as the worker validates it and its scene is made as the
//! worker makes it; at 20 times a scene (around each kept item's start and
//! end, in the opening, and anywhere) the frame's list is one
//! `offcut_render::path_of` accepts. A list it refused would be a frame the
//! renderer answers with `Unsupported`.
//!
//! The file is here and not in `offcut-scene/tests` because `path_of` is this
//! crate's, and this crate's tests already read the scene crate's inputs.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "../../offcut-scene/tests/common/labeled.rs"]
mod labeled;
#[allow(dead_code)]
#[path = "../../offcut-scene/tests/common/scenes.rs"]
mod scenes;

use std::collections::BTreeMap;
use std::path::PathBuf;

use offcut_plan::config::END_CARD_DUR;
use offcut_plan::timemap::with_end_hold;
use offcut_plan::validate_look::{admit, quotes_as_edited, wipes_kept};
use offcut_plan::validate_moment::{anchors_mended, moments_kept};
use offcut_plan::validate_shape::frames_kept;
use offcut_plan::{CATALOG_LOOK, PlanConfig, ValidPlan, validate};
use offcut_render::scene::{DrawCmd, FontSet, Scene, SceneInput, Theme, build_scene};
use offcut_render::{DrawPath, path_of};
use offcut_types::{
    BitsPerSec, CaptionPlacement, ClipInfo, DurMs, EditPlan, EmojiId, EmojiPlace, EmphasisSize,
    EventId, EventKind, ExportProfile, FaceZone, FrameKey, FrameLayout, FramePath, Hz, IconId,
    ItemParams, Label, ListPoint, Look, NormRect, NumberForm, Orientation, OutMs, PlanItem,
    PlanSource, ProfileKind, Px, QuantityRef, Rotation, ShapeId, StyleId, TimeMap, TimeMs,
    Transcript, TransitionId, Treatment, WordIdx, WordRange, ZoomMotion, ZoomScale,
};

use scenes::Case;

/// How many plans, and how many times a scene.
const PLANS: u64 = 200;
const TIMES: usize = 20;

/// SplitMix64: the same numbers on every machine for a seed.
struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// A number under `n` (0 when `n` is 0).
    fn below(&mut self, n: u32) -> u32 {
        if n == 0 {
            0
        } else {
            (self.next() % u64::from(n)) as u32
        }
    }

    fn chance(&mut self, percent: u32) -> bool {
        self.below(100) < percent
    }

    fn pick<T: Copy>(&mut self, of: &[T]) -> T {
        of[self.below(of.len() as u32) as usize]
    }
}

const STYLES: [StyleId; 11] = [
    StyleId::Clean,
    StyleId::Bold,
    StyleId::Tech,
    StyleId::Glow,
    StyleId::Punch,
    StyleId::Solo,
    StyleId::Comic,
    StyleId::Editorial,
    StyleId::Neon,
    StyleId::Type,
    StyleId::Silk,
];

/// Catalog 4's own kinds, which a plan here draws from.
const LOOK_KINDS: [EventKind; 12] = [
    EventKind::ListBuilder,
    EventKind::NumberMoment,
    EventKind::QuoteCard,
    EventKind::Versus,
    EventKind::DefinitionCard,
    EventKind::StepTracker,
    EventKind::Timeline,
    EventKind::Checklist,
    EventKind::ShapeFrame,
    EventKind::Transition,
    EventKind::EndCard,
    EventKind::KineticMoment,
];

fn range(start: u32, end: u32) -> WordRange {
    WordRange {
        start: WordIdx::new(start),
        end: WordIdx::new(end),
    }
}

/// A label of the `count` words from `at`, letters only, at most `max` characters.
fn label(t: &Transcript, at: u32, count: u32, max: usize) -> Label {
    let text: String = t
        .words
        .iter()
        .skip(at as usize)
        .take(count as usize)
        .map(|word| {
            word.text
                .chars()
                .filter(|c| c.is_alphabetic() || *c == '\'')
                .collect::<String>()
        })
        .filter(|word| !word.is_empty())
        .collect::<Vec<_>>()
        .join(" ");
    let text: String = text.chars().take(max).collect();
    let text = text.trim().to_owned();
    Label::new(if text.is_empty() {
        "Point".to_owned()
    } else {
        text
    })
}

/// The words of a random sentence whose length is within `min..=max`, or of
/// the first such words of one that is longer; none when the clip has none.
fn sentence(rng: &mut Rng, t: &Transcript, min: u32, max: u32) -> Option<(u32, u32)> {
    for _ in 0..12 {
        let pick = rng.below(t.sentences.len() as u32) as usize;
        let words = t.sentences.get(pick)?.words;
        let (start, end) = (words.start.get(), words.end.get());
        let len = end.saturating_sub(start);
        if len >= min && len <= max {
            return Some((start, end));
        }
    }
    None
}

/// The words of one to three sentences in a row.
fn passage(rng: &mut Rng, t: &Transcript) -> (u32, u32) {
    let first = rng.below(t.sentences.len() as u32) as usize;
    let last = (first + rng.below(3) as usize).min(t.sentences.len() - 1);
    (
        t.sentences[first].words.start.get(),
        t.sentences[last].words.end.get(),
    )
}

/// `count` points at rising words of `start..end`, each labeled by its words.
fn points(rng: &mut Rng, t: &Transcript, (start, end): (u32, u32), count: u32) -> Vec<ListPoint> {
    let step = ((end - start) / count).max(1);
    let mut points = Vec::new();
    for i in 0..count {
        let at = start + i * step + rng.below(step);
        if at < end {
            points.push(ListPoint {
                at: WordIdx::new(at),
                label: label(t, at, 1 + rng.below(3), 32),
            });
        }
    }
    points
}

/// An item of `kind` as a model writes it, on words of `t`; none where the
/// clip has nothing the kind could be about (a number, a sentence short enough).
fn look_item(rng: &mut Rng, t: &Transcript, kind: EventKind) -> Option<(WordRange, ItemParams)> {
    let total = t.words.len() as u32;
    let listed = |rng: &mut Rng, max: u32| {
        let span = passage(rng, t);
        let count = 2 + rng.below(max - 1);
        (span, points(rng, t, span, count))
    };
    Some(match kind {
        EventKind::ListBuilder => {
            let ((start, end), items) = listed(rng, 6);
            let header = rng.chance(60).then(|| label(t, start, 2, 24));
            (range(start, end), ItemParams::ListBuilder { header, items })
        }
        EventKind::StepTracker => {
            let ((start, end), steps) = listed(rng, 5);
            (range(start, end), ItemParams::StepTracker { steps })
        }
        EventKind::Timeline => {
            let ((start, end), points) = listed(rng, 5);
            (range(start, end), ItemParams::Timeline { points })
        }
        EventKind::Checklist => {
            let ((start, end), items) = listed(rng, 6);
            (range(start, end), ItemParams::Checklist { items })
        }
        EventKind::NumberMoment => {
            let number = t.numbers.get(rng.below(t.numbers.len() as u32) as usize)?;
            let words = number.words;
            let text = rng
                .chance(60)
                .then(|| label(t, words.end.get(), 1 + rng.below(3), 24));
            (
                words,
                ItemParams::NumberMoment {
                    value: QuantityRef { words },
                    form: rng.pick(&NumberForm::ALL),
                    label: text,
                },
            )
        }
        EventKind::QuoteCard => {
            let (start, end) = sentence(rng, t, 3, 16)?;
            let quote = range(start, end);
            (quote, ItemParams::QuoteCard { quote })
        }
        EventKind::Versus => {
            let (start, end) = sentence(rng, t, 3, 40)?;
            let inside: Vec<QuantityRef> = t
                .numbers
                .iter()
                .filter(|n| n.words.start.get() >= start && n.words.end.get() <= end)
                .map(|n| QuantityRef { words: n.words })
                .collect();
            let (left_value, right_value) = match inside.as_slice() {
                [left, right, ..] if rng.chance(70) => (Some(*left), Some(*right)),
                _ => (None, None),
            };
            (
                range(start, end),
                ItemParams::Versus {
                    left: label(t, start, 2, 36),
                    right: label(t, start + (end - start) / 2, 2, 36),
                    left_value,
                    right_value,
                },
            )
        }
        EventKind::DefinitionCard => {
            let (start, end) = sentence(rng, t, 2, 30)?;
            (
                range(start, end),
                ItemParams::DefinitionCard {
                    term: label(t, start, 1, 24),
                    gloss: label(t, start + 1, 3 + rng.below(6), 72),
                },
            )
        }
        EventKind::ShapeFrame => {
            let (start, end) = sentence(rng, t, 3, 60)?;
            let shape = rng.pick(&ShapeId::ALL);
            (range(start, end), ItemParams::ShapeFrame { shape })
        }
        EventKind::Transition => {
            let pick = rng.below(t.sentences.len() as u32) as usize;
            let at = t.sentences.get(pick)?.words.start;
            let kind = rng.pick(&TransitionId::ALL);
            (
                range(at.get(), at.get() + 1),
                ItemParams::Transition { at, kind },
            )
        }
        EventKind::EndCard => (
            range(0, total),
            ItemParams::EndCard {
                cta: label(t, total.saturating_sub(4), 3, 32),
            },
        ),
        EventKind::KineticMoment => {
            let (start, end) = sentence(rng, t, 4, 6)?;
            let key = WordIdx::new(start + rng.below(end - start));
            let also = Some(WordIdx::new(start + rng.below(end - start)))
                .filter(|also| *also != key && rng.chance(50));
            (range(start, end), ItemParams::KineticMoment { key, also })
        }
        // The kinds of before are `old_item`'s.
        EventKind::NumberReveal
        | EventKind::ListReveal
        | EventKind::FromTo
        | EventKind::KeywordPop
        | EventKind::Emphasis
        | EventKind::IconPop
        | EventKind::PunchIn
        | EventKind::Emoji
        | EventKind::HookTitle => return None,
    })
}

/// An item of one of the kinds catalog 2 holds, as a model writes it.
fn old_item(rng: &mut Rng, t: &Transcript) -> (EventKind, WordRange, ItemParams) {
    let word = WordIdx::new(rng.below(t.words.len() as u32));
    let point = range(word.get(), word.get() + 1);
    match rng.below(5) {
        0 => (
            EventKind::Emphasis,
            point,
            ItemParams::Emphasis {
                word,
                treatment: rng.pick(&[
                    Treatment::Colour,
                    Treatment::Underline,
                    Treatment::Highlight,
                ]),
                size: rng.pick(&[EmphasisSize::Normal, EmphasisSize::Punch]),
            },
        ),
        1 => (
            EventKind::IconPop,
            point,
            ItemParams::IconPop {
                word,
                icon: rng.pick(&IconId::ALL),
            },
        ),
        2 => {
            let (start, end) = passage(rng, t);
            (
                EventKind::PunchIn,
                range(start, end),
                ItemParams::PunchIn {
                    scale: rng.pick(&[ZoomScale::Mild, ZoomScale::Strong]),
                    motion: rng.pick(&[ZoomMotion::Snap, ZoomMotion::Push]),
                },
            )
        }
        3 => (
            EventKind::KeywordPop,
            point,
            ItemParams::KeywordPop { word },
        ),
        _ => (
            EventKind::Emoji,
            point,
            ItemParams::Emoji {
                word,
                emoji: rng.pick(&EmojiId::ALL),
                place: rng.pick(&[EmojiPlace::Beside, EmojiPlace::Under, EmojiPlace::Big]),
            },
        ),
    }
}

/// A model's plan of catalog 4 for `t`: often a hook, three to six kinds of
/// the look (`first` always among them, so every kind is tried in turn), and
/// some items of the kinds of before.
fn plan_of(rng: &mut Rng, t: &Transcript, first: EventKind) -> EditPlan {
    let mut plan = EditPlan::empty_rules(CATALOG_LOOK);
    plan.source = PlanSource::Model {
        provider: "deepseek".to_owned(),
        model: "test".to_owned(),
    };
    let mut items: Vec<(EventKind, WordRange, ItemParams)> = Vec::new();
    if rng.chance(50) {
        plan.extras.hook = Some(label(t, 0, 4, 40));
        let whole = range(0, t.words.len() as u32);
        items.push((
            EventKind::HookTitle,
            whole,
            ItemParams::HookTitle { accent: 0 },
        ));
    }
    let mut kinds = vec![first];
    for _ in 0..2 + rng.below(4) {
        kinds.push(rng.pick(&LOOK_KINDS));
    }
    // The text moment's rule keeps few (a line of 4 to 6 words with room around
    // it): it is tried more often, so that it is drawn in more than a few plans.
    if rng.chance(40) {
        kinds.push(EventKind::KineticMoment);
    }
    for kind in kinds {
        if let Some((anchors, params)) = look_item(rng, t, kind) {
            items.push((kind, anchors, params));
        }
    }
    for _ in 0..rng.below(6) {
        items.push(old_item(rng, t));
    }
    plan.items = items
        .into_iter()
        .zip(9_000u64..)
        .map(|((kind, anchors, params), id)| PlanItem {
            id: EventId::new(id),
            kind,
            anchors,
            params,
            confidence: None,
        })
        .collect();
    plan
}

/// `plan` as the worker keeps it (`look_api.rs`): the anchors mended, the
/// stamp admitted, `validate` under catalog 4's config, the quotes as edited,
/// then the transition's rule and the text moment's.
fn kept(plan: EditPlan, case: &Case) -> ValidPlan {
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let edits = &case.edit.word_edits;
    let plan = admit(anchors_mended(plan, &case.transcript));
    let (valid, _) = validate(plan, &case.transcript, edits, &cfg).unwrap();
    let quoted = quotes_as_edited(valid, &case.transcript, edits);
    let (quoted, _) = wipes_kept(quoted);
    let (quoted, _) = frames_kept(quoted);
    let (kept, _) = moments_kept(quoted, &case.transcript);
    kept
}

/// The recording a scene is staged on: tall, or wide with a path of shots.
struct Stage {
    clip: ClipInfo,
    frame: FramePath,
}

fn clip(length: u32, wide: bool) -> ClipInfo {
    let (width, height) = if wide { (1920, 1080) } else { (1080, 1920) };
    ClipInfo {
        duration: DurMs::new(length),
        display_width: Px::new(width),
        display_height: Px::new(height),
        rotation: Rotation::R0,
        orientation: if wide {
            Orientation::Landscape
        } else {
            Orientation::Portrait
        },
        is_vfr: false,
        video_codec_string: "avc1.640028".to_owned(),
        audio_codec_string: "mp4a.40.2".to_owned(),
        audio_sample_rate: Hz::new(48_000),
        audio_channels: 2,
    }
}

/// A shot's layout: the speaker alone (with a face read or without), the
/// whole picture over its fill, or a screen over a window.
fn layout(rng: &mut Rng) -> (FrameLayout, Option<FaceZone>) {
    let face = FaceZone {
        eyes_y: 0.42,
        mouth_y: 0.62,
        height: 0.55,
    };
    match rng.below(4) {
        0 => (FrameLayout::Single, None),
        1 => (FrameLayout::Single, Some(face)),
        2 => (FrameLayout::Fit, None),
        _ => (
            FrameLayout::Split {
                top: NormRect {
                    x: 0.0,
                    y: 0.0,
                    w: 1.0,
                    h: 1.0,
                },
                bottom: NormRect {
                    x: 0.70,
                    y: 0.60,
                    w: 0.25,
                    h: 0.35,
                },
                cover: None,
            },
            None,
        ),
    }
}

fn stage(rng: &mut Rng, length: u32) -> Stage {
    if rng.chance(40) {
        return Stage {
            clip: clip(length, false),
            frame: FramePath::none(),
        };
    }
    let mut starts = vec![0];
    for _ in 0..rng.below(3) {
        starts.push(1_000 + rng.below(length.saturating_sub(1_000)));
    }
    starts.sort_unstable();
    starts.dedup();
    let keys = starts
        .into_iter()
        .map(|at| {
            let (layout, zone) = layout(rng);
            FrameKey {
                at: TimeMs::new(at),
                cx: 0.3 + rng.below(40) as f32 / 100.0,
                cut: true,
                layout,
                zone,
            }
        })
        .collect();
    Stage {
        clip: clip(length, true),
        frame: FramePath::from_stored(keys),
    }
}

/// The scene of `case` as the worker makes it (`scene_api.rs`): built, given
/// the edit's look, its frame path, then its opening.
fn scene_of(case: &Case, stage: &Stage, map: &TimeMap, (width, watermark): (u32, bool)) -> Scene {
    let scene = build_scene(SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip: &stage.clip,
        profile: &ExportProfile {
            kind: ProfileKind::Creator,
            width: Px::new(width),
            height: Px::new(width * 16 / 9),
            watermark,
            video_bitrate: BitsPerSec::new(8_000_000),
            audio_bitrate: BitsPerSec::new(160_000),
        },
        time_map: map,
        theme: &Theme::default_for(case.edit.style),
        fonts: &FontSet::embedded(),
    })
    .unwrap();
    let look = case.edit.look;
    scene
        .with_look(look)
        .with_frame_path(&stage.frame, &stage.clip, case.edit.crop_offset)
        .with_reveal(look, case.edit.enhance.motion)
}

/// `TIMES` instants of a program `length` long: the opening, each kept item's
/// first and last 350 ms and its middle, then anywhere.
fn instants(rng: &mut Rng, plan: &ValidPlan, length: u32) -> Vec<u32> {
    let mut times = vec![rng.below(400)];
    for item in plan.items() {
        let (start, end) = (item.span.start.get(), item.span.end.get());
        times.push(start + rng.below(350));
        times.push(end.saturating_sub(rng.below(350)));
        times.push(start + (end.saturating_sub(start)) / 2);
    }
    // Which of an item's instants are kept is the seed's choice too.
    while times.len() > TIMES {
        let drop = rng.below(times.len() as u32) as usize;
        times.swap_remove(drop);
    }
    while times.len() < TIMES {
        times.push(rng.below(length));
    }
    times
        .into_iter()
        .map(|t| t.min(length.saturating_sub(1)))
        .collect()
}

fn names() -> Vec<String> {
    let folder = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/labeled");
    let mut names: Vec<String> = std::fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .filter(|path| path.extension().is_some_and(|ext| ext == "json"))
        .map(|path| path.file_stem().unwrap().to_str().unwrap().to_owned())
        .collect();
    names.sort();
    names
}

#[test]
fn every_list_of_200_seeded_plans_is_one_the_renderer_draws() {
    let names = names();
    assert!(names.len() >= 30, "{} labeled clips", names.len());
    let mut kept_in: BTreeMap<String, u32> = BTreeMap::new();
    let (mut simple, mut layered, mut frosted, mut masked, mut held) = (0u32, 0u32, 0u32, 0u32, 0);
    let mut refused: Vec<String> = Vec::new();
    for seed in 0..PLANS {
        let mut rng = Rng(seed);
        let name = &names[seed as usize % names.len()];
        let style = rng.pick(&STYLES);
        let look = Look {
            progress_bar: rng.chance(50),
            reveal: rng.chance(50),
            glass: rng.chance(50),
        };
        let place = rng.pick(&[0.0, 0.15, 0.5, 0.55, 1.0]);
        let motion = rng.chance(80);
        let mut case = labeled::case(name, |edit, _| {
            edit.style = style;
            edit.look = look;
            edit.caption_position = CaptionPlacement::new(place).unwrap();
            edit.enhance.motion = motion;
        });
        let first = LOOK_KINDS[seed as usize % LOOK_KINDS.len()];
        case.plan = kept(plan_of(&mut rng, &case.transcript, first), &case);
        let mut kinds: Vec<String> = case
            .plan
            .items()
            .iter()
            .map(|item| format!("{:?}", item.kind))
            .collect();
        kinds.sort();
        kinds.dedup();
        for kind in &kinds {
            *kept_in.entry(kind.clone()).or_default() += 1;
        }
        // As the page asks (P315): a plan that keeps an end card ends in its hold.
        let played = TimeMap::identity(DurMs::new(case.length));
        let ends_held = case
            .plan
            .items()
            .iter()
            .any(|item| item.kind == EventKind::EndCard);
        let map = if ends_held {
            held += 1;
            with_end_hold(&played, END_CARD_DUR).unwrap()
        } else {
            played
        };
        let stage = stage(&mut rng, case.length);
        let width = rng.pick(&[1080, 720]);
        let scene = scene_of(&case, &stage, &map, (width, rng.chance(30)));
        let length = scene.duration().get();
        for t in instants(&mut rng, &case.plan, length) {
            let list = scene.frame_at(OutMs::new(t));
            let has = |want: fn(&DrawCmd) -> bool| list.cmds.iter().any(want);
            frosted += u32::from(has(|cmd| matches!(cmd, DrawCmd::Frost { .. })));
            masked += u32::from(has(|cmd| {
                matches!(cmd, DrawCmd::Video { mask: Some(_), .. })
            }));
            match path_of(&list, (width, width * 16 / 9)) {
                Ok(DrawPath::Simple) => simple += 1,
                Ok(DrawPath::Layered) => layered += 1,
                Err(error) => refused.push(format!(
                    "seed {seed} ({name}, {style:?}, {look:?}, {} keys, {width} wide) at {t} ms: \
                     {error:?}; kept {kinds:?}",
                    stage.frame.keys().len()
                )),
            }
        }
    }
    println!(
        "look_lists: {PLANS} plans, {} lists: {simple} simple, {layered} layered \
         ({frosted} with a frost, {masked} with a mask); {held} end in a hold; kept in plans: \
         {kept_in:?}",
        simple + layered
    );
    assert_eq!(refused, Vec::<String>::new(), "lists the renderer refuses");
    assert_eq!(simple + layered, PLANS as u32 * TIMES as u32);
    // The property is not empty: every kind of the look is kept in plans, and
    // both of the renderer's paths, the frost and the mask are met.
    for kind in LOOK_KINDS {
        let plans = kept_in.get(&format!("{kind:?}")).copied().unwrap_or(0);
        assert!(plans >= 5, "{kind:?} is kept in {plans} plans");
    }
    assert!(simple > 200 && layered > 200, "{simple} and {layered}");
    assert!(frosted > 20 && masked > 5, "{frosted} and {masked}");
}

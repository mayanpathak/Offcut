//! V6.10 P537 (v6.10implementation D-1113, D-1114, §7.2, §7.3): the brand's
//! font. Which texts it reaches in each style and which keep the face they
//! have; every letter `covers` answers for is in each of the four faces, in
//! upper case too; and no visual is lost because of it: with titles and card
//! values too wide for a face, and over 200 seeded plans.
//!
//! The plan generator is `sound_lists.rs`'s, copied: that file is a V6.7
//! test (frozen, D-770).

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "common/all_kinds.rs"]
mod all_kinds;
#[path = "common/hook.rs"]
mod hook;
#[allow(dead_code)]
#[path = "common/inputs.rs"]
mod inputs;
#[allow(dead_code)]
#[path = "common/labeled.rs"]
mod labeled;
#[allow(dead_code)]
#[path = "common/look.rs"]
mod look;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;

use offcut_plan::config::END_CARD_DUR;
use offcut_plan::timemap::with_end_hold;
use offcut_plan::validate_look::{admit, quotes_as_edited, wipes_kept};
use offcut_plan::validate_moment::{anchors_mended, moments_kept};
use offcut_plan::validate_shape::frames_kept;
use offcut_plan::{CATALOG_LOOK, PlanConfig, ValidPlan, validate};
use offcut_scene::brand::{self, BrandFont, covers, fonts};
use offcut_scene::layout::shape;
use offcut_scene::{DrawCmd, FontKey, FontSet, Scene, SceneInput, Theme, build_scene};
use offcut_types::{
    BitsPerSec, CaptionPlacement, ClipInfo, DurMs, EditPlan, EmojiId, EmojiPlace, EmphasisSize,
    EventId, EventKind, ExportProfile, Hz, IconId, ItemParams, Label, ListPoint, NumberForm,
    Orientation, OutMs, PlanItem, PlanSource, ProfileKind, Px, QuantityRef, Rotation, ShapeId,
    StyleId, TimeMap, Transcript, TransitionId, Treatment, WordIdx, WordRange, ZoomMotion,
    ZoomScale,
};

use scenes::Case;

const FONTS: [(BrandFont, FontKey); 4] = [
    (BrandFont::Heavy, FontSet::HEAVY),
    (BrandFont::Narrow, FontSet::CONDENSED),
    (BrandFont::Comic, FontSet::COMIC),
    (BrandFont::Slanted, FontSet::SERIF),
];

/// How many plans.
const PLANS: u64 = 200;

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

/// The words of a random sentence whose length is within `min..=max`; none
/// when the clip has none.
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
/// clip has nothing the kind could be about.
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
/// the look (`first` always among them), and some items of the kinds of before.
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

/// `plan` as the worker keeps it (`look_api.rs`).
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

/// The recording: tall, or wide.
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

/// The scene of `case` with `set`'s faces, made by `make`.
fn scene_with(
    (case, clip, map): (&Case, &ClipInfo, &TimeMap),
    set: &FontSet,
    make: impl Fn(SceneInput<'_>) -> Result<Scene, offcut_scene::SceneError>,
) -> Scene {
    make(SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip,
        profile: &ExportProfile {
            kind: ProfileKind::Creator,
            width: Px::new(1080),
            height: Px::new(1920),
            watermark: false,
            video_bitrate: BitsPerSec::new(8_000_000),
            audio_bitrate: BitsPerSec::new(160_000),
        },
        time_map: map,
        theme: &Theme::default_for(case.edit.style),
        fonts: set,
    })
    .unwrap()
}

/// How many visuals of each kind the scene holds. Its tracks are its own:
/// they are read from its `Debug` text, where each stands as `Kind(`.
fn visuals(scene: &Scene) -> BTreeMap<&'static str, usize> {
    let text = format!("{scene:?}");
    [
        "NumberReveal(",
        "ListReveal(",
        "FromTo(",
        "KeywordPop(",
        "PunchIn(",
        "Emphasis(",
        "Emoji(",
        "BigEmoji(",
        "IconPop(",
        "HookTitle(",
        "ListBuilder(",
        "NumberMoment(",
        "QuoteCard(",
        "Versus(",
        "EndCard(",
        "DefinitionCard(",
        "StepTracker(",
        "Timeline(",
        "Checklist(",
        "KineticMoment(",
        "ShapeFrame(",
        "Transition(",
    ]
    .into_iter()
    .map(|kind| (kind, text.matches(kind).count()))
    .collect()
}

/// The kinds `a` has fewer of than `b`.
fn lost(a: &Scene, b: &Scene) -> Vec<&'static str> {
    let (a, b) = (visuals(a), visuals(b));
    b.into_iter()
        .filter(|(kind, count)| a[kind] < *count)
        .map(|(kind, _)| kind)
        .collect()
}

/// The texts of the frames at `at`, each with whether it is set in `face`.
fn in_face(scene: &Scene, at: &[u32], face: FontKey) -> BTreeSet<(String, bool)> {
    let own = FontSet::embedded();
    let mut texts = BTreeSet::new();
    for t in at {
        for cmd in scene.frame_at(OutMs::new(*t)).cmds {
            if let DrawCmd::GlyphRun { font, text, .. } = cmd
                && !text.trim().is_empty()
                && font != FontSet::EMOJI
            {
                let same = scene.fonts().get(font) == own.get(face);
                texts.insert((text, same));
            }
        }
    }
    texts
}

/// The texts of `case` in the brand's font, and those that are not.
fn split(
    case: &Case,
    map: &TimeMap,
    at: &[u32],
    font: BrandFont,
    face: FontKey,
) -> [Vec<String>; 2] {
    let scene = scene_with(
        (case, &clip(case.length, false), map),
        &fonts(Some(font)),
        build_scene,
    );
    let texts = in_face(&scene, at, face);
    [true, false].map(|brand| {
        texts
            .iter()
            .filter(|(_, same)| *same == brand)
            .map(|(text, _)| text.clone())
            .collect()
    })
}

#[test]
fn a_font_is_two_faces_in_place_of_two() {
    let own = FontSet::embedded();
    assert_eq!(fonts(None), own);
    for (font, face) in FONTS {
        let set = fonts(Some(font));
        for key in 0..12 {
            let key = FontKey(key);
            let from = if [FontKey(1), FontKey(4)].contains(&key) {
                face
            } else {
                key
            };
            assert_eq!(set.get(key), own.get(from), "{font:?} {key:?}");
        }
    }
}

/// §7.2, the column "Brand font": the captions of Clean, Bold, Glow and Type.
#[test]
fn the_captions_of_four_styles_are_in_the_brands_font() {
    for (font, face) in FONTS {
        // Editorial's key word is in the italic serif in any case.
        for style in STYLES {
            let sentences = ["We kept every quiet word.", inputs::TAIL];
            let case = scenes::written("captions", &sentences, BTreeMap::new(), |edit, _| {
                edit.style = style;
            });
            let map = TimeMap::identity(DurMs::new(case.length));
            let at: Vec<u32> = (3..18).map(|i| i * 100).collect();
            let [brand, other] = split(&case, &map, &at, font, face);
            let reached = matches!(
                style,
                StyleId::Clean | StyleId::Bold | StyleId::Glow | StyleId::Type
            );
            // Punch, Solo, Comic, Editorial and Neon are set in one of the
            // four faces as their own: only that one can look like "reached".
            let its_own =
                Theme::default_for(style).font(offcut_scene::styles::spec(style).font) == face;
            if reached || its_own {
                assert!(
                    !brand.is_empty() && other.is_empty(),
                    "{style:?} {font:?} {other:?}"
                );
            } else {
                assert!(
                    brand.is_empty() && !other.is_empty(),
                    "{style:?} {font:?} {brand:?}"
                );
            }
        }
    }
}

/// §7.2, the row "All": the opening title in every style, Tech too.
#[test]
fn the_opening_title_is_in_the_brands_font_in_every_style() {
    for (font, face) in FONTS {
        for style in STYLES {
            let case = titled("The edit that gave me evenings", 5, style);
            let map = TimeMap::identity(DurMs::new(case.length));
            let [brand, other] = split(&case, &map, &[1_200], font, face);
            assert!(!brand.is_empty(), "{style:?} {font:?}");
            assert_eq!(other, Vec::<String>::new(), "{style:?} {font:?}");
        }
    }
}

fn titled(title: &str, accent: u8, style: StyleId) -> Case {
    let sentences = ["We kept every quiet word.", inputs::TAIL];
    let case = scenes::written("title", &sentences, BTreeMap::new(), |edit, _| {
        edit.style = style;
    });
    hook::with_hook(case, title, accent, Vec::new())
}

/// D-1113: headings and numbers set in the display face change; the quote
/// card, the text moment and a list's items do not, nor any card of Tech.
/// Solo's captions have a face of their own, so what is in the brand's font
/// is the card's. Comic: a face neither style has.
#[test]
fn a_cards_heading_and_number_change_and_its_items_do_not() {
    let (font, face) = FONTS[2];
    // (the card, all that is in the brand's font, some of what is not).
    let rows: [(&look::LookInput, &[&str], &[&str]); 11] = [
        (
            &look::LIST_BUILDER,
            &["1", "2", "3", "3 reasons"],
            &["It is cheap", "It is fast", "It is simple"],
        ),
        (&look::NUMBER_MOMENT, &["3,000 hours"], &["editing by hand"]),
        (&look::NUMBER_MOMENT_BAR, &["72%"], &["of viewers stay"]),
        (
            &look::QUOTE_CARD,
            &[],
            &["The work only pays when you", "keep showing up"],
        ),
        (
            &look::VERSUS,
            &["12 hours", "3 hours", "VS"],
            &["By hand", "In a batch"],
        ),
        (
            &look::DEFINITION_CARD,
            &["Batching"],
            &["Doing every edit of one kind at once"],
        ),
        (&look::STEP_TRACKER, &["1", "2", "3"], &["Post"]),
        (&look::TIMELINE, &[], &["Spring: started"]),
        (&look::CHECKLIST, &[], &["Hook works"]),
        (&look::KINETIC_MOMENT, &[], &["nobody", "tells"]),
        (&look::END_CARD, &["Follow for more"], &[]),
    ];
    for (input, changed, kept) in rows {
        for style in [StyleId::Solo, StyleId::Tech] {
            let case = look::look_case(input, style);
            let map = look::held_map(&case);
            let end = case.plan.items()[0].span.end.get();
            let [brand, other] = split(&case, &map, &[end + 300, end + 1_000], font, face);
            let changed: &[&str] = if style == StyleId::Tech { &[] } else { changed };
            // A count that still runs, "2,871 hours", is a number too.
            let brand: BTreeSet<&str> = brand.iter().map(String::as_str).collect();
            assert_eq!(
                brand,
                changed.iter().copied().collect(),
                "{style:?} {}",
                input.name
            );
            for text in kept {
                assert!(
                    other.iter().any(|t| t == text),
                    "{style:?} {} {other:?}",
                    input.name
                );
            }
        }
    }
}

/// What `covers` holds, by asking it: Latin-1 and the marks beyond it.
fn letters() -> Vec<char> {
    (0..0x2300)
        .filter_map(char::from_u32)
        .filter(|c| covers(&c.to_string()))
        .collect()
}

#[test]
fn every_covered_letter_and_its_upper_case_is_in_each_face() {
    let own = FontSet::embedded();
    let letters = letters();
    // 95 + 96 - 3 of Latin-1, the 15 marks, and two joiners.
    assert_eq!(letters.len(), 95 + 93 + 15 + 2, "{letters:?}");
    let glyphs = |text: &str, key| {
        let runs = shape(text, key, 64.0, &own).unwrap();
        let faces: Vec<FontKey> = runs.iter().map(|run| run.font).collect();
        let ids: Vec<u32> = runs.iter().flat_map(|r| &r.glyphs).map(|g| g.id).collect();
        (faces, ids)
    };
    for (font, face) in FONTS {
        for c in &letters {
            if [0x200D, 0x20E3].contains(&u32::from(*c)) {
                continue;
            }
            for text in [c.to_string(), c.to_uppercase().collect()] {
                let (faces, ids) = glyphs(&text, face);
                assert!(
                    !ids.is_empty() && !ids.contains(&0) && faces.iter().all(|f| *f == face),
                    "{font:?} {text:?} {faces:?} {ids:?}"
                );
            }
        }
        // An emoji is the emoji face's, alone and joined.
        for text in [
            "\u{1F600}",
            "\u{2764}\u{FE0F}",
            "\u{1F468}\u{200D}\u{1F4BB}",
            "1\u{FE0F}\u{20E3}",
        ] {
            assert!(covers(text), "{text}");
            let (faces, ids) = glyphs(text, face);
            assert!(
                !ids.is_empty() && !ids.contains(&0) && faces == [FontSet::EMOJI],
                "{font:?} {text:?} {faces:?} {ids:?}"
            );
        }
    }
    // Every emoji `covers` names is in the emoji face.
    let emoji: Vec<char> = (0x2300..0x20000)
        .filter_map(char::from_u32)
        .filter(|c| covers(&c.to_string()) && u32::from(*c) != 0xFE0F)
        .collect();
    assert!(emoji.len() > 1_300, "{}", emoji.len());
    for c in emoji {
        let (faces, ids) = glyphs(&c.to_string(), FontSet::HEAVY);
        assert!(
            faces == [FontSet::EMOJI] && !ids.is_empty() && !ids.contains(&0),
            "U+{:X}",
            u32::from(c)
        );
    }
}

#[test]
fn a_letter_a_face_lacks_is_not_covered() {
    for text in [
        "\u{20B9}50",
        "z\u{142}oty",
        "\u{440}\u{443}\u{431}\u{43B}\u{44C}",
        "\u{928}\u{92E}\u{938}\u{94D}\u{924}\u{947}",
        "co\u{AD}operate",
        "\u{FF}",
        "\u{B5}m",
        "e\u{301}",
        "\u{2605}",
        "\u{2192}",
        "a\nb",
        "\u{E000}",
    ] {
        assert!(!covers(text), "{text:?}");
    }
    for text in [
        "",
        "It's \u{201C}50 %\u{201D} \u{2013} caf\u{E9}, stra\u{DF}e, \u{20AC}9\u{2026}",
    ] {
        assert!(covers(text), "{text:?}");
    }
}

/// Audit 2, A2-1: an accent word is at least 96 lp high in a room of 900.
#[test]
fn a_title_or_a_card_too_wide_for_a_font_is_still_shown() {
    let mut said = Vec::new();
    for (font, _) in FONTS {
        let set = fonts(Some(font));
        for (title, accent) in [
            ("Communication wins", 0),
            ("Why entrepreneurs quit", 1),
            ("Take responsibility now", 1),
            ("Communication entrepreneurs responsibility", 2),
        ] {
            let case = titled(title, accent, StyleId::Clean);
            let map = TimeMap::identity(DurMs::new(case.length));
            let on = (&case, &clip(case.length, false), &map);
            let plain = scene_with(on, &FontSet::embedded(), build_scene);
            let kept = scene_with(on, &set, brand::build);
            assert_eq!(lost(&kept, &plain), Vec::<&str>::new(), "{font:?} {title}");
            let alone = lost(&scene_with(on, &set, build_scene), &plain);
            assert_eq!(kept.fonts() == plain.fonts(), !alone.is_empty());
            if !alone.is_empty() {
                assert_eq!(alone, ["HookTitle("], "{font:?} {title}");
                said.push(format!("{font:?} {title:?}"));
            }
        }
        for input in [
            &look::NUMBER_MOMENT,
            &look::VERSUS,
            &look::DEFINITION_CARD,
            &look::LIST_BUILDER,
            &look::END_CARD,
        ] {
            for style in STYLES {
                let case = look::look_case(input, style);
                let map = look::held_map(&case);
                let on = (&case, &clip(case.length, false), &map);
                let plain = scene_with(on, &FontSet::embedded(), build_scene);
                let kept = scene_with(on, &set, brand::build);
                assert_eq!(
                    lost(&kept, &plain),
                    Vec::<&str>::new(),
                    "{font:?} {}",
                    input.name
                );
                if kept.fonts() == plain.fonts() {
                    said.push(format!("{font:?} {style:?} {}", input.name));
                }
            }
        }
    }
    println!("brand_font: Offcut's font kept for {said:?}");
    assert!(!said.is_empty(), "no title here is too wide for a font");
}

/// What `seeds` gave: how many keep Offcut's font, for each of the four,
/// the visuals the brand's would have lost, and how many have a title.
fn seeded(seeds: impl Iterator<Item = u64>) -> ([u32; 4], BTreeMap<String, u32>, u32) {
    let names = names();
    let own = FontSet::embedded();
    let mut gave_way = [0u32; 4];
    let mut because: BTreeMap<String, u32> = BTreeMap::new();
    let mut titles = 0u32;
    for seed in seeds {
        let mut rng = Rng(seed);
        let name = &names[seed as usize % names.len()];
        let style = rng.pick(&STYLES);
        // The numbers the look would take, so that a seed is `sound_lists.rs`'s plan.
        if !rng.chance(25) {
            for _ in 0..3 {
                rng.chance(50);
            }
        }
        let place = rng.pick(&[0.0, 0.15, 0.5, 0.55, 1.0]);
        let motion = rng.chance(80);
        let mut case = labeled::case(name, |edit, _| {
            edit.style = style;
            edit.caption_position = CaptionPlacement::new(place).unwrap();
            edit.enhance.motion = motion;
        });
        let first = LOOK_KINDS[seed as usize % LOOK_KINDS.len()];
        case.plan = kept(plan_of(&mut rng, &case.transcript, first), &case);
        let played = TimeMap::identity(DurMs::new(case.length));
        let ends_held = case
            .plan
            .items()
            .iter()
            .any(|item| item.kind == EventKind::EndCard);
        let map = if ends_held {
            with_end_hold(&played, END_CARD_DUR).unwrap()
        } else {
            played
        };
        let clip = clip(case.length, rng.chance(60));
        let on = (&case, &clip, &map);
        let plain = scene_with(on, &own, build_scene);
        titles += u32::from(visuals(&plain)["HookTitle("] > 0);
        if seed % 10 == 0 {
            assert_eq!(scene_with(on, &own, brand::build), plain, "seed {seed}");
        }
        for ((font, _), count) in FONTS.into_iter().zip(&mut gave_way) {
            let set = fonts(Some(font));
            let kept = scene_with(on, &set, brand::build);
            assert_eq!(
                lost(&kept, &plain),
                Vec::<&str>::new(),
                "seed {seed} {font:?}"
            );
            if kept.fonts() == &own {
                *count += 1;
                for kind in lost(&scene_with(on, &set, build_scene), &plain) {
                    *because.entry(format!("{font:?} {kind}")).or_default() += 1;
                }
            }
        }
    }
    (gave_way, because, titles)
}

#[test]
fn no_visual_of_200_seeded_plans_is_lost_in_any_font() {
    // Four threads: a debug build takes a minute on one.
    let parts: Vec<_> = std::thread::scope(|scope| {
        let threads: Vec<_> = (0..4u64)
            .map(|part| scope.spawn(move || seeded((part..PLANS).step_by(4))))
            .collect();
        threads.into_iter().map(|t| t.join().unwrap()).collect()
    });
    let gave_way = [0, 1, 2, 3].map(|font| parts.iter().map(|p| p.0[font]).sum::<u32>());
    let because: Vec<_> = parts.iter().flat_map(|p| &p.1).collect();
    let titles: u32 = parts.iter().map(|p| p.2).sum();
    println!(
        "brand_font: {PLANS} plans, {titles} with an opening title; Offcut's font kept for \
         [Heavy, Narrow, Comic, Slanted] {gave_way:?}, because of {because:?}"
    );
    assert!(
        gave_way.iter().all(|n| *n * 4 <= PLANS as u32),
        "{gave_way:?}"
    );
}

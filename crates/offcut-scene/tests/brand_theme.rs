//! V6.10 P536 (v6.10implementation D-1111, D-1112, §7.1, §7.2): a kit's
//! colours on the scene's drawing lists. The colours are the drawn ones of
//! `fixtures/brand/colors.json`, which the page's test reads too. In all 11
//! styles, with captions in every state and with every card: a text reads
//! at 4.5 : 1 or more on what is drawn under it, where that is a flat colour
//! (its outline, a pill, a panel); the second colour is on key words, on the
//! words the plan marks and on highlighted numbers, but not while they are
//! said (D-1154), and nowhere else; without a kit the theme and the lists
//! are today's.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "common/all_kinds.rs"]
mod all_kinds;
#[path = "common/boxes.rs"]
#[allow(dead_code)]
mod boxes;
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
#[path = "common/model.rs"]
mod model;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use offcut_scene::brand::{hex, theme};
use offcut_scene::motion::PILL_SLIDE_MS;
use offcut_scene::styles::spec;
use offcut_scene::theme::Role;
use offcut_scene::{
    DisplayList, DrawCmd, FontSet, Rect, Rgba, Scene, SceneInput, Theme, build_scene,
};
use offcut_types::{
    BitsPerSec, ClipInfo, DurMs, EmphasisSize, EventId, EventKind, ExportProfile, Hz, ItemParams,
    Orientation, OutMs, PlanItem, ProfileKind, Px, Rotation, StyleId, TimeMap, Treatment, WordIdx,
    WordRange,
};

use scenes::Case;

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

/// The least contrast of a text on a flat colour under it (WCAG AA).
const READS: f64 = 4.5;
/// The case that ends on its key word, "brutal", and holds no other item.
const KEY_WORD: &str = "key_word";
/// An alpha from which a colour under a text counts as flat: the panels' 85%.
const FLAT: u8 = 200;

struct Row {
    chosen: String,
    drawn: Rgba,
}

/// The fixture both sides read.
fn fixture() -> Vec<Row> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/brand/colors.json");
    let read: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
    let text = |row: &serde_json::Value, key: &str| row[key].as_str().unwrap().to_owned();
    read["colors"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| Row {
            chosen: text(row, "chosen"),
            drawn: hex(&text(row, "drawn")).unwrap(),
        })
        .collect()
}

/// Twelve drawn colours, no two the same: the darkest that are allowed, and
/// the ones today's styles have.
fn colours() -> Vec<Rgba> {
    let mut seen: Vec<Rgba> = Vec::new();
    for row in fixture() {
        if !seen.contains(&row.drawn) {
            seen.push(row.drawn);
        }
    }
    assert!(seen.len() >= 12, "{}", seen.len());
    seen.truncate(12);
    seen
}

fn luminance(c: Rgba) -> f64 {
    let linear = |v: u8| {
        let v = f64::from(v) / 255.0;
        if v <= 0.04045 {
            v / 12.92
        } else {
            ((v + 0.055) / 1.055).powf(2.4)
        }
    };
    0.2126 * linear(c.r) + 0.7152 * linear(c.g) + 0.0722 * linear(c.b)
}

fn contrast(a: Rgba, b: Rgba) -> f64 {
    let (a, b) = (luminance(a), luminance(b));
    (a.max(b) + 0.05) / (a.min(b) + 0.05)
}

fn build(case: &Case, map: &TimeMap, theme: &Theme) -> Scene {
    build_scene(SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip: &ClipInfo {
            duration: DurMs::new(case.length),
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
            kind: ProfileKind::Creator,
            width: Px::new(1080),
            height: Px::new(1920),
            watermark: false,
            video_bitrate: BitsPerSec::new(8_000_000),
            audio_bitrate: BitsPerSec::new(160_000),
        },
        time_map: map,
        theme,
        fonts: &FontSet::embedded(),
    })
    .unwrap()
}

/// What is drawn in the test: V4's kinds, V6.2's with a hook, V6.6b's cards
/// and moments; each with its map and the instants it is looked at.
fn drawn_cases(style: StyleId) -> Vec<(Case, TimeMap, Vec<u32>)> {
    let mut cases = Vec::new();
    for input in &inputs::INPUTS {
        let case = inputs::case(input, style, BTreeMap::new());
        let map = TimeMap::identity(DurMs::new(case.length));
        cases.push((case, map, input.at.to_vec()));
    }
    // A key word is in the main colour while it is said and in the second one after it, while its
    // page is still up: in every style here, because the sentence ends ("brutal" ends at 2,410 ms).
    let sentences = ["The first week felt *brutal*.", inputs::TAIL];
    let case = scenes::written(KEY_WORD, &sentences, BTreeMap::new(), |edit, _| {
        edit.style = style;
    });
    let map = TimeMap::identity(DurMs::new(case.length));
    cases.push((case, map, vec![2_100, 2_480]));
    for input in [
        &look::LIST_BUILDER,
        &look::NUMBER_MOMENT,
        &look::NUMBER_MOMENT_BAR,
        &look::QUOTE_CARD,
        &look::VERSUS,
        &look::DEFINITION_CARD,
        &look::STEP_TRACKER,
        &look::TIMELINE,
        &look::CHECKLIST,
        &look::KINETIC_MOMENT,
        &look::END_CARD,
    ] {
        let case = look::look_case(input, style);
        let map = look::held_map(&case);
        let at = look::instants(&case, input).to_vec();
        cases.push((case, map, at));
    }
    let case = all_kinds::reference(style);
    let map = TimeMap::identity(DurMs::new(case.length));
    // The hook, then the captions and their marks, twice a second.
    let at = (0..case.length / 500).map(|i| i * 500 + 250).collect();
    cases.push((case, map, at));
    cases
}

/// The flat colour a run is read against: its outline, or the topmost solid
/// shape under all of it. `None` over the picture, or in a glow.
fn under(cmds: &[DrawCmd], at: usize) -> Option<Rgba> {
    let DrawCmd::GlyphRun { stroke, .. } = &cmds[at] else {
        return None;
    };
    if let Some(stroke) = stroke
        && stroke.width > 0.0
        && stroke.color.a >= FLAT
    {
        return Some(stroke.color);
    }
    let run = boxes::bounds(&cmds[at])?;
    // The middle half of the run: a pill's round ends leave its corners bare.
    let middle = Rect {
        x: run.x + run.w * 0.25,
        y: run.y + run.h * 0.4,
        w: run.w * 0.5,
        h: run.h * 0.2,
    };
    cmds[..at].iter().rev().find_map(|cmd| match cmd {
        DrawCmd::FillRect { rect, color, .. } if boxes::inside(middle, *rect) => {
            (color.a >= FLAT).then_some(*color)
        }
        DrawCmd::FillPath { color, .. }
            if boxes::bounds(cmd).is_some_and(|b| boxes::inside(middle, b)) =>
        {
            (color.a >= FLAT).then_some(*color)
        }
        DrawCmd::FillRect { .. }
        | DrawCmd::FillPath { .. }
        | DrawCmd::GlyphRun { .. }
        | DrawCmd::PushLayer { .. }
        | DrawCmd::PopLayer
        | DrawCmd::Video { .. }
        | DrawCmd::Image { .. }
        | DrawCmd::Backdrop { .. }
        | DrawCmd::Frost { .. } => None,
    })
}

#[test]
fn the_fixture_reads_the_same_on_both_sides() {
    let ink = Theme::default_for(StyleId::Clean).stroke;
    for row in fixture() {
        assert!(contrast(row.drawn, ink) >= 6.5, "{}", row.chosen);
        assert_eq!(hex(&row.chosen.to_uppercase()), hex(&row.chosen));
    }
}

#[test]
fn hex_takes_six_digits_and_nothing_else() {
    let c = hex("#0A1f5c").unwrap();
    assert_eq!((c.r, c.g, c.b, c.a), (10, 31, 92, 255));
    for bad in [
        "", "#", "0a1f5c", "#0a1f5", "#0a1f5cc", "#0a1f5g", "#+a1f5c", "#abc", "red", "#éa1f5",
    ] {
        assert_eq!(hex(bad), None, "{bad:?}");
    }
}

#[test]
fn only_the_two_accents_of_a_style_change() {
    let (main, second) = (hex("#6989d0").unwrap(), hex("#ffff00").unwrap());
    for style in STYLES {
        let own = Theme::default_for(style);
        assert_eq!(theme(style, None, None), own);
        // A second colour alone changes nothing.
        assert_eq!(theme(style, None, Some(second)), own);
        let one = theme(style, Some(main), None);
        assert_eq!((one.accent, one.accent_alt), (main, main));
        assert_eq!((own.marked, one.marked), (None, None));
        let two = theme(style, Some(main), Some(second));
        assert_eq!((two.accent, two.accent_alt), (main, second));
        assert_eq!(two.marked, Some(second));
        let back = Theme {
            accent: own.accent,
            accent_alt: own.accent_alt,
            marked: own.marked,
            ..two
        };
        assert_eq!(back, own);
    }
}

#[test]
fn every_text_reads_on_what_is_flat_under_it() {
    let colours = colours();
    let (mut looked, mut on_accent, mut worst) = (0u32, 0u32, (f64::MAX, String::new()));
    let mut bad = BTreeSet::new();
    for style in STYLES {
        for (case, map, at) in drawn_cases(style) {
            for main in &colours {
                let scene = build(&case, &map, &theme(style, Some(*main), None));
                for t in &at {
                    let list = scene.frame_at(OutMs::new(*t));
                    for (i, cmd) in list.cmds.iter().enumerate() {
                        let DrawCmd::GlyphRun {
                            fill, stroke, text, ..
                        } = cmd
                        else {
                            continue;
                        };
                        // A word's shadow is stroked in its own colour: no text to read.
                        let shadow = stroke.is_some_and(|stroke| stroke.color == *fill);
                        if fill.a < 255 || shadow || text.trim().is_empty() {
                            continue;
                        }
                        let Some(flat) = under(&list.cmds, i) else {
                            continue;
                        };
                        looked += 1;
                        on_accent += u32::from(flat == *main);
                        let read = contrast(*fill, flat);
                        if read < worst.0 {
                            worst = (
                                read,
                                format!("{style:?} {} {text:?} {fill:?} on {flat:?}", case.name),
                            );
                        }
                        if read < READS {
                            bad.insert(format!(
                                "{style:?} {} at {t}: {text:?} {fill:?} on {flat:?}: {read:.2}",
                                case.name
                            ));
                        }
                    }
                }
            }
        }
    }
    println!(
        "{looked} texts on a flat colour, {on_accent} on the accent; the lowest {:.2}: {}",
        worst.0, worst.1
    );
    assert!(looked > 10_000 && on_accent > 100, "{looked} {on_accent}");
    assert!(
        bad.is_empty(),
        "{} unreadable:\n{}",
        bad.len(),
        bad.iter().take(20).cloned().collect::<Vec<_>>().join("\n")
    );
}

/// The texts whose command differs between two lists of one layout, and how
/// many flat shapes (a highlight's block, an underline) do; anything else
/// that differs, or differs in more than its colour, fails.
fn recoloured(a: &DisplayList, b: &DisplayList, what: &str) -> (BTreeSet<String>, usize) {
    assert_eq!(a.cmds.len(), b.cmds.len(), "{what}");
    let (mut texts, mut shapes) = (BTreeSet::new(), 0);
    for (a, b) in a.cmds.iter().zip(&b.cmds) {
        if a == b {
            continue;
        }
        match (a, b) {
            (
                DrawCmd::GlyphRun {
                    font,
                    size,
                    glyphs,
                    transform,
                    text,
                    ..
                },
                DrawCmd::GlyphRun {
                    font: f,
                    size: s,
                    glyphs: g,
                    transform: m,
                    text: t,
                    ..
                },
            ) => {
                // Its colours only: the same letters at the same place.
                assert_eq!(
                    (font, size, glyphs, transform, text),
                    (f, s, g, m, t),
                    "{what}"
                );
                texts.insert(text.trim().to_lowercase());
            }
            (
                DrawCmd::FillRect { rect, radius, .. },
                DrawCmd::FillRect {
                    rect: r, radius: k, ..
                },
            ) => {
                assert_eq!((rect, radius), (r, k), "{what}");
                shapes += 1;
            }
            _ => panic!("{what}: {} changed", boxes::describe(a)),
        }
    }
    (texts, shapes)
}

/// The caption words of `case` that may have the second colour: a key word,
/// a word the plan marks, and a word that shows a number.
fn may_be_second(case: &Case) -> BTreeSet<String> {
    let said = |word: WordIdx| {
        let word = &case.transcript.words[word.get() as usize];
        word.text.to_lowercase()
    };
    let of_plan = case
        .plan
        .items()
        .iter()
        .filter(|item| matches!(item.kind, EventKind::Emphasis | EventKind::KeywordPop))
        .map(|item| said(item.anchors.start));
    let numbers = case.transcript.numbers.iter().flat_map(|number| {
        let shown = number.quantity.display.to_lowercase();
        (number.words.start.get()..number.words.end.get())
            .map(|word| said(WordIdx::new(word)))
            .chain([shown])
    });
    of_plan.chain(numbers).collect()
}

#[test]
fn the_second_colour_is_on_key_words_marked_words_and_numbers_only() {
    let main = hex("#6989d0").unwrap();
    let [one, two] = ["#ffff00", "#3ddc84"].map(|c| hex(c).unwrap());
    let mut shapes = 0;
    for style in STYLES {
        assert_eq!(spec(style).pop, Role::AccentAlt, "{style:?}");
        let mut popped = BTreeSet::new();
        for (case, map, at) in drawn_cases(style) {
            let scenes = [one, two].map(|s| build(&case, &map, &theme(style, Some(main), Some(s))));
            let allowed = may_be_second(&case);
            for t in &at {
                let [a, b] = [0, 1].map(|i| scenes[i].frame_at(OutMs::new(*t)));
                let what = format!("{style:?} {} at {t}", case.name);
                let (texts, marks) = recoloured(&a, &b, &what);
                // A run may be a part of its word: its letters without the full stop.
                assert!(
                    texts
                        .iter()
                        .all(|text| allowed.iter().any(|word| word.contains(text.as_str()))),
                    "{what}: {texts:?}, not of {allowed:?}"
                );
                // Only the case with an underline and a highlight has a shape in it.
                assert!(marks == 0 || case.name == "a01-scriptA", "{what}: {marks}");
                shapes += marks;
                if case.name == KEY_WORD {
                    popped.extend(texts);
                }
            }
        }
        // "brutal", with the full stop of the sentence it ends.
        assert!(
            !popped.is_empty() && popped.iter().all(|t| "brutal.".contains(t.as_str())),
            "{style:?}: the key word has the second colour: {popped:?}"
        );
    }
    // In some styles an instant falls on an underline or a block after its word was said; the
    // test below looks at every one of them.
    assert!(shapes > 0);
}

/// The marked word of a case below, and what marks it.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Marked {
    By(Treatment),
    Number,
}

/// A sentence that ends on its marked word, "brutal", or on a number, so that
/// the word stands on its page after it was said in every style; the word.
fn marked_case(style: StyleId, marked: Marked) -> (Case, usize) {
    let first = match marked {
        Marked::By(_) => "The first week felt brutal.",
        Marked::Number => "My whole street has 40.",
    };
    let case = scenes::written("marked", &[first, inputs::TAIL], BTreeMap::new(), |e, _| {
        e.style = style;
    });
    let items = match marked {
        Marked::By(treatment) => vec![PlanItem {
            id: EventId::new(1),
            kind: EventKind::Emphasis,
            anchors: WordRange {
                start: WordIdx::new(4),
                end: WordIdx::new(5),
            },
            params: ItemParams::Emphasis {
                word: WordIdx::new(4),
                treatment,
                size: EmphasisSize::Normal,
            },
            confidence: None,
        }],
        Marked::Number => Vec::new(),
    };
    let case = model::with_model_items(case, items);
    (case, 4)
}

/// Whether anything in `list` is in `colour`, whatever its opacity.
fn uses(list: &DisplayList, colour: Rgba) -> bool {
    let is = |c: &Rgba| (c.r, c.g, c.b) == (colour.r, colour.g, colour.b);
    list.cmds.iter().any(|cmd| match cmd {
        DrawCmd::GlyphRun { fill, stroke, .. } => {
            is(fill) || stroke.as_ref().is_some_and(|s| is(&s.color))
        }
        DrawCmd::FillRect { color, .. } | DrawCmd::FillPath { color, .. } => is(color),
        DrawCmd::PushLayer { .. }
        | DrawCmd::PopLayer
        | DrawCmd::Video { .. }
        | DrawCmd::Image { .. }
        | DrawCmd::Backdrop { .. }
        | DrawCmd::Frost { .. } => false,
    })
}

/// D-1154, in every style and for each kind of mark: in the first colour while
/// the word is said, in the second one after it; with one colour only, in that
/// one; and without a brand never in the style's own second accent.
#[test]
fn a_marked_word_and_a_number_are_in_the_second_colour_but_not_while_they_are_said() {
    let [main, second] = ["#6989d0", "#3ddc85"].map(|c| hex(c).unwrap());
    let all = [
        Marked::By(Treatment::Colour),
        Marked::By(Treatment::Underline),
        Marked::By(Treatment::Highlight),
        Marked::Number,
    ];
    for style in STYLES {
        for marked in all {
            let (case, word) = marked_case(style, marked);
            let what = format!("{style:?} {marked:?}");
            let map = TimeMap::identity(DurMs::new(case.length));
            let said = &case.transcript.words[word];
            let (from, to) = (said.start_ms.get(), said.end_ms.get());
            let next = case.transcript.words[word + 1].start_ms.get();
            let scene = |theme: &Theme| build(&case, &map, theme);
            let two = scene(&theme(style, Some(main), Some(second)));
            let one = scene(&theme(style, Some(main), None));
            let own = Theme::default_for(style);
            let none = scene(&own);
            let (mut during, mut after) = (0, 0);
            for t in (from..next).step_by(20) {
                let [two, one, none] =
                    [&two, &one, &none].map(|scene| scene.frame_at(OutMs::new(t)));
                assert!(!uses(&one, second), "{what} at {t}");
                // Bold's orange, Neon's pink: key words only, as before.
                if style != StyleId::Silk && own.accent_alt != own.accent {
                    assert!(!uses(&none, own.accent_alt), "{what} at {t}: no brand");
                }
                if style == StyleId::Silk {
                    // A stack page has no look for the spoken word: its key word and its
                    // numbers have their colour from the first frame.
                    let shown = !uses(&two, main);
                    assert!(shown, "{what} at {t}");
                    during += 1;
                    after += u32::from(uses(&two, second) && uses(&one, main));
                } else if t < to {
                    // Clean's pill slides over the word before it is on it (`quiet`).
                    let sliding = style == StyleId::Clean && t < from + PILL_SLIDE_MS;
                    assert!(sliding || !uses(&two, second), "{what} at {t}: being said");
                    // Solo's spoken word is white, with a line or a block in the first colour;
                    // Type writes its word letter by letter, with none on its first frame.
                    let letters = matches!(marked, Marked::Number | Marked::By(Treatment::Colour));
                    let bare = style == StyleId::Solo || (style == StyleId::Type && t == from);
                    let shown = !(letters && bare);
                    assert_eq!(uses(&two, main), shown, "{what} at {t}: being said");
                    during += 1;
                } else if uses(&two, second) {
                    assert!(!uses(&two, main), "{what} at {t}: after it");
                    // The same frame in one colour, and without a brand.
                    assert!(uses(&one, main) && uses(&none, own.accent), "{what} at {t}");
                    after += 1;
                } else {
                    // The page has gone: nothing of the mark is left in any of them.
                    assert!(!uses(&two, main) && !uses(&one, main), "{what} at {t}");
                }
            }
            assert!(during > 3 && after > 3, "{what}: {during} {after}");
        }
    }
}

#[test]
fn without_a_kit_every_list_is_todays() {
    for style in STYLES {
        for (case, map, at) in drawn_cases(style) {
            let own = build(&case, &map, &Theme::default_for(style));
            let none = build(&case, &map, &theme(style, None, None));
            for t in at {
                assert_eq!(own.frame_at(OutMs::new(t)), none.frame_at(OutMs::new(t)));
            }
        }
    }
}

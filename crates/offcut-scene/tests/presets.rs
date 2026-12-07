//! The six presets (V6.6b, v6.6bimplementation D-678): Punch, Solo, Comic,
//! Editorial, Neon and Type, each drawn at one instant of one fixed chunk,
//! exactly (a snapshot a preset), and what each one's row promises: its
//! pages, its face, Editorial's mixed pair, Type's glyphs.
//!
//! The chunk is `common/inputs.rs`' KeywordPop input, "The first week felt
//! *brutal* for everyone.", which `display_list_snapshots.rs` (frozen) draws
//! in the styles of before: "felt" 1,640-1,940 ms, "brutal" 2,020-2,410 ms
//! with its KeywordPop, "for" from 2,490 ms. `offcut-render`'s goldens draw
//! the same six frames.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

// Its `case` and its KeywordPop input are used here.
#[allow(dead_code)]
#[path = "common/inputs.rs"]
mod inputs;
#[path = "common/scenes.rs"]
mod scenes;

use std::collections::{BTreeMap, BTreeSet};

use offcut_scene::layout::shape;
use offcut_scene::safe_area::{ZoneId, zone};
use offcut_scene::styles::{TYPE_STAGGER_MS, spec};
use offcut_scene::{DisplayList, DrawCmd, FontKey, FontSet, Theme};
use offcut_types::{CaptionPlacement, OutMs, StyleId};

use inputs::{INPUTS, case, style_name};

const PRESETS: [StyleId; 6] = [
    StyleId::Punch,
    StyleId::Solo,
    StyleId::Comic,
    StyleId::Editorial,
    StyleId::Neon,
    StyleId::Type,
];

/// 90 ms into "brutal": its KeywordPop at its peak, the word being spoken.
const DURING: u32 = 2_110;
/// "brutal" said and at rest, "for" being spoken.
const AFTER: u32 = 2_600;
/// "felt" being spoken: "brutal" is not yet, so nothing of its pop moves it.
const BEFORE: u32 = 1_700;

/// The KeywordPop input's frame in `style` at `t`, 1080 wide.
fn frame(style: StyleId, t: u32) -> DisplayList {
    let case = case(&INPUTS[3], style, BTreeMap::new());
    scenes::build(&case, 1080).frame_at(OutMs::new(t))
}

/// Each glyph run's text, face and where its transform puts it, in the
/// order drawn.
fn runs(list: &DisplayList) -> Vec<(String, FontKey, f32)> {
    list.cmds
        .iter()
        .filter_map(|cmd| {
            if let DrawCmd::GlyphRun {
                text,
                font,
                transform,
                ..
            } = cmd
            {
                Some((text.clone(), *font, transform.m[4]))
            } else {
                None
            }
        })
        .collect()
}

/// The texts drawn, each once.
fn texts(list: &DisplayList) -> BTreeSet<String> {
    runs(list).into_iter().map(|(text, _, _)| text).collect()
}

/// The faces drawn in.
fn faces(list: &DisplayList) -> BTreeSet<u16> {
    runs(list).into_iter().map(|(_, font, _)| font.0).collect()
}

fn set(words: &[&str]) -> BTreeSet<String> {
    words.iter().map(|word| (*word).to_owned()).collect()
}

#[test]
fn each_preset_at_one_instant_of_the_fixed_chunk() {
    for style in PRESETS {
        let name = format!("{}_keyword", style_name(style));
        insta::assert_json_snapshot!(name, frame(style, DURING));
    }
}

#[test]
fn a_word_page_preset_shows_its_page_and_nothing_else() {
    // Seven words at three a page are three, two and two: "felt brutal" is
    // the page of the instant. Solo shows the spoken word alone.
    assert_eq!(
        texts(&frame(StyleId::Punch, DURING)),
        set(&["FELT", "BRUTAL"])
    );
    assert_eq!(
        texts(&frame(StyleId::Comic, DURING)),
        set(&["FELT", "BRUTAL"])
    );
    assert_eq!(
        texts(&frame(StyleId::Neon, DURING)),
        set(&["felt", "brutal"])
    );
    assert_eq!(texts(&frame(StyleId::Solo, DURING)), set(&["BRUTAL"]));
    // The page after: "for everyone.", and Solo's "FOR".
    assert_eq!(
        texts(&frame(StyleId::Punch, AFTER)),
        set(&["FOR", "EVERYONE."])
    );
    assert_eq!(texts(&frame(StyleId::Solo, AFTER)), set(&["FOR"]));
}

#[test]
fn each_preset_sets_its_captions_in_the_face_of_its_row() {
    // Keys of `FontSet::embedded()`: Montserrat Black 5, Anton 6, Bangers 7,
    // the italic serif 8, Inter 700 0, Inter 800 4.
    let rows = [
        (StyleId::Punch, vec![5]),
        (StyleId::Solo, vec![6]),
        (StyleId::Comic, vec![7]),
        (StyleId::Editorial, vec![0, 8]),
        (StyleId::Neon, vec![5]),
        (StyleId::Type, vec![4]),
    ];
    for (style, want) in rows {
        let got: Vec<u16> = faces(&frame(style, DURING)).into_iter().collect();
        assert_eq!(got, want, "{style:?}");
    }
    // No style of before draws in one of the four faces of V6.6b.
    for style in [StyleId::Clean, StyleId::Bold, StyleId::Tech, StyleId::Glow] {
        let got = faces(&frame(style, AFTER));
        assert!(got.iter().all(|key| *key < 5), "{style:?}: {got:?}");
    }
}

#[test]
fn editorial_sets_its_keyword_in_the_serif_and_keeps_the_line_whole() {
    // Its chunk is "The first week" over "felt brutal".
    let list = frame(StyleId::Editorial, BEFORE);
    let drawn = runs(&list);
    // The mixed pair: "brutal" in the italic serif, every other word in
    // Inter 700.
    for (text, font, _) in &drawn {
        let want = if text == "brutal" { 8 } else { 0 };
        assert_eq!(font.0, want, "{text}");
    }
    assert!(drawn.iter().any(|(text, _, _)| text == "brutal"));

    // It starts a space after the word before it, and the line ends where
    // it ends: the line was laid out again around the serif word's width.
    let (style, fonts) = (spec(StyleId::Editorial), FontSet::embedded());
    let theme = Theme::default_for(StyleId::Editorial);
    let width = |text: &str, key: u16| -> f32 {
        shape(text, FontKey(key), style.size, &fonts)
            .unwrap()
            .iter()
            .map(|run| run.width)
            .sum()
    };
    assert_eq!(theme.font(style.font), FontKey(0));
    // The last drawing of each word is its fill, at its place.
    let x_of = |word: &str| {
        drawn
            .iter()
            .rev()
            .find(|(text, _, _)| text == word)
            .map(|(_, _, x)| *x)
            .unwrap()
    };
    let (felt, brutal) = (x_of("felt"), x_of("brutal"));
    let gap = brutal - felt - width("felt", 0);
    assert!((gap - width(" ", 0)).abs() < 0.01, "{gap}");
    // Its width is the serif's, not Inter's.
    assert!((width("brutal", 8) - width("brutal", 0)).abs() > 1.0);

    // Still centred across the caption block: the line "felt brutal" begins
    // and ends the same distance from its edges.
    let block = zone(ZoneId::Caption, CaptionPlacement::bottom());
    let end = brutal + width("brutal", 8);
    let (left, right) = (felt - block.x, block.x + block.w - end);
    assert!((left - right).abs() < 0.01, "{left} {right}");
}

#[test]
fn editorial_with_its_keyword_switched_off_is_all_inter() {
    let mut case = case(&INPUTS[3], StyleId::Editorial, BTreeMap::new());
    let id = case.plan.items()[0].id;
    case.edit.event_overrides.insert(id, false);
    let list = scenes::build(&case, 1080).frame_at(OutMs::new(BEFORE));
    assert_eq!(faces(&list).into_iter().collect::<Vec<u16>>(), [0]);
    assert!(texts(&list).contains("brutal"));
}

#[test]
fn type_brings_each_word_in_glyph_by_glyph_as_it_is_spoken() {
    // 90 ms into "brutal": its first glyphs are in or on their way, one
    // `GlyphRun` a glyph, and the words not yet spoken are not drawn.
    let during = texts(&frame(StyleId::Type, DURING));
    assert!(!during.contains("brutal") && !during.contains("for"));
    let coming: BTreeSet<&str> = during
        .iter()
        .map(String::as_str)
        .filter(|text| text.chars().count() == 1)
        .collect();
    let started = (DURING - 2_020) / TYPE_STAGGER_MS + 1;
    assert_eq!(coming.len() as u32, started.min(6), "{during:?}");
    // The words said before it are whole.
    assert!(during.contains("felt"), "{during:?}");
    // Once it is in, the word is one run again; "for" is on its way.
    let after = texts(&frame(StyleId::Type, AFTER));
    assert!(after.contains("brutal") && !after.contains("for"));
}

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

// Silk (V6.6b, D-701 to D-706; P311h): the eleventh style, of stack pages.
// Its page of the instant is "felt" over "Brutal": "The first week felt
// brutal" is five words before the key word, shared three and two.

#[test]
fn silk_at_one_instant_of_the_fixed_chunk() {
    // 90 ms into "brutal": "FELT" has moved up, the key word is coming up
    // from below with its trail, under them their shadows, the dark edge
    // and the key word's glow.
    insta::assert_json_snapshot!("silk_keyword", frame(StyleId::Silk, DURING));
}

#[test]
fn silk_shows_its_page_line_by_line_with_the_key_word_in_the_script_face() {
    // Keys of `FontSet::embedded()`: the script face 9, Inter 400 10.
    // "felt" being spoken: the page's first line, alone.
    let before = frame(StyleId::Silk, BEFORE);
    assert_eq!(texts(&before), set(&["FELT"]));
    assert_eq!(faces(&before).into_iter().collect::<Vec<u16>>(), [10]);
    // "brutal" being spoken: one more line, the key word with a capital and
    // small letters in the script face, drawn after the line above it.
    let during = frame(StyleId::Silk, DURING);
    assert_eq!(texts(&during), set(&["FELT", "Brutal"]));
    assert_eq!(faces(&during).into_iter().collect::<Vec<u16>>(), [9, 10]);
    let last = runs(&during).pop().unwrap();
    assert_eq!((last.0.as_str(), last.1), ("Brutal", FontKey(9)));
    // The key word ended its page: the next starts with "for", alone.
    let after = frame(StyleId::Silk, AFTER);
    assert_eq!(texts(&after), set(&["FOR"]));
    // The page before it was "The first week": three lines once all said.
    let first = frame(StyleId::Silk, 1_500);
    assert_eq!(texts(&first), set(&["THE", "FIRST", "WEEK"]));
    // With the keyword switched off, the page is shared as plain words are
    // and no line is in the script face.
    let mut case = case(&INPUTS[3], StyleId::Silk, BTreeMap::new());
    let id = case.plan.items()[0].id;
    case.edit.event_overrides.insert(id, false);
    let scene = scenes::build(&case, 1080);
    for t in (0..4_000).step_by(100) {
        let got = faces(&scene.frame_at(OutMs::new(t)));
        assert!(!got.contains(&9), "{t}: {got:?}");
    }
}

#[test]
fn no_frame_of_silk_holds_a_layer_with_no_clip() {
    // TE-45: a layer with no clip is the whole canvas to the renderer. From
    // the first frame to after the last word, every 40 ms.
    let case = case(&INPUTS[3], StyleId::Silk, BTreeMap::new());
    let scene = scenes::build(&case, 1080);
    let mut captions = 0;
    for t in (0..7_000).step_by(40) {
        let list = scene.frame_at(OutMs::new(t));
        for cmd in &list.cmds {
            assert!(
                !matches!(cmd, DrawCmd::PushLayer { clip: None, .. }),
                "{t}: {cmd:?}"
            );
        }
        captions += runs(&list).len();
    }
    assert!(captions > 0);
}

#[test]
fn a_tap_on_silk_finds_the_word_that_is_drawn_there() {
    use offcut_scene::Hit;
    use offcut_types::WordIdx;

    let case = case(&INPUTS[3], StyleId::Silk, BTreeMap::new());
    let scene = scenes::build(&case, 1080);
    let (felt, brutal) = (WordIdx::new(3), WordIdx::new(4));
    let (alone, both) = (OutMs::new(BEFORE), OutMs::new(2_300));
    // "felt" alone stands on the page's last baseline, where "brutal" will
    // rest: a tap there finds "felt", and "brutal" has no box yet.
    let low = scene.word_box(alone, felt).unwrap();
    assert_eq!(scene.word_box(alone, brutal), None);
    let centre = (low.x + low.w / 2.0, low.y + low.h / 2.0);
    assert_eq!(scene.hit(alone, centre.0, centre.1), Some(Hit::Word(felt)));
    // Once "brutal" has landed, "felt" is up by a line and the same point
    // is on "brutal".
    let up = scene.word_box(both, felt).unwrap();
    assert!(up.y < low.y - 40.0, "{up:?} {low:?}");
    assert_eq!(scene.hit(both, centre.0, centre.1), Some(Hit::Word(brutal)));
    let up_centre = (up.x + up.w / 2.0, up.y + up.h / 2.0);
    assert_eq!(
        scene.hit(both, up_centre.0, up_centre.1),
        Some(Hit::Word(felt))
    );
    // What the page mirrors for its tests: the lines that stand, the key
    // word in Silk's warm yellow.
    let texts = |t: OutMs| -> Vec<String> {
        scene
            .caption_words(t)
            .into_iter()
            .map(|(text, _)| text)
            .collect()
    };
    assert_eq!(texts(alone), ["FELT"]);
    assert_eq!(texts(both), ["FELT", "Brutal"]);
    let theme = Theme::default_for(StyleId::Silk);
    let fills: Vec<_> = scene
        .caption_words(both)
        .into_iter()
        .map(|(_, fill)| fill)
        .collect();
    assert_eq!(fills, [theme.text, theme.accent_alt]);
}

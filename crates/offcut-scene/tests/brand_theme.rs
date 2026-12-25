//! V6.10 P536 (v6.10implementation D-1111, D-1112, §7.1, §7.2): a kit's
//! colours on the scene's drawing lists. The colours are the drawn ones of
//! `fixtures/brand/colors.json`, which the page's test reads too. In all 11
//! styles, with captions in every state and with every card: a text reads
//! at 4.5 : 1 or more on what is drawn under it, where that is a flat colour
//! (its outline, a pill, a panel); the second colour is on key words only;
//! without a kit the theme and the lists are today's.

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
#[path = "common/scenes.rs"]
mod scenes;

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use offcut_scene::brand::{hex, theme};
use offcut_scene::styles::spec;
use offcut_scene::theme::Role;
use offcut_scene::{
    DisplayList, DrawCmd, FontSet, Rect, Rgba, Scene, SceneInput, Theme, build_scene,
};
use offcut_types::{
    BitsPerSec, ClipInfo, DurMs, ExportProfile, Hz, Orientation, OutMs, ProfileKind, Px, Rotation,
    StyleId, TimeMap,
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
        assert!(contrast(row.drawn, ink) >= 5.5, "{}", row.chosen);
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
        let two = theme(style, Some(main), Some(second));
        assert_eq!((two.accent, two.accent_alt), (main, second));
        let back = Theme {
            accent: own.accent,
            accent_alt: own.accent_alt,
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

/// The texts whose command differs between two lists of one layout; anything
/// but a glyph run that differs fails.
fn recoloured(a: &DisplayList, b: &DisplayList, what: &str) -> BTreeSet<String> {
    assert_eq!(a.cmds.len(), b.cmds.len(), "{what}");
    let mut texts = BTreeSet::new();
    for (a, b) in a.cmds.iter().zip(&b.cmds) {
        if a == b {
            continue;
        }
        let (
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
        ) = (a, b)
        else {
            panic!("{what}: {} changed", boxes::describe(a));
        };
        // Its colours only: the same letters at the same place.
        assert_eq!(
            (font, size, glyphs, transform, text),
            (f, s, g, m, t),
            "{what}"
        );
        texts.insert(text.to_lowercase());
    }
    texts
}

#[test]
fn the_second_colour_is_on_key_words_only() {
    let main = hex("#6989d0").unwrap();
    let [one, two] = ["#ffff00", "#3ddc84"].map(|c| hex(c).unwrap());
    for style in STYLES {
        assert_eq!(spec(style).pop, Role::AccentAlt, "{style:?}");
        let mut popped = BTreeSet::new();
        for (case, map, at) in drawn_cases(style) {
            let scenes = [one, two].map(|s| build(&case, &map, &theme(style, Some(main), Some(s))));
            let mut here = BTreeSet::new();
            for t in &at {
                let [a, b] = [0, 1].map(|i| scenes[i].frame_at(OutMs::new(*t)));
                here.extend(recoloured(
                    &a,
                    &b,
                    &format!("{style:?} {} at {t}", case.name),
                ));
            }
            if case.name == KEY_WORD || case.name == "keyword_pop" {
                popped.extend(here);
            } else if case.name != "a01-scriptA" {
                assert_eq!(here, BTreeSet::new(), "{style:?} {}", case.name);
            }
        }
        // "brutal", with the full stop of the sentence it ends.
        let word = "brutal.";
        assert!(
            !popped.is_empty(),
            "{style:?}: the key word has the second colour"
        );
        assert!(
            popped.iter().all(|t| word.contains(t.trim())),
            "{style:?}: {popped:?}"
        );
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

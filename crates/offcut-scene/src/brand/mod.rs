//! V6.10 (v6.10implementation D-1112, §6.2): a person's brand as the scene
//! takes it. A kit is a theme in which one or two roles have another colour;
//! every other role stays the style's. The colours come here already made
//! readable by the page (D-1111, `fixtures/brand/colors.json`): what is
//! given is what is drawn.

use offcut_types::{EventKind, StyleId};
use serde::{Deserialize, Serialize};

use crate::display_list::{FontKey, Rgba};
use crate::events::EventTrack;
use crate::fonts::FontSet;
use crate::theme::Theme;
use crate::{Scene, SceneError, SceneInput, build_scene};

pub mod logo;

/// The brand's font, one of Offcut's own (AC-2). "Modern", the fifth of the
/// form, is the absence of one: Inter, as today.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BrandFont {
    Heavy,
    Narrow,
    Comic,
    Slanted,
}

impl BrandFont {
    /// The key of the face in the embedded set.
    const fn face(self) -> FontKey {
        match self {
            BrandFont::Heavy => FontSet::HEAVY,
            BrandFont::Narrow => FontSet::CONDENSED,
            BrandFont::Comic => FontSet::COMIC,
            BrandFont::Slanted => FontSet::SERIF,
        }
    }
}

/// The two faces a brand's font takes the place of (D-1113): Inter 800, the
/// display face of the captions, the opening title and the cards' headings
/// and numbers, and Inter 900. Everything else has a face of its own.
const REPLACED: [FontKey; 2] = [FontKey(4), FontKey(1)];

/// "#rrggbb", in either case, as an opaque colour; `None` for anything else.
pub fn hex(value: &str) -> Option<Rgba> {
    let digits = value.strip_prefix('#')?;
    if digits.len() != 6 || !digits.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    let [_, r, g, b] = u32::from_str_radix(digits, 16).ok()?.to_be_bytes();
    Some(Rgba::opaque([r, g, b]))
}

/// The theme of `style` with the kit's colours: `main` is the accent,
/// `second` the colour of key words, of the words the plan marks and of
/// highlighted numbers (D-1154), or `main` without one (AC-3). Without
/// `main` the style's own theme; a second colour alone changes nothing.
pub fn theme(style: StyleId, main: Option<Rgba>, second: Option<Rgba>) -> Theme {
    let own = Theme::default_for(style);
    match main {
        Some(main) => Theme {
            accent: main,
            accent_alt: second.unwrap_or(main),
            marked: second,
            ..own
        },
        None => own,
    }
}

/// The embedded faces with the brand's in place of two of them (D-1113);
/// without one, the embedded faces.
pub fn fonts(font: Option<BrandFont>) -> FontSet {
    let own = FontSet::embedded();
    match font {
        Some(font) => REPLACED
            .into_iter()
            .fold(own, |set, key| set.with_face(key, font.face())),
        None => own,
    }
}

/// `build_scene(input)`, and with a brand's font the same scene with
/// Offcut's own faces beside it: that one is the answer when the brand's
/// could not be built or shows fewer visuals of any one kind (D-1113). A
/// layout whose text does not fit its room draws nothing, and a wider face
/// must not take a visual away.
pub fn build(input: SceneInput<'_>) -> Result<Scene, SceneError> {
    build_by(&input, build_scene)
}

fn build_by(
    input: &SceneInput<'_>,
    mut make: impl FnMut(SceneInput<'_>) -> Result<Scene, SceneError>,
) -> Result<Scene, SceneError> {
    let own = FontSet::embedded();
    let with = |fonts| SceneInput { fonts, ..*input };
    if input.fonts.same_faces(&own) {
        return make(with(input.fonts));
    }
    match (make(with(input.fonts)), make(with(&own))) {
        (Ok(brand), Ok(plain)) if shows_less(&brand, &plain) => Ok(plain),
        (Ok(brand), _) => Ok(brand),
        (Err(_), plain) => plain,
    }
}

/// Whether `a` has fewer visuals than `b` of any one kind, or fewer emoji.
fn shows_less(a: &Scene, b: &Scene) -> bool {
    let of = |tracks: &[EventTrack], kind: EventKind| {
        tracks.iter().filter(|track| track.kind() == kind).count()
    };
    a.emojis.len() < b.emojis.len()
        || b.tracks
            .iter()
            .any(|track| of(&a.tracks, track.kind()) < of(&b.tracks, track.kind()))
}

/// Whether every brand font has every character of `text`, and its upper
/// case, which some styles draw (§7.3). An emoji is drawn by the emoji face
/// beside any font.
pub fn covers(text: &str) -> bool {
    text.chars()
        .flat_map(|c| std::iter::once(c).chain(c.to_uppercase()))
        .all(covered)
}

fn covered(c: char) -> bool {
    let code = u32::from(c);
    match code {
        // Latin-1 without what a face lacks, or lacks the upper case of.
        0xAD | 0xB5 | 0xFF => false,
        0x20..=0x7E | 0xA0..=0xFE => true,
        // The marks of the four files beyond Latin-1.
        0x2013 | 0x2014 | 0x2018..=0x201A | 0x201C..=0x201E | 0x2022 | 0x2026 => true,
        0x2039 | 0x203A | 0x20AC | 0x2122 | 0x2212 => true,
        // What joins emoji: ZWJ, the keycap, the emoji variation.
        0x200D | 0x20E3 | 0xFE0F => true,
        _ => {
            let (ranges, _) = EMOJI.as_chunks::<2>();
            ranges.iter().any(|[a, b]| (*a..=*b).contains(&code))
        }
    }
}

/// The emoji `NotoEmoji-Variable.ttf` holds: each range's first and last.
const EMOJI: [u32; 270] = [
    0x231A, 0x231B, 0x2328, 0x2328, 0x23CF, 0x23CF, 0x23E9, 0x23F3, 0x23F8, 0x23FA, 0x25AA, 0x25AB,
    0x25B6, 0x25B6, 0x25C0, 0x25C0, 0x25FB, 0x25FE, 0x2600, 0x2604, 0x260E, 0x260E, 0x2611, 0x2611,
    0x2614, 0x2615, 0x2618, 0x2618, 0x261D, 0x261D, 0x2620, 0x2620, 0x2622, 0x2623, 0x2626, 0x2626,
    0x262A, 0x262A, 0x262E, 0x262F, 0x2638, 0x263A, 0x2640, 0x2640, 0x2642, 0x2642, 0x2648, 0x2653,
    0x265F, 0x2660, 0x2663, 0x2663, 0x2665, 0x2666, 0x2668, 0x2668, 0x267B, 0x267B, 0x267E, 0x267F,
    0x2692, 0x2697, 0x2699, 0x2699, 0x269B, 0x269C, 0x26A0, 0x26A1, 0x26A7, 0x26A7, 0x26AA, 0x26AB,
    0x26B0, 0x26B1, 0x26BD, 0x26BE, 0x26C4, 0x26C5, 0x26C8, 0x26C8, 0x26CE, 0x26CF, 0x26D1, 0x26D1,
    0x26D3, 0x26D4, 0x26E9, 0x26EA, 0x26F0, 0x26F5, 0x26F7, 0x26FA, 0x26FD, 0x26FD, 0x2702, 0x2702,
    0x2705, 0x2705, 0x2708, 0x270D, 0x270F, 0x270F, 0x2712, 0x2712, 0x2714, 0x2714, 0x2716, 0x2716,
    0x271D, 0x271D, 0x2721, 0x2721, 0x2728, 0x2728, 0x2733, 0x2734, 0x2744, 0x2744, 0x2747, 0x2747,
    0x274C, 0x274C, 0x274E, 0x274E, 0x2753, 0x2755, 0x2757, 0x2757, 0x2763, 0x2764, 0x2795, 0x2797,
    0x27A1, 0x27A1, 0x27B0, 0x27B0, 0x27BF, 0x27BF, 0x2934, 0x2935, 0x2B05, 0x2B07, 0x2B1B, 0x2B1C,
    0x2B50, 0x2B50, 0x2B55, 0x2B55, 0x1F004, 0x1F004, 0x1F0CF, 0x1F0CF, 0x1F170, 0x1F171, 0x1F17E,
    0x1F17F, 0x1F18E, 0x1F18E, 0x1F191, 0x1F19A, 0x1F1E6, 0x1F1FF, 0x1F201, 0x1F202, 0x1F21A,
    0x1F21A, 0x1F22F, 0x1F22F, 0x1F232, 0x1F23A, 0x1F250, 0x1F251, 0x1F300, 0x1F321, 0x1F324,
    0x1F393, 0x1F396, 0x1F397, 0x1F399, 0x1F39B, 0x1F39E, 0x1F3F0, 0x1F3F3, 0x1F3F5, 0x1F3F7,
    0x1F4FD, 0x1F4FF, 0x1F53D, 0x1F549, 0x1F54E, 0x1F550, 0x1F567, 0x1F56F, 0x1F570, 0x1F573,
    0x1F57A, 0x1F587, 0x1F587, 0x1F58A, 0x1F58D, 0x1F590, 0x1F590, 0x1F595, 0x1F596, 0x1F5A4,
    0x1F5A5, 0x1F5A8, 0x1F5A8, 0x1F5B1, 0x1F5B2, 0x1F5BC, 0x1F5BC, 0x1F5C2, 0x1F5C4, 0x1F5D1,
    0x1F5D3, 0x1F5DC, 0x1F5DE, 0x1F5E1, 0x1F5E1, 0x1F5E3, 0x1F5E3, 0x1F5E8, 0x1F5E8, 0x1F5EF,
    0x1F5EF, 0x1F5F3, 0x1F5F3, 0x1F5FA, 0x1F64F, 0x1F680, 0x1F6C5, 0x1F6CB, 0x1F6D2, 0x1F6D5,
    0x1F6D7, 0x1F6DC, 0x1F6E5, 0x1F6E9, 0x1F6E9, 0x1F6EB, 0x1F6EC, 0x1F6F0, 0x1F6F0, 0x1F6F3,
    0x1F6FC, 0x1F7E0, 0x1F7EB, 0x1F7F0, 0x1F7F0, 0x1F90C, 0x1F93A, 0x1F93C, 0x1F945, 0x1F947,
    0x1F9FF, 0x1FA70, 0x1FA7C, 0x1FA80, 0x1FA88, 0x1FA90, 0x1FABD, 0x1FABF, 0x1FAC5, 0x1FACE,
    0x1FADB, 0x1FAE0, 0x1FAE8, 0x1FAF0, 0x1FAF8,
];

#[cfg(test)]
mod tests {
    use offcut_types::{EditState, TimeMap, Unit};

    use super::*;
    use crate::testing::{clip, number_event, plan, profile, transcript, word};

    /// The builds `build_by` makes for the faces `font` gives, counted, and
    /// the set its answer has; `fail` and `less` spoil the first build: it
    /// gives an error, or a scene without its card.
    fn builds(font: Option<BrandFont>, fail: bool, less: bool) -> (Vec<FontSet>, FontSet, usize) {
        let words = transcript(&[
            word("It", 0, 300),
            word("cost", 300, 600),
            word("40", 600, 900),
        ]);
        let value = offcut_types::Quantity {
            value: 40.0,
            display: "40".to_owned(),
            unit: Unit::None,
        };
        let full = plan(&words, &[number_event(value, 2, 600, 2_000)]);
        let clip = clip(1080, 1920, 4_000);
        let edit = EditState::default();
        let without = EditState {
            event_overrides: full.items().iter().map(|i| (i.id, false)).collect(),
            ..EditState::default()
        };
        let input = SceneInput {
            transcript: &words,
            plan: &full,
            edit: &edit,
            clip: &clip,
            profile: &profile(1080),
            time_map: &TimeMap::identity(clip.duration),
            theme: &Theme::default_for(StyleId::Clean),
            fonts: &fonts(font),
        };
        let mut made = Vec::new();
        let scene = build_by(&input, |input| {
            made.push(input.fonts.clone());
            match (made.len(), fail, less) {
                (1, true, _) => Err(SceneError::Layout),
                (1, _, true) => build_scene(SceneInput {
                    edit: &without,
                    ..input
                }),
                _ => build_scene(input),
            }
        })
        .unwrap();
        (made, scene.fonts.clone(), scene.tracks.len())
    }

    #[test]
    fn a_scene_is_built_once_without_a_font_and_twice_with_one() {
        let (own, brand) = (FontSet::embedded(), fonts(Some(BrandFont::Narrow)));
        assert_eq!(
            builds(None, false, false),
            (vec![own.clone()], own.clone(), 1)
        );
        let both = vec![brand.clone(), own.clone()];
        assert_eq!(
            builds(Some(BrandFont::Narrow), false, false),
            (both.clone(), brand, 1)
        );
        // A first build that fails, or shows fewer visuals: Offcut's own.
        for (fail, less) in [(true, false), (false, true)] {
            assert_eq!(
                builds(Some(BrandFont::Narrow), fail, less),
                (both.clone(), own.clone(), 1)
            );
        }
    }
}

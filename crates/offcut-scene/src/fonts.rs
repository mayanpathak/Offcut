//! The faces a scene may use, as a registry by key (TS §19.4, D-132). The
//! three embedded files make keys 0 to 3, in V2's order, and key 4, Inter
//! 800, appended for Clean (D-170). No other font is
//! ever read: the shaping collection is built without the fonts of the
//! machine, from the faces of a `FontSet` only.
//!
//! V6.6b (D-677, TE-28) appends the four display faces, keys 5 to 8: a heavy
//! geometric sans, a condensed display, a comic display and an italic serif.
//! Each is a Latin subset of its font (`assets/fonts/LICENSES.md`). Keys 0 to
//! 4 are the faces they were, registered first and in the order they were.
//!
//! V6.6b (D-704, the Silk style) appends keys 9 and 10: a script face (a
//! Latin subset of Great Vibes) and Inter at 400, one more place on the axis
//! of the file that is key 0. Keys 0 to 8 are the faces they were.

use std::cell::{OnceCell, RefCell};
use std::fmt;
use std::sync::Arc;

use parley::fontique::{Blob, Collection, CollectionOptions, SourceCache};
use parley::{
    FontContext, FontFamily, FontFamilyName, FontWeight, Layout, LayoutContext,
    PositionedLayoutItem, StyleProperty,
};

use crate::SceneError;
use crate::display_list::FontKey;

static INTER: &[u8] = include_bytes!("../assets/fonts/Inter-Variable.ttf");
static JETBRAINS_MONO: &[u8] = include_bytes!("../assets/fonts/JetBrainsMono-Variable.ttf");
static NOTO_EMOJI: &[u8] = include_bytes!("../assets/fonts/NotoEmoji-Variable.ttf");
static MONTSERRAT_BLACK: &[u8] = include_bytes!("../assets/fonts/Montserrat-Black-Latin.ttf");
static ANTON: &[u8] = include_bytes!("../assets/fonts/Anton-Regular-Latin.ttf");
static BANGERS: &[u8] = include_bytes!("../assets/fonts/Bangers-Regular-Latin.ttf");
static SERIF_ITALIC: &[u8] = include_bytes!("../assets/fonts/OffcutSerif-Italic-Latin.ttf");
static SCRIPT_FACE: &[u8] = include_bytes!("../assets/fonts/GreatVibes-Regular-Latin.ttf");

/// The weight the italic serif is set at, on its axis of 400 to 900
/// (assumption, CP 2): bold, so that its thin strokes hold over a video.
pub const SERIF_WEIGHT: f32 = 700.0;

/// The weight of Silk's lines on Inter's axis (D-704; assumption, the Silk
/// page): regular, the thin capitals of the style.
pub const LIGHT_WEIGHT: f32 = 400.0;

/// One font file at one weight. All three embedded files are variable fonts:
/// `coords` say where on its axes the face stands, so that a backend draws
/// the outlines the glyphs were measured with.
#[derive(Clone, PartialEq)]
pub struct FontFace {
    pub data: Arc<[u8]>,
    pub family: String,
    pub weight: f32,
    pub coords: Vec<i16>,
}

/// The registry: `faces[key]`. Cheap to clone: the files are shared.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct FontSet {
    faces: Vec<FontFace>,
}

impl fmt::Debug for FontFace {
    /// The file by its length: its bytes say nothing a reader needs.
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("FontFace")
            .field("data", &format_args!("{} bytes", self.data.len()))
            .field("family", &self.family)
            .field("weight", &self.weight)
            .field("coords", &self.coords)
            .finish()
    }
}

impl FontSet {
    /// What a character no face of the set has is set in.
    pub const EMOJI: FontKey = FontKey(3);
    /// The display faces of V6.6b (D-677): Montserrat Black, Anton, Bangers,
    /// and the italic serif at `SERIF_WEIGHT`.
    pub const HEAVY: FontKey = FontKey(5);
    pub const CONDENSED: FontKey = FontKey(6);
    pub const COMIC: FontKey = FontKey(7);
    pub const SERIF: FontKey = FontKey(8);
    /// Silk's two faces (V6.6b, D-704): the script face its key word is set
    /// in, and Inter at `LIGHT_WEIGHT`.
    pub const SCRIPT: FontKey = FontKey(9);
    pub const LIGHT: FontKey = FontKey(10);

    /// The embedded faces, keys 0 to 4: Inter 700, Inter 900, JetBrains Mono
    /// 700, Noto Emoji, Inter 800. Built once per thread. When an embedded file cannot
    /// be read the set is empty, and every use of it fails as
    /// `SceneError::Font`: the files are part of the program.
    /// V6.6b: then keys 5 to 8, the display faces (`push_display`).
    pub fn embedded() -> FontSet {
        EMBEDDED.with(|cell| {
            cell.get_or_init(|| build_embedded().unwrap_or_default())
                .clone()
        })
    }

    /// No faces: what `Default` gives, usable in a `const`.
    pub(crate) const fn empty() -> FontSet {
        FontSet { faces: Vec::new() }
    }

    pub fn get(&self, key: FontKey) -> Option<&FontFace> {
        self.faces.get(usize::from(key.0))
    }

    /// The set with the face of `from` at `key` too (V6.10, D-1113). A key
    /// the set lacks, either one, changes nothing.
    #[must_use]
    pub(crate) fn with_face(mut self, key: FontKey, from: FontKey) -> FontSet {
        if let Some(face) = self.get(from).cloned()
            && let Some(place) = self.faces.get_mut(usize::from(key.0))
        {
            *place = face;
        }
        self
    }

    /// Whether `other` holds the same faces by key: the same files (not
    /// compared byte by byte: shared), families, weights and coordinates.
    /// What the shaping cache asks before it answers (D-173).
    pub(crate) fn same_faces(&self, other: &FontSet) -> bool {
        self.faces.len() == other.faces.len()
            && self.faces.iter().zip(&other.faces).all(|(a, b)| {
                Arc::ptr_eq(&a.data, &b.data)
                    && a.family == b.family
                    && a.weight == b.weight
                    && a.coords == b.coords
            })
    }
}

/// A file the shaping collection holds: its data, and the id of the blob it
/// was registered as, by which a shaped run says which file it used.
struct Registered {
    data: Arc<[u8]>,
    blob: u64,
}

/// What shaping needs. Built once per thread and used by every scene on it:
/// the result of a shaping call does not depend on the calls before it.
pub(crate) struct Shaper {
    pub font_cx: FontContext,
    pub layout_cx: LayoutContext<()>,
    registered: Vec<Registered>,
}

impl Shaper {
    fn new() -> Shaper {
        let options = CollectionOptions {
            shared: false,
            system_fonts: false,
        };
        Shaper {
            font_cx: FontContext {
                collection: Collection::new(options),
                source_cache: SourceCache::default(),
            },
            layout_cx: LayoutContext::new(),
            registered: Vec::new(),
        }
    }

    /// Adds `data` to the collection once, and gives the family it holds.
    fn register(&mut self, data: &Arc<[u8]>) -> Result<String, SceneError> {
        let blob = Blob::new(Arc::new(Arc::clone(data)));
        let id = blob.id();
        let collection = &mut self.font_cx.collection;
        let families = collection.register_fonts(blob, None);
        let (family, _) = families.first().ok_or(SceneError::Font)?;
        let family = collection.family_name(*family).ok_or(SceneError::Font)?;
        let family = family.to_owned();
        self.registered.push(Registered {
            data: Arc::clone(data),
            blob: id,
        });
        Ok(family)
    }

    /// Every file of `fonts` is in the collection: a set's faces are
    /// registered on their first use, each file once.
    pub fn ensure(&mut self, fonts: &FontSet) -> Result<(), SceneError> {
        for face in &fonts.faces {
            if !self.holds(&face.data) {
                self.register(&face.data)?;
            }
        }
        Ok(())
    }

    fn holds(&self, data: &Arc<[u8]>) -> bool {
        self.registered.iter().any(|r| Arc::ptr_eq(&r.data, data))
    }

    /// Whether the blob `blob` a run was shaped with is the file of `face`.
    fn is_file_of(&self, blob: u64, face: &FontFace) -> bool {
        self.registered
            .iter()
            .any(|r| r.blob == blob && Arc::ptr_eq(&r.data, &face.data))
    }

    /// Which key of `fonts` a run was shaped with, from the id of its data.
    /// `asked` is the key the text was to be set in. `None` for data that is
    /// neither its file nor the emoji face's.
    pub fn key_of(&self, blob: u64, asked: FontKey, fonts: &FontSet) -> Option<FontKey> {
        let file_of = |key: FontKey| fonts.get(key).is_some_and(|f| self.is_file_of(blob, f));
        if file_of(FontSet::EMOJI) {
            Some(FontSet::EMOJI)
        } else if file_of(asked) {
            Some(asked)
        } else {
            None
        }
    }

    /// `text` laid out in the family and weight of `face`, with `emoji`'s
    /// family behind it for what the face lacks.
    pub fn lay_out(&mut self, text: &str, face: (&str, f32), emoji: &str, size: f32) -> Layout<()> {
        let stack = [FontFamilyName::named(face.0), FontFamilyName::named(emoji)];
        // A scale of 1 and no rounding: a scene is laid out in logical pixels.
        let mut builder = self
            .layout_cx
            .ranged_builder(&mut self.font_cx, text, 1.0, false);
        builder.push_default(StyleProperty::FontFamily(FontFamily::from(&stack[..])));
        builder.push_default(StyleProperty::FontSize(size));
        builder.push_default(StyleProperty::FontWeight(FontWeight::new(face.1)));
        let mut layout: Layout<()> = builder.build(text);
        layout.break_all_lines(None);
        layout
    }
}

/// A character every text font has, and one the emoji font has.
const TEXT_PROBE: &str = "A";
const EMOJI_PROBE: &str = "\u{1F600}";

/// Where a face of `family` at `weight` stands on the axes of `data`: the
/// numbers the font's own tables turn the weight into. Laid out as text is,
/// with the emoji family behind the face.
fn coords_of(
    shaper: &mut Shaper,
    data: &Arc<[u8]>,
    face: (&str, f32),
    emoji: &str,
    probe: &str,
) -> Result<Vec<i16>, SceneError> {
    let layout = shaper.lay_out(probe, face, emoji, 16.0);
    for line in layout.lines() {
        for item in line.items() {
            let PositionedLayoutItem::GlyphRun(glyph_run) = item else {
                continue;
            };
            let run = glyph_run.run();
            let blob = run.font().data.id();
            if shaper
                .registered
                .iter()
                .any(|r| r.blob == blob && Arc::ptr_eq(&r.data, data))
            {
                return Ok(run.normalized_coords().to_vec());
            }
        }
    }
    Err(SceneError::Font)
}

/// Keys 0 to 3 in V2's order, then Inter 800 (D-170), each file registered
/// once, in the order V2 registered them: Inter, JetBrains Mono, Noto Emoji.
fn build_embedded() -> Result<FontSet, SceneError> {
    let (inter, mono, emoji) = (
        Arc::<[u8]>::from(INTER),
        Arc::<[u8]>::from(JETBRAINS_MONO),
        Arc::<[u8]>::from(NOTO_EMOJI),
    );
    with(|shaper| {
        let families = (
            shaper.register(&inter)?,
            shaper.register(&mono)?,
            shaper.register(&emoji)?,
        );
        let rows = [
            (&inter, &families.0, 700.0, TEXT_PROBE),
            (&inter, &families.0, 900.0, TEXT_PROBE),
            (&mono, &families.1, 700.0, TEXT_PROBE),
            // Its axis ends at 700, the weight every style asks for or more.
            (&emoji, &families.2, 700.0, EMOJI_PROBE),
            // Appended, so that V2's keys keep their faces (D-132).
            (&inter, &families.0, 800.0, TEXT_PROBE),
        ];
        let mut faces = Vec::with_capacity(rows.len());
        for (data, family, weight, probe) in rows {
            faces.push(FontFace {
                data: Arc::clone(data),
                family: family.clone(),
                weight,
                coords: coords_of(shaper, data, (family, weight), &families.2, probe)?,
            });
        }
        push_display(shaper, &families.2, &mut faces)?;
        push_silk(shaper, (&inter, &families.0), &families.2, &mut faces)?;
        Ok(FontSet { faces })
    })
}

/// Keys 5 to 8 (V6.6b, D-677), after every face of before: Montserrat Black,
/// Anton, Bangers, the italic serif. Each file is registered once, after the
/// three of before, and its face stands where its weight is on the file's
/// axes (the three static files have none).
fn push_display(
    shaper: &mut Shaper,
    emoji: &str,
    faces: &mut Vec<FontFace>,
) -> Result<(), SceneError> {
    let rows = [
        (MONTSERRAT_BLACK, 900.0),
        (ANTON, 400.0),
        (BANGERS, 400.0),
        (SERIF_ITALIC, SERIF_WEIGHT),
    ];
    for (file, weight) in rows {
        let data = Arc::<[u8]>::from(file);
        let family = shaper.register(&data)?;
        let coords = coords_of(shaper, &data, (&family, weight), emoji, TEXT_PROBE)?;
        faces.push(FontFace {
            data,
            family,
            weight,
            coords,
        });
    }
    Ok(())
}

/// Keys 9 and 10 (V6.6b, D-704), after every face of before: the script
/// face, a static file registered once after the seven of before, and Inter
/// at `LIGHT_WEIGHT`, which is `inter`'s file and family (key 0's) at one
/// more place on its weight axis: no file is added for it.
fn push_silk(
    shaper: &mut Shaper,
    inter: (&Arc<[u8]>, &str),
    emoji: &str,
    faces: &mut Vec<FontFace>,
) -> Result<(), SceneError> {
    let data = Arc::<[u8]>::from(SCRIPT_FACE);
    let family = shaper.register(&data)?;
    let coords = coords_of(shaper, &data, (&family, 400.0), emoji, TEXT_PROBE)?;
    faces.push(FontFace {
        data,
        family,
        weight: 400.0,
        coords,
    });
    let (data, family) = inter;
    let coords = coords_of(shaper, data, (family, LIGHT_WEIGHT), emoji, TEXT_PROBE)?;
    faces.push(FontFace {
        data: Arc::clone(data),
        family: family.to_owned(),
        weight: LIGHT_WEIGHT,
        coords,
    });
    Ok(())
}

thread_local! {
    static SHAPER: RefCell<Option<Shaper>> = const { RefCell::new(None) };
    static EMBEDDED: OnceCell<FontSet> = const { OnceCell::new() };
}

/// Runs `f` with the shaper of this thread, building it on the first call.
pub(crate) fn with<T>(
    f: impl FnOnce(&mut Shaper) -> Result<T, SceneError>,
) -> Result<T, SceneError> {
    SHAPER.with(|cell| {
        let mut slot = cell.try_borrow_mut().map_err(|_| SceneError::Font)?;
        let shaper = slot.get_or_insert_with(Shaper::new);
        f(shaper)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_coordinates_of_a_font_are_those_of_its_weight() {
        let fonts = FontSet::embedded();
        let coords: Vec<Vec<i16>> = (0..5)
            .map(|key| fonts.get(FontKey(key)).unwrap().coords.clone())
            .collect();
        for (key, coords) in coords.iter().enumerate() {
            // No file has 700, 800 or 900 as its default weight, so every
            // font is away from the default on one axis at least.
            assert!(coords.iter().any(|coord| *coord != 0), "{key} {coords:?}");
        }
        // Built once per thread: asked again, the same faces, the same files.
        let again = FontSet::embedded();
        assert_eq!(again, fonts);
        let (a, b) = (
            fonts.get(FontKey(0)).unwrap(),
            again.get(FontKey(0)).unwrap(),
        );
        assert!(Arc::ptr_eq(&a.data, &b.data));
        // One file, three weights: the three differ, 800 between the others.
        assert_ne!(coords[0], coords[1]);
        assert_ne!(coords[4], coords[0]);
        assert_ne!(coords[4], coords[1]);
        assert!(coords[0] < coords[4] && coords[4] < coords[1], "{coords:?}");
        // 900 is the end of Inter's weight axis and 700 the end of Noto
        // Emoji's: 1.0, which a font writes as 16384.
        assert!(coords[1].contains(&16384), "{:?}", coords[1]);
        assert!(coords[3].contains(&16384), "{:?}", coords[3]);
    }

    #[test]
    fn the_embedded_set_has_v2s_four_fonts_in_v2s_order_then_inter_800() {
        let fonts = FontSet::embedded();
        let faces: Vec<(&str, f32, usize)> = (0..5)
            .map(|key| {
                let face = fonts.get(FontKey(key)).unwrap();
                (face.family.as_str(), face.weight, face.data.len())
            })
            .collect();
        assert_eq!(
            faces,
            [
                ("Inter Variable", 700.0, INTER.len()),
                ("Inter Variable", 900.0, INTER.len()),
                ("JetBrains Mono", 700.0, JETBRAINS_MONO.len()),
                ("Noto Emoji", 700.0, NOTO_EMOJI.len()),
                ("Inter Variable", 800.0, INTER.len()),
            ]
        );
        assert!(fonts.get(FontKey(11)).is_none());
        assert_eq!(FontSet::EMOJI, FontKey(3));
        // Inter 700, 900 and 800 are one file.
        let (inter, black, extra_bold) = (
            fonts.get(FontKey(0)).unwrap(),
            fonts.get(FontKey(1)).unwrap(),
            fonts.get(FontKey(4)).unwrap(),
        );
        assert!(Arc::ptr_eq(&inter.data, &black.data));
        assert!(Arc::ptr_eq(&inter.data, &extra_bold.data));
    }

    /// The characters a subset holds for a caption: Basic Latin, Latin-1
    /// without the soft hyphen (not drawn) and the micro sign (the italic
    /// serif has none, TE-28), and the typographic punctuation.
    fn latin() -> String {
        let punctuation = [
            0x2013, 0x2014, 0x2018, 0x2019, 0x201A, 0x201C, 0x201D, 0x201E, 0x2022, 0x2026, 0x2039,
            0x203A, 0x20AC, 0x2122, 0x2212,
        ];
        (0x21..=0x7E_u32)
            .chain(0xA1..=0xFF)
            .filter(|code| ![0xAD, 0xB5].contains(code))
            .chain(punctuation)
            .filter_map(char::from_u32)
            .collect()
    }

    /// The glyphs `text` is set in with the face of `key`: for each, whether
    /// it comes from that face's own file, and its number in the file.
    fn glyphs_of(fonts: &FontSet, key: FontKey, text: &str) -> Vec<(bool, u32)> {
        let face = fonts.get(key).unwrap();
        let emoji = fonts.get(FontSet::EMOJI).unwrap();
        with(|shaper| {
            shaper.ensure(fonts)?;
            let layout = shaper.lay_out(text, (&face.family, face.weight), &emoji.family, 64.0);
            let mut glyphs = Vec::new();
            for line in layout.lines() {
                for item in line.items() {
                    let PositionedLayoutItem::GlyphRun(glyph_run) = item else {
                        continue;
                    };
                    let blob = glyph_run.run().font().data.id();
                    let own = shaper.key_of(blob, key, fonts) == Some(key);
                    glyphs.extend(glyph_run.glyphs().map(|glyph| (own, glyph.id)));
                }
            }
            Ok(glyphs)
        })
        .unwrap()
    }

    #[test]
    fn keys_0_to_4_are_the_faces_they_were_and_5_to_8_are_the_display_faces() {
        let fonts = FontSet::embedded();
        let faces: Vec<(&str, f32, usize)> = (0..9)
            .map(|key| {
                let face = fonts.get(FontKey(key)).unwrap();
                (face.family.as_str(), face.weight, face.data.len())
            })
            .collect();
        assert_eq!(
            faces,
            [
                ("Inter Variable", 700.0, INTER.len()),
                ("Inter Variable", 900.0, INTER.len()),
                ("JetBrains Mono", 700.0, JETBRAINS_MONO.len()),
                ("Noto Emoji", 700.0, NOTO_EMOJI.len()),
                ("Inter Variable", 800.0, INTER.len()),
                ("Montserrat", 900.0, MONTSERRAT_BLACK.len()),
                ("Anton", 400.0, ANTON.len()),
                ("Bangers", 400.0, BANGERS.len()),
                ("Offcut Serif", SERIF_WEIGHT, SERIF_ITALIC.len()),
            ]
        );
        assert_eq!(
            [
                FontSet::HEAVY,
                FontSet::CONDENSED,
                FontSet::COMIC,
                FontSet::SERIF
            ],
            [FontKey(5), FontKey(6), FontKey(7), FontKey(8)]
        );
        // D-677: at most 400 kB for the four together.
        let together = MONTSERRAT_BLACK.len() + ANTON.len() + BANGERS.len() + SERIF_ITALIC.len();
        assert!(together <= 400_000, "{together}");
        // The three static files have no axis; the serif stands between the
        // ends of its weight axis (400 to 900), away from its default.
        for key in [FontSet::HEAVY, FontSet::CONDENSED, FontSet::COMIC] {
            assert!(fonts.get(key).unwrap().coords.is_empty(), "{key:?}");
        }
        let serif = &fonts.get(FontSet::SERIF).unwrap().coords;
        assert!(
            serif.iter().any(|coord| *coord > 0 && *coord < 16384),
            "{serif:?}"
        );
    }

    #[test]
    fn each_display_face_shapes_latin_text_with_its_own_file_and_no_missing_glyph() {
        let fonts = FontSet::embedded();
        for key in [
            FontSet::HEAVY,
            FontSet::CONDENSED,
            FontSet::COMIC,
            FontSet::SERIF,
        ] {
            let probe = glyphs_of(&fonts, key, "Aa0?");
            assert_eq!(probe.len(), 4, "{key:?} {probe:?}");
            assert!(
                probe.iter().all(|(own, id)| *own && *id != 0),
                "{key:?} {probe:?}"
            );
            // Every character of the subset, one at a time, so that a
            // character the file lacks is named.
            for ch in latin().chars() {
                let glyphs = glyphs_of(&fonts, key, &ch.to_string());
                assert!(
                    !glyphs.is_empty() && glyphs.iter().all(|(own, id)| *own && *id != 0),
                    "{key:?} U+{:04X} {glyphs:?}",
                    u32::from(ch)
                );
            }
        }
        // A character no display face has is set in the emoji face, as a
        // character Inter lacks is.
        let emoji = glyphs_of(&fonts, FontSet::HEAVY, EMOJI_PROBE);
        assert!(emoji.iter().all(|(own, id)| !*own && *id != 0), "{emoji:?}");
    }

    // --- P311e (D-704): the script face and the light weight.

    #[test]
    fn keys_0_to_8_are_the_faces_they_were_and_9_and_10_are_silk_s() {
        let fonts = FontSet::embedded();
        let faces: Vec<(&str, f32, usize)> = (0..11)
            .map(|key| {
                let face = fonts.get(FontKey(key)).unwrap();
                (face.family.as_str(), face.weight, face.data.len())
            })
            .collect();
        assert_eq!(
            faces,
            [
                ("Inter Variable", 700.0, INTER.len()),
                ("Inter Variable", 900.0, INTER.len()),
                ("JetBrains Mono", 700.0, JETBRAINS_MONO.len()),
                ("Noto Emoji", 700.0, NOTO_EMOJI.len()),
                ("Inter Variable", 800.0, INTER.len()),
                ("Montserrat", 900.0, MONTSERRAT_BLACK.len()),
                ("Anton", 400.0, ANTON.len()),
                ("Bangers", 400.0, BANGERS.len()),
                ("Offcut Serif", SERIF_WEIGHT, SERIF_ITALIC.len()),
                ("Great Vibes", 400.0, SCRIPT_FACE.len()),
                ("Inter Variable", LIGHT_WEIGHT, INTER.len()),
            ]
        );
        assert_eq!(
            (FontSet::SCRIPT, FontSet::LIGHT, LIGHT_WEIGHT),
            (FontKey(9), FontKey(10), 400.0)
        );
        assert!(fonts.get(FontKey(11)).is_none());
        // The light face is key 0's file, not a copy of it: no new bytes,
        // and it stands at its own place on the weight axis.
        let (bold, light) = (
            fonts.get(FontKey(0)).unwrap(),
            fonts.get(FontSet::LIGHT).unwrap(),
        );
        assert!(Arc::ptr_eq(&bold.data, &light.data));
        assert_ne!(bold.coords, light.coords);
        for heavier in [FontKey(1), FontKey(4)] {
            assert_ne!(fonts.get(heavier).unwrap().coords, light.coords);
        }
        // The script face is a static file; with it the display faces are
        // still inside D-677's 400 kB.
        assert!(fonts.get(FontSet::SCRIPT).unwrap().coords.is_empty());
        let together = MONTSERRAT_BLACK.len()
            + ANTON.len()
            + BANGERS.len()
            + SERIF_ITALIC.len()
            + SCRIPT_FACE.len();
        assert!(together <= 400_000, "{together}");
    }

    #[test]
    fn the_script_and_the_light_face_shape_latin_text_with_their_own_files() {
        let fonts = FontSet::embedded();
        for key in [FontSet::SCRIPT, FontSet::LIGHT] {
            let probe = glyphs_of(&fonts, key, "Aa0?");
            assert_eq!(probe.len(), 4, "{key:?} {probe:?}");
            for ch in latin().chars() {
                let glyphs = glyphs_of(&fonts, key, &ch.to_string());
                assert!(
                    !glyphs.is_empty() && glyphs.iter().all(|(own, id)| *own && *id != 0),
                    "{key:?} U+{:04X} {glyphs:?}",
                    u32::from(ch)
                );
            }
        }
        // A character the script face lacks is set in the emoji face only.
        let emoji = glyphs_of(&fonts, FontSet::SCRIPT, EMOJI_PROBE);
        assert!(emoji.iter().all(|(own, id)| !*own && *id != 0), "{emoji:?}");
    }
}

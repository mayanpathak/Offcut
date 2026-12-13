//! [ONLY] The caption styles (TS §19.4, D-136, D-137, D-139, D-170). This is
//! the only file that holds their values; all of them are (assumption),
//! reviewed in E-2. A style names theme roles and a font role, never a
//! colour or a font: the theme gives them their values.

use offcut_types::StyleId;

use crate::captions_draw::kinetic::{RISE_MS, SLAM_MS};
use crate::captions_draw::slide::SILK_IN_MS;
use crate::easing::Easing;
use crate::motion::{ActiveTreatment, CaptionMotion, MotionPreset, MotionUnit, ShadowSpec};
use crate::paging::stack::SILK_MAX_LINES;
use crate::theme::{FontRole, Role};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Case {
    AsSpoken,
    Upper,
}

/// A rounded box behind a chunk's lines (Tech).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PanelSpec {
    pub role: Role,
    /// In logical pixels.
    pub radius: f32,
    pub padding: f32,
}

/// A soft glow behind each word (V6.2, v6.2implementation D-479): `layers`
/// strokes of the word's own colour, the widest drawn first, each `spread`
/// wider than the one before and `alpha` opaque, so that where they overlap
/// near the letters the glow is strongest. No blur: strokes in Vello.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Glow {
    pub layers: u8,
    /// In logical pixels.
    pub spread: f32,
    pub alpha: f32,
}

impl Glow {
    /// How far past a glyph's outline the widest stroke reaches, in logical
    /// pixels, on one side, over a run stroked `stroke_width` wide.
    pub fn reach(&self, stroke_width: f32) -> f32 {
        (stroke_width.max(0.0) + self.spread * f32::from(self.layers)) / 2.0
    }
}

/// How a style's caption words are put on screen together (V6.6b, D-675).
/// `Lines` is every style of before V6.6b: chunks of up to `max_lines` lines,
/// by `captions::chunk_at_joins`, untouched. `Words` is word pages: one line
/// of at most `max` words at a time, by `paging::chunk_words`.
/// `Stack` (D-702) is stack pages: one word a line and at most `max` lines,
/// built up as the words are spoken, by `paging::stack::chunk_stack`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Paging {
    Lines,
    Words { max: u8 },
    Stack { max: u8 },
}

/// One row of the table of TS §19.4.
#[derive(Clone, Debug, PartialEq)]
pub struct StyleSpec {
    pub font: FontRole,
    /// In logical pixels.
    pub size: f32,
    pub case: Case,
    pub max_chars_per_line: u32,
    pub max_lines: u32,
    pub max_words: u32,
    pub fill: Role,
    /// In logical pixels.
    pub stroke_width: f32,
    pub stroke: Role,
    /// The word that is being spoken, or its pill.
    pub active: Role,
    /// A KeywordPop word.
    pub pop: Role,
    pub panel: Option<PanelSpec>,
    pub shadow: Option<ShadowSpec>,
    /// V6.2 (D-479): Glow's only; the other styles have none.
    pub glow: Option<Glow>,
    pub motion: CaptionMotion,
    /// V6.6b (D-675): `Lines` in the four styles of before.
    pub paging: Paging,
    /// V6.6b (D-678): the face a keyword is set in, when it is not the
    /// style's own (Editorial's mixed pair, `pair.rs`). `None` in every other
    /// style: its keywords are in its font, as before.
    pub keyword_font: Option<FontRole>,
}

/// The pill's corner radius, and its padding around the word's box,
/// across and down, in logical pixels (D-170).
pub const PILL_RADIUS: f32 = 14.0;
pub const PILL_PADDING: (f32, f32) = (12.0, 4.0);
/// The cursor's width, in ems of the caption size (D-139).
pub const CURSOR_WIDTH_EM: f32 = 0.6;

/// Clean and Bold's shadow: down 4 lp, black at 45% (D-170).
const DROP_SHADOW: ShadowSpec = ShadowSpec {
    offset: (0.0, 4.0),
    role: Role::Shadow,
    opacity: 0.45,
};

impl StyleSpec {
    /// The width beside a line, both sides together, that what is drawn
    /// around its glyphs takes: half the stroke and the shadow's move, the
    /// pill's padding, the panel's padding and the cursor's cell. Lines are
    /// fitted in the caption block less this, so that none of it leaves the
    /// block (§8.6, §8.9). It moves no line that fits.
    pub fn decoration_width(&self) -> f32 {
        let shadow = self.shadow.map_or(0.0, |s| s.offset.0.abs());
        let stroke = (self.stroke_width.max(0.0) / 2.0).max(self.glow_reach()) + shadow;
        let cursor = match self.motion.active {
            ActiveTreatment::Cursor => CURSOR_WIDTH_EM * self.size,
            ActiveTreatment::Highlight | ActiveTreatment::Pill => 0.0,
        };
        let pill = match self.motion.active {
            ActiveTreatment::Pill => PILL_PADDING.0,
            ActiveTreatment::Highlight | ActiveTreatment::Cursor => 0.0,
        };
        let panel = self.panel.map_or(0.0, |panel| panel.padding);
        2.0 * stroke.max(pill).max(panel + cursor)
    }

    /// The height above and below a line's glyphs that what is drawn around
    /// them may take, on one side: half the stroke with the drop shadow's
    /// 4 lp, the pill's padding down, and the panel's padding (DC-13). Lines
    /// aligned to the caption block's top or bottom keep this inside it. The
    /// shadow and the pill count whether the style draws them or not: they
    /// change no layout box (V4), so a line sits where it would without them.
    pub fn decoration_height(&self) -> f32 {
        let stroke =
            (self.stroke_width.max(0.0) / 2.0).max(self.glow_reach()) + DROP_SHADOW.offset.1.abs();
        let panel = self.panel.map_or(0.0, |panel| panel.padding);
        stroke.max(PILL_PADDING.1).max(panel)
    }

    /// How far the glow reaches past the outline: 0.0 without one, so a
    /// style with none is laid out as before.
    fn glow_reach(&self) -> f32 {
        self.glow.map_or(0.0, |glow| glow.reach(self.stroke_width))
    }
}

/// Glow's glow (D-479; assumption, tuned in the quality pass): four strokes
/// reaching 12 lp past the letters at 72 lp.
const GLOW: Glow = Glow {
    layers: 4,
    spread: 6.0,
    alpha: 0.16,
};

/// The premium default (D-170): Inter 800, a drop shadow, the spoken word on
/// a sliding pill, the chunk fading in.
fn clean() -> StyleSpec {
    StyleSpec {
        font: FontRole::Display,
        size: 72.0,
        case: Case::AsSpoken,
        max_chars_per_line: 16,
        max_lines: 2,
        max_words: 4,
        fill: Role::Text,
        stroke_width: 5.0,
        stroke: Role::Stroke,
        active: Role::Accent,
        pop: Role::AccentAlt,
        panel: None,
        shadow: Some(DROP_SHADOW),
        glow: None,
        motion: CaptionMotion {
            unit: MotionUnit::Word,
            enter: MotionPreset::Fade,
            active: ActiveTreatment::Pill,
            easing: Easing::EaseOutCubic,
            duration_ms: 120,
            stagger_ms: 0,
        },
        paging: Paging::Lines,
        keyword_font: None,
    }
}

/// Inter 900 in upper case, three words, each popping as it is spoken, the
/// spoken word in the accent (D-170).
fn bold() -> StyleSpec {
    StyleSpec {
        font: FontRole::Display,
        size: 84.0,
        case: Case::Upper,
        max_chars_per_line: 12,
        max_lines: 2,
        max_words: 3,
        fill: Role::Text,
        stroke_width: 10.0,
        stroke: Role::Stroke,
        active: Role::Accent,
        pop: Role::AccentAlt,
        panel: None,
        shadow: Some(DROP_SHADOW),
        glow: None,
        motion: CaptionMotion {
            unit: MotionUnit::Word,
            enter: MotionPreset::Pop,
            active: ActiveTreatment::Highlight,
            easing: Easing::BackOut,
            duration_ms: 140,
            stagger_ms: 0,
        },
        paging: Paging::Lines,
        keyword_font: None,
    }
}

/// "Mono" in the interface (D-139, D-170): JetBrains Mono on a dark panel,
/// the spoken word in green with a block cursor after it.
fn tech() -> StyleSpec {
    StyleSpec {
        font: FontRole::Mono,
        size: 56.0,
        case: Case::AsSpoken,
        max_chars_per_line: 22,
        max_lines: 2,
        max_words: 5,
        fill: Role::Text,
        stroke_width: 0.0,
        stroke: Role::Stroke,
        active: Role::Accent,
        pop: Role::AccentAlt,
        panel: Some(PanelSpec {
            role: Role::Panel,
            radius: 24.0,
            padding: 32.0,
        }),
        shadow: None,
        glow: None,
        motion: CaptionMotion {
            unit: MotionUnit::Word,
            enter: MotionPreset::None,
            active: ActiveTreatment::Cursor,
            easing: Easing::Linear,
            duration_ms: 80,
            stagger_ms: 0,
        },
        paging: Paging::Lines,
        keyword_font: None,
    }
}

/// V6.2 (D-480, F-3): white Inter 800 with a soft glow and Clean's drop
/// shadow, two or three words, cut in hard, the spoken word and a keyword in
/// the accent, each glowing in its own colour.
fn glow() -> StyleSpec {
    StyleSpec {
        font: FontRole::Display,
        size: 76.0,
        case: Case::AsSpoken,
        max_chars_per_line: 14,
        max_lines: 2,
        max_words: 3,
        fill: Role::Text,
        stroke_width: 0.0,
        stroke: Role::Stroke,
        active: Role::Accent,
        pop: Role::AccentAlt,
        panel: None,
        shadow: Some(DROP_SHADOW),
        glow: Some(GLOW),
        motion: CaptionMotion {
            unit: MotionUnit::Word,
            enter: MotionPreset::None,
            active: ActiveTreatment::Highlight,
            easing: Easing::EaseOutCubic,
            duration_ms: 100,
            stagger_ms: 0,
        },
        paging: Paging::Lines,
        keyword_font: None,
    }
}

/// Solo's glow (V6.6b, D-678; assumption, CP 2): Glow's four strokes, wider,
/// for a word nearly twice the size.
const SOLO_GLOW: Glow = Glow {
    layers: 4,
    spread: 9.0,
    alpha: 0.16,
};
/// Neon's glow (V6.6b, D-678; assumption, CP 2): a little wider and
/// brighter than Glow's, on letters with no outline.
const NEON_GLOW: Glow = Glow {
    layers: 4,
    spread: 7.0,
    alpha: 0.20,
};
/// Comic's shadow (V6.6b, D-678; assumption, CP 2): to the right as well as
/// down, and nearly solid. Down 4 lp, as `decoration_height` counts.
const COMIC_SHADOW: ShadowSpec = ShadowSpec {
    offset: (4.0, 4.0),
    role: Role::Shadow,
    opacity: 0.85,
};
/// Type's `Cascade`: each glyph starts this long after the one before it
/// (V6.6b, D-676; assumption, CP 2).
pub const TYPE_STAGGER_MS: u32 = 22;

/// V6.6b (D-678; every value an assumption, CP 2): Montserrat Black in capitals with a
/// heavy outline, three words a page, each popping as it is spoken, the
/// spoken word in the accent.
fn punch() -> StyleSpec {
    StyleSpec {
        font: FontRole::Heavy,
        size: 68.0,
        case: Case::Upper,
        max_chars_per_line: 18,
        max_lines: 1,
        max_words: 3,
        fill: Role::Text,
        stroke_width: 10.0,
        stroke: Role::Stroke,
        active: Role::Accent,
        pop: Role::AccentAlt,
        panel: None,
        shadow: Some(DROP_SHADOW),
        glow: None,
        motion: CaptionMotion {
            unit: MotionUnit::Word,
            enter: MotionPreset::Pop,
            active: ActiveTreatment::Highlight,
            easing: Easing::BackOut,
            duration_ms: 140,
            stagger_ms: 0,
        },
        paging: Paging::Words { max: 3 },
        keyword_font: None,
    }
}

/// V6.6b (D-678; every value an assumption, CP 2): one word at a time in Anton capitals,
/// large, glowing, swapped hard; the word keeps its colour while it is
/// spoken, and a keyword is in the second accent.
fn solo() -> StyleSpec {
    StyleSpec {
        font: FontRole::Condensed,
        size: 132.0,
        case: Case::Upper,
        max_chars_per_line: 12,
        max_lines: 1,
        max_words: 1,
        fill: Role::Text,
        stroke_width: 0.0,
        stroke: Role::Stroke,
        active: Role::Text,
        pop: Role::AccentAlt,
        panel: None,
        shadow: Some(DROP_SHADOW),
        glow: Some(SOLO_GLOW),
        motion: CaptionMotion {
            unit: MotionUnit::Word,
            enter: MotionPreset::None,
            active: ActiveTreatment::Highlight,
            easing: Easing::Linear,
            duration_ms: 100,
            stagger_ms: 0,
        },
        paging: Paging::Words { max: 1 },
        keyword_font: None,
    }
}

/// V6.6b (D-678; every value an assumption, CP 2): Bangers in capitals with a thick
/// outline and a hard shadow, three words a page, the page slamming in.
fn comic() -> StyleSpec {
    StyleSpec {
        font: FontRole::Comic,
        size: 84.0,
        case: Case::Upper,
        max_chars_per_line: 18,
        max_lines: 1,
        max_words: 3,
        fill: Role::Text,
        stroke_width: 12.0,
        stroke: Role::Stroke,
        active: Role::Accent,
        pop: Role::AccentAlt,
        panel: None,
        shadow: Some(COMIC_SHADOW),
        glow: None,
        motion: CaptionMotion {
            unit: MotionUnit::Word,
            enter: MotionPreset::Slam,
            active: ActiveTreatment::Highlight,
            easing: Easing::EaseOutCubic,
            duration_ms: SLAM_MS,
            stagger_ms: 0,
        },
        paging: Paging::Words { max: 3 },
        keyword_font: None,
    }
}

/// V6.6b (D-678; every value an assumption, CP 2): Inter 700 on two lines, fading in,
/// with each keyword set in the italic serif (the mixed pair, `pair.rs`).
fn editorial() -> StyleSpec {
    StyleSpec {
        font: FontRole::Body,
        size: 64.0,
        case: Case::AsSpoken,
        max_chars_per_line: 18,
        max_lines: 2,
        max_words: 5,
        fill: Role::Text,
        stroke_width: 4.0,
        stroke: Role::Stroke,
        active: Role::Accent,
        pop: Role::AccentAlt,
        panel: None,
        shadow: Some(DROP_SHADOW),
        glow: None,
        motion: CaptionMotion {
            unit: MotionUnit::Word,
            enter: MotionPreset::Fade,
            active: ActiveTreatment::Highlight,
            easing: Easing::EaseOutCubic,
            duration_ms: 120,
            stagger_ms: 0,
        },
        paging: Paging::Lines,
        keyword_font: Some(FontRole::Serif),
    }
}

/// V6.6b (D-678; every value an assumption, CP 2): Montserrat Black with no outline and
/// a glow in each word's own colour, three words a page, the page rising in;
/// the spoken word is in the accent, so its glow is the accent's.
fn neon() -> StyleSpec {
    StyleSpec {
        font: FontRole::Heavy,
        size: 66.0,
        case: Case::AsSpoken,
        max_chars_per_line: 18,
        max_lines: 1,
        max_words: 3,
        fill: Role::Text,
        stroke_width: 0.0,
        stroke: Role::Stroke,
        active: Role::Accent,
        pop: Role::AccentAlt,
        panel: None,
        shadow: Some(DROP_SHADOW),
        glow: Some(NEON_GLOW),
        motion: CaptionMotion {
            unit: MotionUnit::Word,
            enter: MotionPreset::Rise,
            active: ActiveTreatment::Highlight,
            easing: Easing::EaseOutCubic,
            duration_ms: RISE_MS,
            stagger_ms: 0,
        },
        paging: Paging::Words { max: 3 },
        keyword_font: None,
    }
}

/// V6.6b (D-678; every value an assumption, CP 2): "Type": Inter 800 on two lines, each
/// word coming in glyph by glyph as it is spoken (`Cascade`), the only style
/// that moves per glyph.
fn type_on() -> StyleSpec {
    StyleSpec {
        font: FontRole::Display,
        size: 68.0,
        case: Case::AsSpoken,
        max_chars_per_line: 17,
        max_lines: 2,
        max_words: 4,
        fill: Role::Text,
        stroke_width: 5.0,
        stroke: Role::Stroke,
        active: Role::Accent,
        pop: Role::AccentAlt,
        panel: None,
        shadow: Some(DROP_SHADOW),
        glow: None,
        motion: CaptionMotion {
            unit: MotionUnit::Glyph,
            enter: MotionPreset::Cascade,
            active: ActiveTreatment::Highlight,
            easing: Easing::EaseOutCubic,
            duration_ms: RISE_MS,
            stagger_ms: TYPE_STAGGER_MS,
        },
        paging: Paging::Lines,
        keyword_font: None,
    }
}

/// Silk's glow (V6.6b, D-705; assumption, the Silk page): three strokes, 9
/// lp past the letters. On a stack page (`slide.rs`) the key word glows in
/// its own colour and every other line has these strokes in the shadow's
/// colour: a soft dark edge under thin letters.
const SILK_GLOW: Glow = Glow {
    layers: 3,
    spread: 6.0,
    alpha: 0.16,
};
/// Silk's size (V6.6b, D-703; assumption, the Silk page): the last line of
/// a page, in logical pixels; each line above is smaller by `SILK_STEP`.
/// QT26 (the founder's Q7, 2026-12-12: "larger words"): one step larger,
/// 96 x `SILK_STEP` (1.14) rounded; a page still fits the caption block, so
/// a long one holds a line fewer.
pub const SILK_SIZE: f32 = 110.0;

/// V6.6b (D-701 to D-706; every value an assumption, the Silk page): "Silk":
/// stack pages of one word a line, in thin capitals (Inter 400) with no
/// outline, a soft dark edge and a shadow; the key word last, in the script
/// face and the accent, glowing; each line slides in (`Slide`). `max_lines`
/// and `max_words` say the same as `paging`: four lines of one word.
fn silk() -> StyleSpec {
    StyleSpec {
        font: FontRole::Light,
        size: SILK_SIZE,
        case: Case::Upper,
        max_chars_per_line: 14,
        max_lines: 4,
        max_words: 1,
        fill: Role::Text,
        stroke_width: 0.0,
        stroke: Role::Stroke,
        active: Role::Text,
        pop: Role::AccentAlt,
        panel: None,
        shadow: Some(DROP_SHADOW),
        glow: Some(SILK_GLOW),
        motion: CaptionMotion {
            unit: MotionUnit::Word,
            enter: MotionPreset::Slide,
            active: ActiveTreatment::Highlight,
            easing: Easing::EaseOutCubic,
            duration_ms: SILK_IN_MS,
            stagger_ms: 0,
        },
        paging: Paging::Stack {
            max: SILK_MAX_LINES,
        },
        keyword_font: Some(FontRole::Script),
    }
}

pub fn spec(id: StyleId) -> StyleSpec {
    match id {
        StyleId::Clean => clean(),
        StyleId::Bold => bold(),
        StyleId::Tech => tech(),
        StyleId::Glow => glow(),
        StyleId::Punch => punch(),
        StyleId::Solo => solo(),
        StyleId::Comic => comic(),
        StyleId::Editorial => editorial(),
        StyleId::Neon => neon(),
        StyleId::Type => type_on(),
        StyleId::Silk => silk(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn silk_has_the_row_of_its_decision() {
        // V6.6b (D-701 to D-706): thin capitals with no outline, stack pages
        // of four lines of one word, the key word in the script face, each
        // line sliding in.
        let row = spec(StyleId::Silk);
        assert_eq!(
            (row.font, row.size, row.case),
            (FontRole::Light, 110.0, Case::Upper)
        );
        assert_eq!(row.paging, Paging::Stack { max: 4 });
        assert_eq!((row.max_lines, row.max_words), (4, 1));
        assert_eq!(row.keyword_font, Some(FontRole::Script));
        assert_eq!(
            (row.motion.enter, row.motion.duration_ms, row.motion.unit),
            (MotionPreset::Slide, 160, MotionUnit::Word)
        );
        // White lines, the key word in the keyword colour; no outline, no
        // panel; a shadow, and a glow of three strokes 9 lp past the letters.
        assert_eq!(
            (row.fill, row.pop, row.active),
            (Role::Text, Role::AccentAlt, Role::Text)
        );
        assert_eq!(row.stroke_width, 0.0);
        assert!(row.panel.is_none());
        assert_eq!(row.shadow, Some(DROP_SHADOW));
        assert_eq!(row.glow, Some(SILK_GLOW));
        assert_eq!(SILK_GLOW.reach(0.0), 9.0);
        assert_eq!(row.decoration_width(), 2.0 * 9.0);
        assert_eq!(row.decoration_height(), 9.0 + 4.0);
        // It is the only row of stack pages, of `Slide`, and of the two
        // faces of P311e.
        for id in [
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
        ] {
            let other = spec(id);
            assert!(!matches!(other.paging, Paging::Stack { .. }), "{id:?}");
            assert_ne!(other.motion.enter, MotionPreset::Slide, "{id:?}");
            assert!(!matches!(other.font, FontRole::Light | FontRole::Script));
        }
    }

    const STYLES: [StyleId; 3] = [StyleId::Clean, StyleId::Bold, StyleId::Tech];

    #[test]
    fn no_style_moves_glyph_by_glyph() {
        // Per-glyph timing is not drawn in V4 (v4implementation §8.5).
        for style in STYLES {
            assert_eq!(spec(style).motion.unit, MotionUnit::Word, "{style:?}");
        }
    }

    #[test]
    fn each_style_has_the_values_of_its_decision() {
        // Size, case, characters per line x lines, words, stroke (D-170 for
        // Clean and Bold, D-139 for Tech).
        let rows = [
            (StyleId::Clean, 72.0, Case::AsSpoken, 16, 2, 4, 5.0),
            (StyleId::Bold, 84.0, Case::Upper, 12, 2, 3, 10.0),
            (StyleId::Tech, 56.0, Case::AsSpoken, 22, 2, 5, 0.0),
        ];
        for (style, size, case, chars, lines, words, stroke) in rows {
            let row = spec(style);
            let got = (row.size, row.case, row.max_chars_per_line, row.max_lines);
            assert_eq!(got, (size, case, chars, lines), "{style:?}");
            assert_eq!((row.max_words, row.stroke_width), (words, stroke));
            // The spoken word (or its pill) in the accent, a KeywordPop in
            // the second accent (D-139).
            assert_eq!(
                (row.fill, row.active, row.pop),
                (Role::Text, Role::Accent, Role::AccentAlt)
            );
        }
        let motion = |style| {
            let m = spec(style).motion;
            (m.enter, m.active, m.easing, m.duration_ms)
        };
        use ActiveTreatment::{Cursor, Highlight, Pill};
        let clean = (MotionPreset::Fade, Pill, Easing::EaseOutCubic, 120);
        assert_eq!(motion(StyleId::Clean), clean);
        let bold = (MotionPreset::Pop, Highlight, Easing::BackOut, 140);
        assert_eq!(motion(StyleId::Bold), bold);
        let tech = (MotionPreset::None, Cursor, Easing::Linear, 80);
        assert_eq!(motion(StyleId::Tech), tech);
        // Clean and Bold cast a shadow; only Tech has a panel.
        assert_eq!(spec(StyleId::Clean).shadow, Some(DROP_SHADOW));
        assert_eq!(spec(StyleId::Bold).shadow, Some(DROP_SHADOW));
        assert_eq!(spec(StyleId::Tech).shadow, None);
        let panel = spec(StyleId::Tech).panel.unwrap();
        assert_eq!(
            (panel.role, panel.radius, panel.padding),
            (Role::Panel, 24.0, 32.0)
        );
        assert!(spec(StyleId::Clean).panel.is_none() && spec(StyleId::Bold).panel.is_none());
        let fonts = STYLES.map(|style| spec(style).font);
        assert_eq!(
            fonts,
            [FontRole::Display, FontRole::Display, FontRole::Mono]
        );
    }

    #[test]
    fn the_room_beside_a_line_is_its_widest_decoration_on_both_sides() {
        // Clean: the pill's 12 lp over half its 5 lp stroke.
        assert_eq!(spec(StyleId::Clean).decoration_width(), 24.0);
        // Bold: half its 10 lp stroke.
        assert_eq!(spec(StyleId::Bold).decoration_width(), 10.0);
        // Tech: the panel's 32 lp and a cursor cell of 0.6 x 56 lp.
        let tech = spec(StyleId::Tech).decoration_width();
        assert!((tech - 2.0 * (32.0 + 33.6)).abs() < 1e-3, "{tech}");
    }

    #[test]
    fn only_glow_has_a_glow_and_the_others_lay_out_as_before() {
        for style in STYLES {
            assert_eq!(spec(style).glow, None, "{style:?}");
        }
        let glow = spec(StyleId::Glow);
        assert_eq!(
            glow.glow,
            Some(Glow {
                layers: 4,
                spread: 6.0,
                alpha: 0.16
            })
        );
        assert_eq!(
            (glow.size, glow.max_words, glow.stroke_width),
            (76.0, 3, 0.0)
        );
        assert_eq!(glow.motion.active, ActiveTreatment::Highlight);
        assert_eq!(glow.motion.enter, MotionPreset::None);
        assert_eq!(glow.shadow, Some(DROP_SHADOW));
        // The glow reaches 12 lp past the letters: the room kept beside a line.
        assert_eq!(GLOW.reach(0.0), 12.0);
        assert_eq!(glow.decoration_width(), 2.0 * (12.0 + 0.0));
        assert_eq!(glow.decoration_height(), 12.0 + 4.0);
    }

    const PRESETS: [StyleId; 6] = [
        StyleId::Punch,
        StyleId::Solo,
        StyleId::Comic,
        StyleId::Editorial,
        StyleId::Neon,
        StyleId::Type,
    ];

    #[test]
    fn each_preset_has_the_row_of_its_decision() {
        // V6.6b (D-678): face, size, case, paging, entrance and its time.
        use MotionPreset::{Cascade, Fade, Pop, Rise, Slam};
        let (one, three) = (Paging::Words { max: 1 }, Paging::Words { max: 3 });
        let rows = [
            (FontRole::Heavy, 68.0, Case::Upper, three, Pop, 140),
            (
                FontRole::Condensed,
                132.0,
                Case::Upper,
                one,
                MotionPreset::None,
                100,
            ),
            (FontRole::Comic, 84.0, Case::Upper, three, Slam, SLAM_MS),
            (
                FontRole::Body,
                64.0,
                Case::AsSpoken,
                Paging::Lines,
                Fade,
                120,
            ),
            (FontRole::Heavy, 66.0, Case::AsSpoken, three, Rise, RISE_MS),
            (
                FontRole::Display,
                68.0,
                Case::AsSpoken,
                Paging::Lines,
                Cascade,
                RISE_MS,
            ),
        ];
        for (style, want) in PRESETS.into_iter().zip(rows) {
            let row = spec(style);
            let motion = (row.motion.enter, row.motion.duration_ms);
            let got = (row.font, row.size, row.case, row.paging, motion.0, motion.1);
            assert_eq!(got, want, "{style:?}");
            // A word page is one line of its words; a style of lines has two.
            let (lines, words) = match row.paging {
                Paging::Words { max } => (1, u32::from(max)),
                Paging::Lines => (2, row.max_words),
                Paging::Stack { max } => (u32::from(max), 1),
            };
            assert_eq!((row.max_lines, row.max_words), (lines, words), "{style:?}");
            // The spoken word is coloured, never on a pill or before a cursor;
            // no preset has a panel; every one casts a shadow.
            assert_eq!(row.motion.active, ActiveTreatment::Highlight);
            assert!(row.panel.is_none() && row.shadow.is_some(), "{style:?}");
            assert_eq!((row.fill, row.pop), (Role::Text, Role::AccentAlt));
        }
        // Solo's one word keeps its colour while it is spoken.
        let active = PRESETS.map(|style| spec(style).active);
        let accent = Role::Accent;
        assert_eq!(active, [accent, Role::Text, accent, accent, accent, accent]);
        // Solo and Neon glow, with no outline; the others are outlined.
        let glows = PRESETS.map(|style| spec(style).glow);
        assert_eq!(
            glows,
            [None, Some(SOLO_GLOW), None, None, Some(NEON_GLOW), None]
        );
        let strokes = PRESETS.map(|style| spec(style).stroke_width);
        assert_eq!(strokes, [10.0, 0.0, 12.0, 4.0, 0.0, 5.0]);
        assert_eq!(spec(StyleId::Comic).shadow, Some(COMIC_SHADOW));
    }

    #[test]
    fn only_type_moves_glyph_by_glyph_and_only_editorial_has_a_keyword_face() {
        for style in PRESETS {
            let row = spec(style);
            let typed = style == StyleId::Type;
            let unit = if typed {
                MotionUnit::Glyph
            } else {
                MotionUnit::Word
            };
            assert_eq!(row.motion.unit, unit, "{style:?}");
            let stagger = if typed { TYPE_STAGGER_MS } else { 0 };
            assert_eq!(row.motion.stagger_ms, stagger, "{style:?}");
            let face = (style == StyleId::Editorial).then_some(FontRole::Serif);
            assert_eq!(row.keyword_font, face, "{style:?}");
        }
        // The four styles of before: lines, no stagger, no keyword face.
        for style in [StyleId::Clean, StyleId::Bold, StyleId::Tech, StyleId::Glow] {
            let row = spec(style);
            assert_eq!(row.paging, Paging::Lines, "{style:?}");
            assert_eq!((row.motion.stagger_ms, row.keyword_font), (0, None));
        }
    }

    #[test]
    fn a_presets_decoration_stays_beside_its_line() {
        // Punch: half its 10 lp outline. Comic: half its 12 lp outline and
        // its shadow's 4 lp across. Solo and Neon: their glow's reach.
        assert_eq!(spec(StyleId::Punch).decoration_width(), 10.0);
        assert_eq!(spec(StyleId::Comic).decoration_width(), 2.0 * (6.0 + 4.0));
        assert_eq!(SOLO_GLOW.reach(0.0), 18.0);
        assert_eq!(spec(StyleId::Solo).decoration_width(), 36.0);
        assert_eq!(NEON_GLOW.reach(0.0), 14.0);
        assert_eq!(spec(StyleId::Neon).decoration_width(), 28.0);
    }
}

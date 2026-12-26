//! [ONLY colour values] The colours and fonts a style is drawn in, by role
//! (TS §40.5, D-136). A style names roles; a theme gives each role its value,
//! so that a brand kit (V6.10) is one `Theme`. The values are the table of
//! v4implementation §8.4 (D-139, D-170), all (assumption), reviewed in E-2.

use offcut_types::StyleId;

use crate::display_list::{FontKey, Rgba};
use crate::fonts::FontSet;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Role {
    Text,
    Stroke,
    Accent,
    AccentAlt,
    Panel,
    Backdrop,
    /// A word drawn on the accent: the spoken word on Clean's pill (D-170).
    OnAccent,
    /// A drop shadow, before its opacity (D-170).
    Shadow,
}

/// Which font of the theme a text is set in. Mono is the code font, which a
/// brand kit does not replace (D-136).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FontRole {
    Display,
    Body,
    Mono,
    /// The four display faces of V6.6b (D-677), which the six presets and the
    /// quote card name: a heavy geometric sans, a condensed display, a comic
    /// display, an italic serif. No style of before reads one.
    Heavy,
    Condensed,
    Comic,
    Serif,
    /// Silk's two faces (V6.6b, D-704): the script face of its key word and
    /// the light sans of its lines. No style of before reads one.
    Script,
    Light,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Theme {
    pub text: Rgba,
    pub stroke: Rgba,
    /// The word that is being spoken (Clean: its pill).
    pub accent: Rgba,
    /// A KeywordPop word, FromTo's "to" value.
    pub accent_alt: Rgba,
    pub panel: Rgba,
    pub backdrop: Rgba,
    pub on_accent: Rgba,
    pub shadow: Rgba,
    pub display_font: FontKey,
    pub body_font: FontKey,
    pub mono_font: FontKey,
    pub heavy_font: FontKey,
    pub condensed_font: FontKey,
    pub comic_font: FontKey,
    pub serif_font: FontKey,
    pub script_font: FontKey,
    pub light_font: FontKey,
    /// V6.10 (D-1154): a brand's second colour, for the words the plan marks
    /// and the highlighted numbers. `None` in every style: they are in `accent`.
    pub marked: Option<Rgba>,
}

const fn opaque(r: u8, g: u8, b: u8) -> Rgba {
    Rgba { r, g, b, a: 255 }
}

/// 85% of 255, the panels' opacity (D-139).
const PANEL_ALPHA: u8 = 217;

const WHITE: Rgba = opaque(255, 255, 255);
/// `#101014`.
const DARK: Rgba = opaque(16, 16, 20);
/// V6.6b (D-712, P321e): the text moment's scrim, `#101014` in every style.
pub const MOMENT_INK: Rgba = DARK;
/// V6.7 part T (P359b, F8b; moved here in P362c, D-136): the hook title's
/// panel under a look, black at `hook_title::PANEL_ALPHA`.
pub const HOOK_PANEL: Rgba = Rgba {
    a: crate::events::hook_title::PANEL_ALPHA,
    ..opaque(0, 0, 0)
};
/// `#FFD60A`.
const YELLOW: Rgba = opaque(255, 214, 10);
/// `#FF5E3A`, Bold's KeywordPop.
const ORANGE: Rgba = opaque(255, 94, 58);
/// `#3DDC84`, Tech's spoken word.
const GREEN: Rgba = opaque(61, 220, 132);
/// `#E8F0EA`, Tech's text.
const PALE_GREEN: Rgba = opaque(232, 240, 234);
/// `#111114`, the word on Clean's pill.
const INK: Rgba = opaque(17, 17, 20);
/// `#101014` at 85%: Clean's and Bold's panel.
const PANEL: Rgba = Rgba {
    a: PANEL_ALPHA,
    ..DARK
};
/// `#0B0F0C` at 85%: Tech's panel.
const TECH_PANEL: Rgba = Rgba {
    a: PANEL_ALPHA,
    ..opaque(11, 15, 12)
};
/// What the canvas shows where no video is (D-133), and a shadow's colour.
const BLACK: Rgba = opaque(0, 0, 0);
/// V6.6b (D-678; assumptions, CP 2). `#FF4D4D`, Comic's KeywordPop.
const COMIC_RED: Rgba = opaque(255, 77, 77);
/// `#FFE08A`, Editorial's spoken word and its keyword.
const CREAM: Rgba = opaque(255, 224, 138);
/// `#00F0FF`, Neon's spoken word.
const NEON_CYAN: Rgba = opaque(0, 240, 255);
/// `#FF3DF2`, Neon's KeywordPop.
const NEON_PINK: Rgba = opaque(255, 61, 242);
/// Silk's key word (V6.6b, D-705; assumption, the Silk page): a warm yellow.
const SILK_YELLOW: Rgba = opaque(255, 209, 102);

/// Keys of `FontSet::embedded()`.
const INTER_700: FontKey = FontKey(0);
const INTER_900: FontKey = FontKey(1);
const JETBRAINS_MONO_700: FontKey = FontKey(2);
const INTER_800: FontKey = FontKey(4);

/// Clean, the default (D-170): white Inter 800 with a dark stroke, the
/// spoken word in ink on a yellow pill.
fn clean() -> Theme {
    Theme {
        text: WHITE,
        stroke: DARK,
        accent: YELLOW,
        accent_alt: YELLOW,
        panel: PANEL,
        backdrop: BLACK,
        on_accent: INK,
        shadow: BLACK,
        display_font: INTER_800,
        body_font: INTER_700,
        mono_font: JETBRAINS_MONO_700,
        heavy_font: FontSet::HEAVY,
        condensed_font: FontSet::CONDENSED,
        comic_font: FontSet::COMIC,
        serif_font: FontSet::SERIF,
        script_font: FontSet::SCRIPT,
        light_font: FontSet::LIGHT,
        marked: None,
    }
}

/// Bold (D-170): Clean's colours in Inter 900, a KeywordPop in orange.
fn bold() -> Theme {
    Theme {
        accent_alt: ORANGE,
        display_font: INTER_900,
        ..clean()
    }
}

/// Tech, "Mono" in the interface (D-139): pale green JetBrains Mono on a
/// dark green panel, the spoken word in green.
fn tech() -> Theme {
    Theme {
        text: PALE_GREEN,
        accent: GREEN,
        accent_alt: GREEN,
        panel: TECH_PANEL,
        display_font: JETBRAINS_MONO_700,
        ..clean()
    }
}

/// Glow (V6.2, D-480): Clean's colours, white Inter 800 and yellow for the
/// spoken word and a keyword. The glow takes each word's own colour, so it
/// needs no colour of its own.
fn glow() -> Theme {
    clean()
}

/// Punch (V6.6b, D-678): Clean's colours, a KeywordPop in Bold's orange. Its
/// captions are set in the heavy face, which the row names.
fn punch() -> Theme {
    Theme {
        accent_alt: ORANGE,
        ..clean()
    }
}

/// Solo (V6.6b, D-678): Clean's colours; the one word is white, a keyword
/// yellow.
fn solo() -> Theme {
    clean()
}

/// Comic (V6.6b, D-678): white on a black outline, the spoken word yellow,
/// a KeywordPop in red.
fn comic() -> Theme {
    Theme {
        stroke: BLACK,
        accent_alt: COMIC_RED,
        ..clean()
    }
}

/// Editorial (V6.6b, D-678): white, the spoken word and the serif keyword in
/// a soft cream.
fn editorial() -> Theme {
    Theme {
        accent: CREAM,
        accent_alt: CREAM,
        ..clean()
    }
}

/// Neon (V6.6b, D-678): white, the spoken word cyan and a KeywordPop pink,
/// each glowing in its own colour.
fn neon() -> Theme {
    Theme {
        accent: NEON_CYAN,
        accent_alt: NEON_PINK,
        ..clean()
    }
}

/// Type (V6.6b, D-678): Clean's colours and Inter 800.
fn type_on() -> Theme {
    clean()
}

/// Silk (V6.6b, D-705; assumption, the Silk page): Clean's white lines, the
/// key word in a warm yellow. The light and the script face are every
/// theme's (`clean()`).
fn silk() -> Theme {
    Theme {
        accent: SILK_YELLOW,
        accent_alt: SILK_YELLOW,
        ..clean()
    }
}

impl Theme {
    pub fn default_for(style: StyleId) -> Theme {
        match style {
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

    pub fn color(&self, r: Role) -> Rgba {
        match r {
            Role::Text => self.text,
            Role::Stroke => self.stroke,
            Role::Accent => self.accent,
            Role::AccentAlt => self.accent_alt,
            Role::Panel => self.panel,
            Role::Backdrop => self.backdrop,
            Role::OnAccent => self.on_accent,
            Role::Shadow => self.shadow,
        }
    }

    /// The colour of a caption word in the role `r`, or of what marks it
    /// (V6.10, D-1154): `color(r)`, but a mark or a number that is not being
    /// `said` is in the brand's second colour, when there is one.
    pub fn marked_color(&self, r: Role, said: bool) -> Rgba {
        self.marked
            .filter(|_| r == Role::Accent && !said)
            .unwrap_or(self.color(r))
    }

    pub fn font(&self, r: FontRole) -> FontKey {
        match r {
            FontRole::Display => self.display_font,
            FontRole::Body => self.body_font,
            FontRole::Mono => self.mono_font,
            FontRole::Heavy => self.heavy_font,
            FontRole::Condensed => self.condensed_font,
            FontRole::Comic => self.comic_font,
            FontRole::Serif => self.serif_font,
            FontRole::Script => self.script_font,
            FontRole::Light => self.light_font,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::styles::spec;

    fn rgba(r: u8, g: u8, b: u8, a: u8) -> Rgba {
        Rgba { r, g, b, a }
    }

    #[test]
    fn each_style_is_drawn_in_the_colours_and_fonts_of_its_row() {
        // v4implementation §8.4: text, stroke, accent, accent_alt, panel.
        let rows = [
            (
                StyleId::Clean,
                (255, 255, 255),
                (255, 214, 10),
                (16, 16, 20),
            ),
            (StyleId::Bold, (255, 255, 255), (255, 94, 58), (16, 16, 20)),
            (StyleId::Tech, (232, 240, 234), (61, 220, 132), (11, 15, 12)),
        ];
        for (style, text, alt, panel) in rows {
            let theme = Theme::default_for(style);
            assert_eq!(theme.text, rgba(text.0, text.1, text.2, 255), "{style:?}");
            assert_eq!(theme.stroke, rgba(16, 16, 20, 255), "{style:?}");
            assert_eq!(theme.accent_alt, rgba(alt.0, alt.1, alt.2, 255));
            assert_eq!(theme.panel, rgba(panel.0, panel.1, panel.2, 217));
            assert_eq!(theme.backdrop, rgba(0, 0, 0, 255), "{style:?}");
            // The pill's word #111114 and a shadow's black (D-170).
            assert_eq!(theme.on_accent, rgba(17, 17, 20, 255), "{style:?}");
            assert_eq!(theme.shadow, rgba(0, 0, 0, 255), "{style:?}");
            assert_eq!(theme.body_font, INTER_700, "{style:?}");
            assert_eq!(theme.mono_font, JETBRAINS_MONO_700, "{style:?}");
        }
        let accent = |style| Theme::default_for(style).accent;
        assert_eq!(accent(StyleId::Clean), rgba(255, 214, 10, 255));
        assert_eq!(accent(StyleId::Bold), rgba(255, 214, 10, 255));
        assert_eq!(accent(StyleId::Tech), rgba(61, 220, 132, 255));
        // Clean's KeywordPop is its accent.
        assert_eq!(
            Theme::default_for(StyleId::Clean).accent_alt,
            accent(StyleId::Clean)
        );
    }

    #[test]
    fn each_style_sets_its_captions_in_its_rows_font() {
        // Inter 800 (key 4, D-170), Inter 900, JetBrains Mono 700.
        let fonts = [
            (StyleId::Clean, FontKey(4)),
            (StyleId::Bold, FontKey(1)),
            (StyleId::Tech, FontKey(2)),
        ];
        for (style, key) in fonts {
            let theme = Theme::default_for(style);
            assert_eq!(theme.font(spec(style).font), key, "{style:?}");
        }
    }

    #[test]
    fn every_style_has_the_four_display_faces_and_no_style_of_before_reads_one() {
        // D-677: keys 5 to 8 of `FontSet::embedded()`, the same in every theme.
        for style in [StyleId::Clean, StyleId::Bold, StyleId::Tech, StyleId::Glow] {
            let theme = Theme::default_for(style);
            assert_eq!(theme.font(FontRole::Heavy), FontKey(5), "{style:?}");
            assert_eq!(theme.font(FontRole::Condensed), FontKey(6), "{style:?}");
            assert_eq!(theme.font(FontRole::Comic), FontKey(7), "{style:?}");
            assert_eq!(theme.font(FontRole::Serif), FontKey(8), "{style:?}");
            assert!(
                matches!(spec(style).font, FontRole::Display | FontRole::Mono),
                "{style:?}"
            );
        }
    }

    #[test]
    fn silk_is_white_with_a_warm_yellow_key_word_in_the_light_and_script_faces() {
        // V6.6b (D-704, D-705): keys 10 and 9 of the embedded set.
        let theme = Theme::default_for(StyleId::Silk);
        let row = spec(StyleId::Silk);
        assert_eq!(theme.font(row.font), FontKey(10));
        assert_eq!(
            row.keyword_font.map(|role| theme.font(role)),
            Some(FontKey(9))
        );
        assert_eq!(theme.color(row.fill), opaque(255, 255, 255));
        assert_eq!(theme.color(row.pop), opaque(255, 209, 102));
        assert_eq!(theme.accent, theme.accent_alt);
        // Everything else is Clean's.
        let clean = Theme {
            accent: theme.accent,
            accent_alt: theme.accent_alt,
            ..clean()
        };
        assert_eq!(theme, clean);
    }

    #[test]
    fn glow_is_drawn_in_cleans_colours_and_fonts() {
        assert_eq!(Theme::default_for(StyleId::Glow), clean());
        assert_eq!(Theme::default_for(StyleId::Glow).display_font, INTER_800);
    }

    #[test]
    fn each_preset_is_drawn_in_the_colours_and_face_of_its_row() {
        // V6.6b (D-678): the caption face, the spoken word, a KeywordPop.
        let rows = [
            (StyleId::Punch, FontKey(5), (255, 214, 10), (255, 94, 58)),
            (StyleId::Solo, FontKey(6), (255, 214, 10), (255, 214, 10)),
            (StyleId::Comic, FontKey(7), (255, 214, 10), (255, 77, 77)),
            (
                StyleId::Editorial,
                FontKey(0),
                (255, 224, 138),
                (255, 224, 138),
            ),
            (StyleId::Neon, FontKey(5), (0, 240, 255), (255, 61, 242)),
            (StyleId::Type, FontKey(4), (255, 214, 10), (255, 214, 10)),
        ];
        for (style, face, accent, alt) in rows {
            let theme = Theme::default_for(style);
            assert_eq!(theme.font(spec(style).font), face, "{style:?}");
            assert_eq!(theme.text, rgba(255, 255, 255, 255), "{style:?}");
            assert_eq!(theme.accent, rgba(accent.0, accent.1, accent.2, 255));
            assert_eq!(theme.accent_alt, rgba(alt.0, alt.1, alt.2, 255));
            // What the cards read is Clean's in every preset.
            assert_eq!(theme.display_font, INTER_800, "{style:?}");
            assert_eq!(theme.body_font, INTER_700, "{style:?}");
            assert_eq!(theme.panel, clean().panel, "{style:?}");
        }
        // Only Comic's outline is black; only Editorial has a keyword face.
        assert_eq!(
            Theme::default_for(StyleId::Comic).stroke,
            rgba(0, 0, 0, 255)
        );
        let keyword = |style| spec(style).keyword_font.map(|role| clean().font(role));
        assert_eq!(keyword(StyleId::Editorial), Some(FontKey(8)));
        assert_eq!(keyword(StyleId::Punch), None);
        assert_eq!(keyword(StyleId::Clean), None);
    }

    #[test]
    fn every_theme_has_silk_s_two_faces_and_none_of_the_ten_styles_reads_one() {
        // D-704: keys 9 and 10 of `FontSet::embedded()`, the same in every theme.
        let ten = [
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
        ];
        for style in ten {
            let theme = Theme::default_for(style);
            assert_eq!(theme.font(FontRole::Script), FontKey(9), "{style:?}");
            assert_eq!(theme.font(FontRole::Light), FontKey(10), "{style:?}");
            let row = spec(style);
            assert!(
                !matches!(row.font, FontRole::Script | FontRole::Light),
                "{style:?}"
            );
            assert!(
                !matches!(row.keyword_font, Some(FontRole::Script | FontRole::Light)),
                "{style:?}"
            );
        }
    }
}

//! V6.10 (v6.10implementation D-1112, §6.2): a person's brand as the scene
//! takes it. A kit is a theme in which one or two roles have another colour;
//! every other role stays the style's. The colours come here already made
//! readable by the page (D-1111, `fixtures/brand/colors.json`): what is
//! given is what is drawn.

use offcut_types::StyleId;

use crate::display_list::Rgba;
use crate::theme::Theme;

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
/// `second` the key word's colour, or `main` without one (AC-3). Without
/// `main` the style's own theme; a second colour alone changes nothing.
pub fn theme(style: StyleId, main: Option<Rgba>, second: Option<Rgba>) -> Theme {
    let own = Theme::default_for(style);
    match main {
        Some(main) => Theme {
            accent: main,
            accent_alt: second.unwrap_or(main),
            ..own
        },
        None => own,
    }
}

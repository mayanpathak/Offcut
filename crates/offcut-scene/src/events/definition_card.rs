//! DefinitionCard (V6.6b, v6.6bimplementation section 8, D-666; Prompt
//! 317): a term the speaker explains, on a card. The term in the display
//! face at up to `DEF_TERM_SIZE_MAX` with an underline in the accent, and
//! the gloss under it in the body face on up to `DEF_GLOSS_MAX_LINES`
//! lines, fading in `DEF_GLOSS_DELAY_MS` after the card. The card holds
//! `DEF_HOLD_MS` after the item's last word. The captions keep running under
//! it (D-671).
//!
//! The term and the gloss are the validated item's labels (`validate_look`:
//! V-4 on each, the term 24 characters, the gloss 72). They are shaped
//! here: the term at the largest size of its ladder that is no wider than
//! the card, the gloss at the largest of its own at which it breaks into no
//! more lines than it may have and the card keeps to its room (D-672: it
//! may grow past the zone's top); a definition that cannot fit is not laid
//! out.

use offcut_types::{Look, OutMs, OutSpan};

use crate::SceneError;
use crate::card::{self, Frame};
use crate::display_list::{DrawCmd, Rect, Rgba};
use crate::easing::{self, bezier};
use crate::events::Text;
use crate::fonts::FontSet;
use crate::theme::{FontRole, Theme};

/// The term's font and its sizes, the largest first (section 8: 56 lp;
/// assumption, CP 1).
pub const DEF_TERM_FONT: FontRole = FontRole::Display;
pub const DEF_TERM_SIZE_MAX: f32 = 56.0;
pub const DEF_TERM_SIZE_MIN: f32 = 36.0;
/// The gloss's font, its sizes and the most lines it is set on (section 8:
/// 36 lp, up to 3 lines).
pub const DEF_GLOSS_FONT: FontRole = FontRole::Body;
pub const DEF_GLOSS_SIZE_MAX: f32 = 36.0;
pub const DEF_GLOSS_SIZE_MIN: f32 = 26.0;
pub const DEF_GLOSS_MAX_LINES: usize = 3;
/// The room between two lines of the gloss, as a share of its size.
pub const DEF_LINE_GAP: f32 = 0.18;
/// The underline: its thickness, the room above it (under the term's
/// baseline) and the room under it (above the gloss).
pub const DEF_RULE_H: f32 = 4.0;
pub const DEF_RULE_GAP: f32 = 10.0;
pub const DEF_GLOSS_GAP: f32 = 18.0;
/// The gloss fades in over `DEF_GLOSS_IN_MS`, `DEF_GLOSS_DELAY_MS` after the
/// card comes in (section 8: "term, then gloss 120 ms later").
pub const DEF_GLOSS_DELAY_MS: u32 = 120;
pub const DEF_GLOSS_IN_MS: u32 = 160;
/// The card stays this long after the item's last word, then fades.
pub const DEF_HOLD_MS: u32 = 1_500;

/// A DefinitionCard laid out: its card, its term, the underline under the
/// term, and the gloss's lines, each text with its left and its baseline.
#[derive(Clone, Debug, PartialEq)]
pub struct Track {
    frame: Frame,
    term: (Text, f32, f32),
    rule: Rect,
    gloss: Vec<(Text, f32, f32)>,
    ink: Rgba,
    accent: Rgba,
}

impl Track {
    /// The card the definition is drawn in.
    pub fn frame(&self) -> &Frame {
        &self.frame
    }

    /// The card, for the scene's look to set (`Scene::with_look`).
    pub(crate) fn frame_mut(&mut self) -> &mut Frame {
        &mut self.frame
    }

    /// The term as it is set, and its size.
    pub fn term(&self) -> (String, f32) {
        let (text, _, _) = &self.term;
        let size = text.runs.first().map_or(0.0, |run| run.size);
        (words(text), size)
    }

    /// The gloss as it is set: each line's words.
    pub fn gloss(&self) -> Vec<String> {
        self.gloss.iter().map(|(line, _, _)| words(line)).collect()
    }

    /// How long after the card comes in the gloss has faded in.
    pub fn settles_ms(&self) -> u32 {
        DEF_GLOSS_DELAY_MS + DEF_GLOSS_IN_MS
    }
}

fn words(text: &Text) -> String {
    text.runs.iter().map(|r| r.text.as_str()).collect()
}

/// `term` over `gloss` in the event zone `zone`, shown over `span` and held
/// `DEF_HOLD_MS`. `None` when either has no word, the term is wider than the
/// card at its smallest size, or the gloss cannot be set on
/// `DEF_GLOSS_MAX_LINES` lines inside the card's room at its smallest size.
pub fn layout(
    (term, gloss): (&str, &str),
    (span, zone): (OutSpan, Rect),
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Option<Track>, SceneError> {
    let (term, glossed): (&str, Vec<&str>) = (term.trim(), gloss.split_whitespace().collect());
    if term.is_empty() || glossed.is_empty() {
        return Ok(None);
    }
    let width = card::inner_width(zone);
    let term_face = (theme.font(DEF_TERM_FONT), fonts);
    let sizes = card::ladder(DEF_TERM_SIZE_MAX, DEF_TERM_SIZE_MIN);
    let Some(term) = card::fit(term, term_face, sizes, width)? else {
        return Ok(None);
    };
    let head = term.height() + DEF_RULE_GAP + DEF_RULE_H + DEF_GLOSS_GAP;
    let room = card::body_room(zone, None) - head;
    let gloss_face = (theme.font(DEF_GLOSS_FONT), fonts);
    let mut chosen = None;
    for size in card::ladder(DEF_GLOSS_SIZE_MAX, DEF_GLOSS_SIZE_MIN) {
        let Some(lines) = card::broken(&glossed, gloss_face, size, width)? else {
            continue;
        };
        let line = lines.iter().map(Text::height).fold(0.0, f32::max);
        let gap = size * DEF_LINE_GAP;
        let height = line * lines.len() as f32 + gap * lines.len().saturating_sub(1) as f32;
        if lines.len() <= DEF_GLOSS_MAX_LINES && height <= room + 0.01 {
            chosen = Some((lines, line, gap, height));
            break;
        }
    }
    let Some((lines, line, gap, height)) = chosen else {
        return Ok(None);
    };

    let widest = lines
        .iter()
        .map(|line| line.width)
        .fold(term.width, f32::max);
    let look = (theme, Look::none());
    let body = (widest, head + height);
    let Some(frame) = card::frame(zone, body, None, span, DEF_HOLD_MS, look) else {
        return Ok(None);
    };
    let body = frame.body();
    // The term at the body's top left; the underline under it, as wide as
    // it; the gloss's lines under that, from the body's left.
    let term_baseline = body.y + term.ascent;
    let rule = Rect {
        x: body.x,
        y: body.y + term.height() + DEF_RULE_GAP,
        w: term.width,
        h: DEF_RULE_H,
    };
    let top = rule.y + DEF_RULE_H + DEF_GLOSS_GAP;
    let gloss = lines
        .into_iter()
        .enumerate()
        .map(|(i, text)| {
            let baseline = top + (line + gap) * i as f32 + text.ascent;
            (text, body.x, baseline)
        })
        .collect();
    Ok(Some(Track {
        frame,
        term: (term, body.x, term_baseline),
        rule,
        gloss,
        ink: theme.text,
        accent: theme.accent,
    }))
}

/// How far the gloss has faded in `since` ms after the card came in, eased:
/// 0 before `DEF_GLOSS_DELAY_MS`, 1 from `DEF_GLOSS_IN_MS` after it.
fn gloss_in(since: u32) -> f32 {
    let Some(into) = since.checked_sub(DEF_GLOSS_DELAY_MS) else {
        return 0.0;
    };
    if into >= DEF_GLOSS_IN_MS {
        return 1.0;
    }
    bezier(easing::OUT, into as f32 / DEF_GLOSS_IN_MS as f32)
}

/// Adds the definition as it looks at `t`: its card, the term and its
/// underline, and the gloss as far as it has faded in; nothing outside the
/// card's time.
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    draw_as(track, t, track.frame.glass(), out);
}

/// `draw`, its card on glass when `glass` and else on its solid panel: a
/// stage draws every card solid (D-681).
pub(crate) fn draw_as(track: &Track, t: OutMs, glass: bool, out: &mut Vec<DrawCmd>) {
    let since = t.get().saturating_sub(track.frame.enters().get());
    card::draw_frame(&track.frame, t, glass, out, |out| {
        let (term, x, baseline) = &track.term;
        card::push_text(term, (*x, *baseline), track.ink, out);
        out.push(DrawCmd::FillRect {
            rect: track.rule,
            radius: DEF_RULE_H / 2.0,
            color: track.accent,
        });
        let e = gloss_in(since);
        if e <= 0.0 {
            return;
        }
        let entering = e < 1.0;
        if entering {
            out.push(DrawCmd::PushLayer {
                opacity: e,
                clip: None,
            });
        }
        for (line, x, baseline) in &track.gloss {
            card::push_text(line, (*x, *baseline), track.ink, out);
        }
        if entering {
            out.push(DrawCmd::PopLayer);
        }
    });
}

#[cfg(test)]
mod tests {
    use offcut_types::{CaptionPlacement, StyleId};

    use super::*;
    use crate::safe_area::{ZoneId, zone};

    fn lay(term: &str, gloss: &str) -> Option<Track> {
        let theme = Theme::default_for(StyleId::Clean);
        let span = OutSpan::new(OutMs::new(1_000), OutMs::new(3_000)).unwrap();
        let place = zone(ZoneId::Event, CaptionPlacement::bottom());
        layout((term, gloss), (span, place), (&theme, &FontSet::embedded())).unwrap()
    }

    #[test]
    fn a_short_definition_is_set_at_its_largest_sizes() {
        let track = lay("Batching", "Doing every edit of one kind at once").unwrap();
        assert_eq!(track.term(), ("Batching".to_owned(), DEF_TERM_SIZE_MAX));
        assert_eq!(track.gloss(), ["Doing every edit of one kind at once"]);
        // The underline is under the term, as wide as it.
        let (term, x, baseline) = &track.term;
        assert!(track.rule.y > *baseline);
        assert_eq!((track.rule.x, track.rule.w), (*x, term.width));
        assert_eq!(track.frame().leaves(), OutMs::new(3_000 + DEF_HOLD_MS));
    }

    #[test]
    fn no_word_is_no_card_and_a_long_gloss_keeps_to_three_lines() {
        assert_eq!(lay("  ", "a gloss"), None);
        assert_eq!(lay("Term", "   "), None);
        let long =
            "The part of a video the viewer sees first decides whether they stay for the rest";
        let track = lay("Hook", long).unwrap();
        assert!(track.gloss().len() <= DEF_GLOSS_MAX_LINES);
        assert_eq!(track.gloss().join(" "), long);
    }

    #[test]
    fn the_gloss_comes_in_after_the_term() {
        assert_eq!(gloss_in(0), 0.0);
        assert_eq!(gloss_in(DEF_GLOSS_DELAY_MS), 0.0);
        assert!(gloss_in(DEF_GLOSS_DELAY_MS + 80) > 0.0);
        assert_eq!(gloss_in(DEF_GLOSS_DELAY_MS + DEF_GLOSS_IN_MS), 1.0);
        let track = lay("Batching", "Doing every edit of one kind at once").unwrap();
        let at = |ms: u32| {
            let mut out = Vec::new();
            draw(&track, OutMs::new(ms), &mut out);
            out
        };
        let glyphs = |cmds: &[DrawCmd]| {
            cmds.iter()
                .filter(|c| matches!(c, DrawCmd::GlyphRun { .. }))
                .count()
        };
        assert_eq!(glyphs(&at(1_000 + DEF_GLOSS_DELAY_MS)), 1, "the term alone");
        assert_eq!(glyphs(&at(1_000 + track.settles_ms())), 2);
    }
}

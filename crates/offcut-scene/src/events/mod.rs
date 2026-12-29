//! The visuals of plan items (TS §19.5, §40.5): one file per kind of the
//! catalog (INV-23), each laid out once and drawn per frame.

pub mod big_emoji;
pub mod checklist;
pub mod definition_card;
pub mod emoji;
pub mod emphasis;
// V6.6b (P316, D-688): the end card over the held last frame.
pub mod end_card;
pub mod from_to;
pub mod hook_title;
pub mod icon_pop;
pub mod keyword_pop;
// V6.6b (P321d, D-713, D-714): the text moment's block.
pub mod kinetic_moment;
pub mod list_builder;
pub mod list_reveal;
pub mod number_moment;
pub mod number_reveal;
pub mod punch_in;
pub mod quote_card;
// V6.6b (D-684, P323): the video inside a shape.
pub mod shape_frame;
pub mod step_tracker;
pub mod timeline;
// V6.11 (P599, D-1200): the opening title behind the person.
pub mod title_behind;
// V6.6b (D-684, P324): the wipe at a change of topic.
pub mod transition;
pub mod versus;

use offcut_plan::ValidItem;
use offcut_types::{EventKind, EventParams, OutMs, OutSpan, TimeMap, Transcript};

use crate::SceneError;
use crate::display_list::{DrawCmd, FontKey, Rect};
use crate::fonts::FontSet;
use crate::layout::{ShapedRun, shape};
use crate::styles::StyleSpec;
use crate::theme::Theme;

/// An item laid out: everything `draw` needs, so that drawing a frame
/// shapes no text.
#[derive(Clone, Debug, PartialEq)]
pub enum EventTrack {
    NumberReveal(number_reveal::Track),
    ListReveal(list_reveal::Track),
    FromTo(from_to::Track),
    KeywordPop(keyword_pop::Track),
    /// V6.2 (D-478): the plan's zoom, drawn by the video track.
    PunchIn(punch_in::Track),
    /// V6.2 (D-481): a word marked in the captions, drawn by them.
    Emphasis(emphasis::Track),
    /// V6.2 (D-483): an emoji by its word, drawn with the captions.
    Emoji(emoji::Track),
    /// V6.2 (D-483): an icon on a disc in the event zone.
    IconPop(icon_pop::Track),
    /// V6.2 (D-484): the hook's lockup over the first 2 s.
    HookTitle(hook_title::Track),
    /// V6.6b (D-669, P298): a list that builds on a card.
    ListBuilder(list_builder::Track),
    /// V6.6b (D-669, P299): a number on a card, counting up or filling a bar.
    NumberMoment(number_moment::Track),
    /// V6.6b (D-669, P300): a quote on a card, in the speaker's own words.
    QuoteCard(quote_card::Track),
    /// V6.6b (P301): two sides compared on a card.
    Versus(versus::Track),
    /// V6.6b (D-679, P310): an emoji drawn big in the event zone, for its sentence.
    BigEmoji(big_emoji::Track),
    /// V6.6b (D-688, P316): the end card, over the hold that ends the map.
    EndCard(end_card::Track),
    /// V6.6b (P317): a term and what it means, on a card.
    DefinitionCard(definition_card::Track),
    /// V6.6b (P318): the steps the speaker walks through, on a card.
    StepTracker(step_tracker::Track),
    /// V6.6b (P319): moments in time down a line, on a card.
    Timeline(timeline::Track),
    /// V6.6b (P320): things ticked off, on a card.
    Checklist(checklist::Track),
    /// V6.6b (D-712, P321e): a key sentence over the dimmed picture.
    KineticMoment(kinetic_moment::Track),
    /// V6.6b (D-684, P323): the video inside a circle or a rounded square.
    ShapeFrame(shape_frame::Track),
    /// V6.6b (D-684, P324): a shape in the accent colour sweeping across.
    Transition(transition::Track),
}

impl EventTrack {
    /// The catalog kind the track draws (INV-23).
    pub fn kind(&self) -> EventKind {
        match self {
            EventTrack::NumberReveal(_) => EventKind::NumberReveal,
            EventTrack::ListReveal(_) => EventKind::ListReveal,
            EventTrack::FromTo(_) => EventKind::FromTo,
            EventTrack::KeywordPop(_) => EventKind::KeywordPop,
            EventTrack::PunchIn(_) => EventKind::PunchIn,
            EventTrack::Emphasis(_) => EventKind::Emphasis,
            EventTrack::Emoji(_) => EventKind::Emoji,
            EventTrack::IconPop(_) => EventKind::IconPop,
            EventTrack::HookTitle(_) => EventKind::HookTitle,
            EventTrack::ListBuilder(_) => EventKind::ListBuilder,
            EventTrack::NumberMoment(_) => EventKind::NumberMoment,
            EventTrack::QuoteCard(_) => EventKind::QuoteCard,
            EventTrack::Versus(_) => EventKind::Versus,
            // A big emoji is an emoji of the plan's: its place is `big`.
            EventTrack::BigEmoji(_) => EventKind::Emoji,
            EventTrack::EndCard(_) => EventKind::EndCard,
            EventTrack::DefinitionCard(_) => EventKind::DefinitionCard,
            EventTrack::StepTracker(_) => EventKind::StepTracker,
            EventTrack::Timeline(_) => EventKind::Timeline,
            EventTrack::Checklist(_) => EventKind::Checklist,
            EventTrack::KineticMoment(_) => EventKind::KineticMoment,
            EventTrack::ShapeFrame(_) => EventKind::ShapeFrame,
            EventTrack::Transition(_) => EventKind::Transition,
        }
    }

    /// V6.6b (D-669): the card a track is drawn in; `None` for a kind that
    /// is not a card.
    pub fn card(&self) -> Option<&crate::card::Frame> {
        match self {
            EventTrack::ListBuilder(track) => Some(track.frame()),
            EventTrack::NumberMoment(track) => Some(track.frame()),
            EventTrack::QuoteCard(track) => Some(track.frame()),
            EventTrack::Versus(track) => Some(track.frame()),
            // V6.6b (P316): the end card is a card, on glass as the look says.
            EventTrack::EndCard(track) => Some(track.frame()),
            EventTrack::DefinitionCard(track) => Some(track.frame()),
            EventTrack::StepTracker(track) => Some(track.frame()),
            EventTrack::Timeline(track) => Some(track.frame()),
            EventTrack::Checklist(track) => Some(track.frame()),
            EventTrack::NumberReveal(_)
            | EventTrack::ListReveal(_)
            | EventTrack::FromTo(_)
            | EventTrack::KeywordPop(_)
            | EventTrack::PunchIn(_)
            | EventTrack::Emphasis(_)
            | EventTrack::Emoji(_)
            | EventTrack::IconPop(_)
            | EventTrack::BigEmoji(_)
            | EventTrack::KineticMoment(_)
            | EventTrack::ShapeFrame(_)
            | EventTrack::Transition(_)
            | EventTrack::HookTitle(_) => None,
        }
    }

    /// V6.6b (P303): `card`, to change: the scene's look sets its glass and
    /// where it stands (`Scene::with_look`).
    pub(crate) fn card_mut(&mut self) -> Option<&mut crate::card::Frame> {
        match self {
            EventTrack::ListBuilder(track) => Some(track.frame_mut()),
            EventTrack::NumberMoment(track) => Some(track.frame_mut()),
            EventTrack::QuoteCard(track) => Some(track.frame_mut()),
            EventTrack::Versus(track) => Some(track.frame_mut()),
            EventTrack::EndCard(track) => Some(track.frame_mut()),
            EventTrack::DefinitionCard(track) => Some(track.frame_mut()),
            EventTrack::StepTracker(track) => Some(track.frame_mut()),
            EventTrack::Timeline(track) => Some(track.frame_mut()),
            EventTrack::Checklist(track) => Some(track.frame_mut()),
            EventTrack::NumberReveal(_)
            | EventTrack::ListReveal(_)
            | EventTrack::FromTo(_)
            | EventTrack::KeywordPop(_)
            | EventTrack::PunchIn(_)
            | EventTrack::Emphasis(_)
            | EventTrack::Emoji(_)
            | EventTrack::IconPop(_)
            | EventTrack::BigEmoji(_)
            | EventTrack::KineticMoment(_)
            | EventTrack::ShapeFrame(_)
            | EventTrack::Transition(_)
            | EventTrack::HookTitle(_) => None,
        }
    }
}

/// `None` only for an item that cannot be drawn: a number that cannot fit
/// (TS §19.7), a from-to whose values cannot fit or whose second value has
/// no program time, a list with nothing to show. `span` is the item's
/// program time and `zone` the clip's event zone (D-171): when and where it
/// is shown.
pub fn layout(
    item: &ValidItem,
    (span, zone): (OutSpan, Rect),
    t: &Transcript,
    map: &TimeMap,
    style: &StyleSpec,
    theme: &Theme,
    fonts: &FontSet,
) -> Result<Option<EventTrack>, SceneError> {
    // The visuals are placed by the item's resolved values and its times:
    // nothing reads the transcript's words (D-121).
    let _ = t;
    let look = (style, theme, fonts);
    match &item.params {
        EventParams::NumberReveal { value, label } => {
            let label = label.as_deref();
            let track = number_reveal::layout(value, label, span, zone, style, theme, fonts)?;
            Ok(track.map(EventTrack::NumberReveal))
        }
        EventParams::ListReveal { header, items, .. } => {
            let track = list_reveal::layout(header, items, (span, zone), map, look)?;
            Ok(track.map(EventTrack::ListReveal))
        }
        EventParams::FromTo { from, to, .. } => {
            // Its second value steps in at the item's mark (§8.7).
            let at = item.marks.first().and_then(|mark| map.to_out(*mark));
            let track = from_to::layout((from, to), (span, at), zone, look)?;
            Ok(track.map(EventTrack::FromTo))
        }
        EventParams::KeywordPop { word } => Ok(Some(EventTrack::KeywordPop(keyword_pop::layout(
            *word, span,
        )))),
        // V6.2 (D-478): a zoom over the item's program span.
        EventParams::PunchIn { scale, motion } => Ok(Some(EventTrack::PunchIn(punch_in::layout(
            *scale, *motion, span,
        )))),
        // V6.2 (D-481): a word the captions mark, from its program start.
        EventParams::Emphasis {
            word,
            treatment,
            size,
        } => Ok(Some(EventTrack::Emphasis(emphasis::layout(
            *word, *treatment, *size, span,
        )))),
        // V6.2 (D-483): an emoji by its word, placed by `build_scene` from
        // its chunk; an icon on a disc in the event zone.
        EventParams::Emoji { word, emoji, place } => Ok(Some(EventTrack::Emoji(emoji::layout(
            *word, *emoji, *place, span,
        )))),
        EventParams::IconPop { word, icon } => Ok(Some(EventTrack::IconPop(icon_pop::layout(
            *word, *icon, span, zone, theme,
        )))),
        // V6.2 (D-484): the hook's lockup over the program's first 2 s, in the
        // safe area (the zone "hook"), not the item's span; none when it
        // cannot fit, so not drawn and not counted.
        EventParams::HookTitle { text, accent } => {
            let duration = OutMs::new(map.out_duration().get());
            let track = hook_title::layout(text, *accent, duration, theme, fonts)?;
            Ok(track.map(EventTrack::HookTitle))
        }
        // V6.6b (P298): a list on a card, a row at each mark.
        EventParams::ListBuilder { header, items } => {
            let points = (items.as_slice(), item.marks.as_slice());
            let track = list_builder::layout(header, points, (span, zone), map, (theme, fonts))?;
            Ok(track.map(EventTrack::ListBuilder))
        }
        // V6.6b (P299): a number on a card, as a count or as a bar (D-668).
        EventParams::NumberMoment { value, form, label } => {
            let place = (span, zone);
            let track =
                number_moment::layout(value, *form, label.as_deref(), place, (theme, fonts))?;
            Ok(track.map(EventTrack::NumberMoment))
        }
        // V6.6b (P300): the validated words of a quote, beside its mark.
        EventParams::QuoteCard { text } => {
            let track = quote_card::layout(text, (span, zone), (theme, fonts))?;
            Ok(track.map(EventTrack::QuoteCard))
        }
        // V6.6b (P301): two sides; the right one steps in at the item's mark, the first
        // word of its number (else `versus::layout` takes the span's middle).
        EventParams::Versus {
            left,
            right,
            left_value,
            right_value,
        } => {
            let at = item.marks.first().and_then(|mark| map.to_out(*mark));
            let values = left_value.as_ref().zip(right_value.as_ref());
            let sides = (left.as_str(), right.as_str());
            let track = versus::layout(sides, values, (span, at), zone, (theme, fonts))?;
            Ok(track.map(EventTrack::Versus))
        }
        // V6.6b (P316, D-688): the request on a card over the hold that ends the map (none
        // without one), not over the item's span.
        EventParams::EndCard { cta } => {
            let track = end_card::layout(cta, map, (theme, fonts))?;
            Ok(track.map(EventTrack::EndCard))
        }
        // V6.6b (P317): a term over its gloss.
        EventParams::DefinitionCard { term, gloss } => {
            let place = (span, zone);
            let track = definition_card::layout((term, gloss), place, (theme, fonts))?;
            Ok(track.map(EventTrack::DefinitionCard))
        }
        // V6.6b (P318): steps on a row of dots, each at its mark as a list's row is.
        EventParams::StepTracker { steps } => {
            let points = (steps.as_slice(), item.marks.as_slice());
            let track = step_tracker::layout(points, (span, zone), map, (theme, fonts))?;
            Ok(track.map(EventTrack::StepTracker))
        }
        // V6.6b (P319): points down a line, each at its mark as a list's row is.
        EventParams::Timeline { points } => {
            let points = (points.as_slice(), item.marks.as_slice());
            let track = timeline::layout(points, (span, zone), map, (theme, fonts))?;
            Ok(track.map(EventTrack::Timeline))
        }
        // V6.6b (P320): rows that tick, each at its mark as a list's row is.
        EventParams::Checklist { items } => {
            let points = (items.as_slice(), item.marks.as_slice());
            let track = checklist::layout(points, (span, zone), map, (theme, fonts))?;
            Ok(track.map(EventTrack::Checklist))
        }
        // V6.6b (D-684, P323): the shape the video is held in; it draws nothing of its own.
        EventParams::ShapeFrame { shape } => Ok(Some(EventTrack::ShapeFrame(shape_frame::layout(
            *shape, span,
        )))),
        // V6.6b (D-684, P324): the wipe at the program time its word starts; none when the
        // cuts removed that instant.
        EventParams::Transition { at, wipe } => Ok(map
            .to_out(*at)
            .map(|at| EventTrack::Transition(transition::layout(at, *wipe, theme.accent)))),
        // V6.6b (D-712, P321e): the moment's words, each landing at its own mark; none
        // when it is out of its room after the cuts (D-711).
        EventParams::KineticMoment { words, keys } => {
            let said = (words.as_slice(), keys.as_slice());
            let track = kinetic_moment::layout(said, &item.marks, span, map, (theme, fonts))?;
            Ok(track.map(EventTrack::KineticMoment))
        }
    }
}

/// V6.6b (D-681, P303): `draw` for a frame on a stage: a card is on its solid
/// panel there, whatever the look says; every other kind is drawn as `draw`
/// draws it.
pub(crate) fn draw_solid(track: &EventTrack, t: OutMs, out: &mut Vec<DrawCmd>) {
    match track {
        EventTrack::ListBuilder(track) => list_builder::draw_as(track, t, false, out),
        EventTrack::NumberMoment(track) => number_moment::draw_as(track, t, false, out),
        EventTrack::QuoteCard(track) => quote_card::draw_as(track, t, false, out),
        EventTrack::Versus(track) => versus::draw_as(track, t, false, out),
        EventTrack::EndCard(track) => end_card::draw_as(track, t, false, out),
        EventTrack::DefinitionCard(track) => definition_card::draw_as(track, t, false, out),
        EventTrack::StepTracker(track) => step_tracker::draw_as(track, t, false, out),
        EventTrack::Timeline(track) => timeline::draw_as(track, t, false, out),
        EventTrack::Checklist(track) => checklist::draw_as(track, t, false, out),
        EventTrack::NumberReveal(_)
        | EventTrack::ListReveal(_)
        | EventTrack::FromTo(_)
        | EventTrack::KeywordPop(_)
        | EventTrack::PunchIn(_)
        | EventTrack::Emphasis(_)
        | EventTrack::Emoji(_)
        | EventTrack::IconPop(_)
        | EventTrack::BigEmoji(_)
        | EventTrack::KineticMoment(_)
        | EventTrack::ShapeFrame(_)
        | EventTrack::Transition(_)
        | EventTrack::HookTitle(_) => draw(track, t, out),
    }
}

/// Adds what the item shows at `t`; nothing outside its time.
pub fn draw(track: &EventTrack, t: OutMs, out: &mut Vec<DrawCmd>) {
    match track {
        EventTrack::NumberReveal(track) => number_reveal::draw(track, t, out),
        EventTrack::ListReveal(track) => list_reveal::draw(track, t, out),
        EventTrack::FromTo(track) => from_to::draw(track, t, out),
        EventTrack::KeywordPop(track) => keyword_pop::draw(track, t, out),
        EventTrack::PunchIn(track) => punch_in::draw(track, t, out),
        EventTrack::Emphasis(track) => emphasis::draw(track, t, out),
        EventTrack::Emoji(track) => emoji::draw(track, t, out),
        EventTrack::IconPop(track) => icon_pop::draw(track, t, out),
        EventTrack::HookTitle(track) => hook_title::draw(track, t, out),
        EventTrack::ListBuilder(track) => list_builder::draw(track, t, out),
        EventTrack::NumberMoment(track) => number_moment::draw(track, t, out),
        EventTrack::QuoteCard(track) => quote_card::draw(track, t, out),
        EventTrack::Versus(track) => versus::draw(track, t, out),
        EventTrack::BigEmoji(track) => big_emoji::draw(track, t, out),
        EventTrack::EndCard(track) => end_card::draw(track, t, out),
        EventTrack::DefinitionCard(track) => definition_card::draw(track, t, out),
        EventTrack::StepTracker(track) => step_tracker::draw(track, t, out),
        EventTrack::Timeline(track) => timeline::draw(track, t, out),
        EventTrack::Checklist(track) => checklist::draw(track, t, out),
        EventTrack::KineticMoment(track) => kinetic_moment::draw(track, t, out),
        EventTrack::ShapeFrame(track) => shape_frame::draw(track, t, out),
        // V6.6b (D-684, P324): a wipe is over the progress bar too: `Scene::wipes` draws
        // it after the bar, not here among the items.
        EventTrack::Transition(_) => {}
    }
}

/// A text shaped once: its runs and what they measure together.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Text {
    pub runs: Vec<ShapedRun>,
    pub width: f32,
    pub ascent: f32,
    pub descent: f32,
}

impl Text {
    pub fn height(&self) -> f32 {
        self.ascent + self.descent
    }
}

pub(crate) fn text(
    string: &str,
    (font, fonts): (FontKey, &FontSet),
    size: f32,
) -> Result<Text, SceneError> {
    let runs = shape(string, font, size, fonts)?;
    Ok(Text {
        width: runs.iter().map(|run| run.width).sum(),
        ascent: runs.iter().map(|run| run.ascent).fold(0.0, f32::max),
        descent: runs.iter().map(|run| run.descent).fold(0.0, f32::max),
        runs,
    })
}

/// `ms` after `t`.
pub(crate) fn after(t: OutMs, ms: u32) -> OutMs {
    OutMs::new(t.get().saturating_add(ms))
}

/// An emoji's and an icon's entry (V6.2, D-483): from this share of its
/// size to all of it,
pub const IMAGE_POP_FROM: f32 = 0.6;
/// over this long, on `OUT`.
pub const IMAGE_POP_MS: u32 = 120;

/// The scale of an image `since_ms` after it enters: `IMAGE_POP_FROM` at 0,
/// 1.0 from `IMAGE_POP_MS` on.
pub fn image_pop(since_ms: u32) -> f32 {
    let share = (since_ms as f32 / IMAGE_POP_MS as f32).min(1.0);
    IMAGE_POP_FROM + (1.0 - IMAGE_POP_FROM) * crate::easing::bezier(crate::easing::OUT, share)
}

/// `r` scaled by `k` about its centre.
pub(crate) fn about_centre(r: Rect, k: f32) -> Rect {
    let (w, h) = (r.w * k, r.h * k);
    Rect {
        x: r.x + (r.w - w) / 2.0,
        y: r.y + (r.h - h) / 2.0,
        w,
        h,
    }
}

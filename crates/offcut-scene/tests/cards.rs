//! V6.6b (v6.6bimplementation D-669, D-672, section 14; Prompt 297): the
//! cards, one table. Every row is laid out at the clip's three caption
//! placements and three things are checked of it: every command lies in the
//! card's room (the event zone, and `CARD_GROW` above it) at the longest text
//! the kind allows; nothing is drawn before the item's span or after its
//! hold and fade; the entrance ends at full size and opacity. A row that
//! cannot fit is not laid out, so nothing of it is drawn (D-672).
//!
//! The rows are the bare frame (`card.rs`) and each kind's own, added by its
//! prompt (P298: the list, laid out through `events::layout` as the scene
//! lays it out). A kind that builds in steps is also checked to step at its
//! marks. Snapshots: `bare_frame`, at entrance, hold and exit; `list_builder`
//! (P298), as its second row comes in, held, and half way out;
//! `number_moment` (P299), half way through its count, held, half way out;
//! `quote_card` (P300), as its second line fades in, held, half way out;
//! `versus` (P301), as its right side comes in, at its pulse's peak, held,
//! half way out.
//! P300's acceptance is here too: with a word edited, a quote's card shows
//! the transcript's words as the person has them.
//!
//! P303 (D-669, D-681): with the look's glass the first command of a card
//! is a `Frost` on a Single frame and never on a staged one; with
//! `Look::none()` a scene is the scene it was. And a card that grew is kept
//! off captions that are above it (`Scene::with_look`).

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "common/boxes.rs"]
mod boxes;
#[allow(dead_code)]
#[path = "common/look.rs"]
mod look;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use offcut_plan::ValidItem;
use offcut_scene::card::{
    self, CARD_ALPHA, CARD_IN_MS, CARD_OUT_MS, CARD_RADIUS, CARD_SCALE_FROM, GLASS_ALPHA, GLASS_DIM,
};
use offcut_scene::events::list_builder::{LIST_HOLD_MS, LIST_ROW_IN_MS};
// P317: the definition's names.
use offcut_scene::events::definition_card::{DEF_GLOSS_DELAY_MS, DEF_HOLD_MS};
use offcut_scene::events::number_moment::{NUMBER_BAR_MS, NUMBER_COUNT_MS, NUMBER_HOLD_MS};
use offcut_scene::events::quote_card::{QUOTE_HOLD_MS, QUOTE_LINE_STAGGER_MS, QUOTE_MARK};
// P318: the step tracker's names.
use offcut_scene::events::step_tracker::{STEP_GROW_MS, STEP_HOLD_MS, STEP_IN_MS};
// P320: the checklist's names.
use offcut_scene::events::checklist::{CHECK_HOLD_MS, CHECK_TICK_MS};
// P319: the timeline's names.
use offcut_scene::events::timeline::{TL_GROW_MS, TL_HOLD_MS, TL_IN_MS};
use offcut_scene::events::versus::{
    VERSUS_BAR_MS, VERSUS_HOLD_MS, VERSUS_PULSE_MS, VERSUS_SIDE_IN_MS,
};
use offcut_scene::events::{self, EventTrack};
use offcut_scene::placement::{self, SNAP_BOTTOM, SNAP_MIDDLE, SNAP_TOP};
use offcut_scene::safe_area::{SAFE_AREA, ZoneId, zone};
use offcut_scene::styles::spec;
use offcut_scene::{DrawCmd, FontSet, Rect, Scene, SceneInput, Theme, build_scene_framed};
use offcut_types::{
    BitsPerSec, CaptionPlacement, ClipInfo, DurMs, EventId, EventKind, EventParams, ExportProfile,
    FrameKey, FrameLayout, FramePath, Hz, ListItem, Look, NormRect, NumberForm, Orientation, OutMs,
    OutSpan, ProfileKind, Px, Quantity, Rotation, Span, StyleId, TimeMap, TimeMs, Transcript, Unit,
    WordIdx, WordRange,
};

use std::collections::BTreeMap;

// P310: the big emoji's names.
use offcut_scene::events::big_emoji::{
    BIG_BOB_LP, BIG_BOB_MS, BIG_EMOJI_CAPS, BIG_MAX_MS, BIG_MIN_MS, BIG_OUT_MS,
};
use offcut_scene::images::{BIG_BASE, EMOJI_BIG_PX};
use offcut_types::{EmojiId, EmojiPlace, ItemParams, PlanItem};

use boxes::{bounds, describe, inside};

/// The two numbers of a comparison, the left's first.
type Numbers = (fn() -> Quantity, fn() -> Quantity);

/// What a row lays out.
#[derive(Clone, Copy)]
enum What {
    /// The frame alone: its title and how tall its (empty) body is.
    Bare {
        title: Option<&'static str>,
        body: f32,
    },
    /// A ListBuilder (P298): its header (blank: none) and its rows' labels.
    List {
        header: &'static str,
        labels: &'static [&'static str],
    },
    /// A NumberMoment (P299): its number, the form asked, its label (blank:
    /// none).
    Number {
        value: fn() -> Quantity,
        form: NumberForm,
        label: &'static str,
    },
    /// A QuoteCard (P300): the words it shows.
    Quote { text: fn() -> String },
    /// A Versus (P301): its two labels, its two numbers (none: labels only),
    /// and when the right number is said (none: no mark).
    Versus {
        left: &'static str,
        right: &'static str,
        values: Option<Numbers>,
        mark: Option<u32>,
    },
    /// A DefinitionCard (P317): its term and its gloss.
    Definition {
        term: &'static str,
        gloss: &'static str,
    },
    /// A StepTracker (P318): its steps' labels, each said as a list's row is.
    Steps { labels: &'static [&'static str] },
    /// A Timeline (P319): its points' labels, each said as a list's row is.
    Timeline { labels: &'static [&'static str] },
    /// A Checklist (P320): its items' labels, each ticked as a list's row is said.
    Checklist { labels: &'static [&'static str] },
}

/// What a row comes to at the default placement.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Expect {
    /// Drawn inside the event zone.
    InZone,
    /// Drawn, taller than the zone: past its top, inside the card's room.
    Grown,
    /// It cannot fit: not laid out, nothing drawn.
    NotDrawn,
}

struct Row {
    name: &'static str,
    what: What,
    expect: Expect,
}

/// The longest title a card may have: 24 characters (plan section 8), of the
/// widest letter.
const LONGEST_TITLE: &str = "WWWWWWWWWWWWWWWWWWWWWWWW";

/// The longest label a list's row may have: 32 characters (plan section 8),
/// in capitals.
const LONGEST_LABEL: &str = "CHECK EVERY CAPTION BEFORE POST.";
/// 32 of the widest letter: wider than a card at the smallest size.
const WIDEST_LABEL: &str = "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW";

fn quantity(value: f64, unit: Unit, display: &str) -> Quantity {
    Quantity {
        value,
        unit,
        display: display.to_owned(),
    }
}

/// Sixteen words, the most a quote may have.
const LONGEST_QUOTE: [&str; 16] = [
    "The", "work", "only", "pays", "when", "you", "keep", "showing", "up", "long", "after",
    "everyone", "else", "has", "gone", "home",
];

/// The longest label a side of a comparison may have: 36 characters (plan
/// section 8), in capitals.
const LONGEST_SIDES: (&str, &str) = (
    "RECORDING EVERYTHING IN ONE LONG DAY",
    "EDITING EVERY CLIP BY HAND AT NIGHT",
);

const ROWS: [Row; 39] = [
    Row {
        name: "frame",
        what: What::Bare {
            title: None,
            body: 120.0,
        },
        expect: Expect::InZone,
    },
    Row {
        name: "frame_titled",
        what: What::Bare {
            title: Some("3 reasons to ship"),
            body: 150.0,
        },
        expect: Expect::InZone,
    },
    Row {
        name: "frame_longest_title",
        what: What::Bare {
            title: Some(LONGEST_TITLE),
            body: 180.0,
        },
        expect: Expect::InZone,
    },
    Row {
        name: "frame_grown",
        what: What::Bare {
            title: Some("6 things to check"),
            body: 330.0,
        },
        expect: Expect::Grown,
    },
    // The most a body without a title may be: 320 + 160 less the padding.
    Row {
        name: "frame_tallest",
        what: What::Bare {
            title: None,
            body: 424.0,
        },
        expect: Expect::Grown,
    },
    Row {
        name: "frame_too_tall",
        what: What::Bare {
            title: None,
            body: 425.0,
        },
        expect: Expect::NotDrawn,
    },
    // No size of the title's ladder takes 60 letters into the card.
    Row {
        name: "frame_title_too_wide",
        what: What::Bare {
            title: Some("WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW"),
            body: 100.0,
        },
        expect: Expect::NotDrawn,
    },
    // P298: the list. Two rows are the fewest, six the most.
    Row {
        name: "list_two",
        what: What::List {
            header: "",
            labels: &["It is fast", "It is cheap"],
        },
        expect: Expect::InZone,
    },
    Row {
        name: "list_three",
        what: What::List {
            header: "3 reasons",
            labels: &["It is fast", "It is cheap", "It is simple"],
        },
        expect: Expect::InZone,
    },
    Row {
        name: "list_six",
        what: What::List {
            header: "6 steps",
            labels: &["Write", "Record", "Cut", "Caption", "Post", "Rest"],
        },
        expect: Expect::Grown,
    },
    // The longest texts its row of the catalog takes, six times.
    Row {
        name: "list_longest",
        what: What::List {
            header: "THE SIX THINGS I CHECK..",
            labels: &[LONGEST_LABEL; 6],
        },
        expect: Expect::Grown,
    },
    Row {
        name: "list_too_wide",
        what: What::List {
            header: "",
            labels: &[WIDEST_LABEL, "Rest"],
        },
        expect: Expect::NotDrawn,
    },
    // P299: the number, as a count and as a bar. It keeps to the zone.
    Row {
        name: "number_count",
        what: What::Number {
            value: || quantity(3_000.0, Unit::Hours, "3,000 hours"),
            form: NumberForm::Count,
            label: "editing by hand",
        },
        expect: Expect::InZone,
    },
    Row {
        name: "number_bar",
        what: What::Number {
            value: || quantity(72.0, Unit::Percent, "72%"),
            form: NumberForm::Bar,
            label: "of viewers stay",
        },
        expect: Expect::InZone,
    },
    // A number that scales in (it does not count), without a label.
    Row {
        name: "number_small",
        what: What::Number {
            value: || quantity(7.0, Unit::Days, "7 days"),
            form: NumberForm::Count,
            label: "",
        },
        expect: Expect::InZone,
    },
    // The longest label (24 of the widest letter), under a long number and
    // over a full bar.
    Row {
        name: "number_count_longest",
        what: What::Number {
            value: || quantity(1_250_000.0, Unit::Usd, "$1,250,000"),
            form: NumberForm::Count,
            label: LONGEST_TITLE,
        },
        expect: Expect::InZone,
    },
    Row {
        name: "number_bar_longest",
        what: What::Number {
            value: || quantity(100.0, Unit::Percent, "100%"),
            form: NumberForm::Bar,
            label: LONGEST_TITLE,
        },
        expect: Expect::InZone,
    },
    // No size of the number's ladder takes this into the card.
    Row {
        name: "number_too_long",
        what: What::Number {
            value: || quantity(1.0, Unit::None, "1,000,000,000,000,000,000,000,000"),
            form: NumberForm::Count,
            label: "",
        },
        expect: Expect::NotDrawn,
    },
    // P300: the quote, on one line, on two, and at its sixteen words.
    Row {
        name: "quote_one_line",
        what: What::Quote {
            text: || "Keep showing up".to_owned(),
        },
        expect: Expect::InZone,
    },
    Row {
        name: "quote_two_lines",
        what: What::Quote {
            text: || "The work only pays when you keep showing up".to_owned(),
        },
        expect: Expect::InZone,
    },
    Row {
        name: "quote_longest",
        what: What::Quote {
            text: || LONGEST_QUOTE.join(" "),
        },
        expect: Expect::InZone,
    },
    // Sixteen words of sixteen wide letters: more than four lines hold.
    Row {
        name: "quote_too_long",
        what: What::Quote {
            text: || ["WWWWWWWWWWWWWWWW"; 16].join(" "),
        },
        expect: Expect::NotDrawn,
    },
    // P301: two sides, as labels alone and with their numbers.
    Row {
        name: "versus_labels",
        what: What::Versus {
            left: "By hand",
            right: "In a batch",
            values: None,
            mark: None,
        },
        expect: Expect::InZone,
    },
    Row {
        name: "versus_values",
        what: What::Versus {
            left: "By hand",
            right: "In a batch",
            values: Some((
                || quantity(12.0, Unit::Hours, "12 hours"),
                || quantity(3.0, Unit::Hours, "3 hours"),
            )),
            mark: Some(VERSUS_MARK_AT),
        },
        expect: Expect::InZone,
    },
    // The longest labels its row of the catalog takes, over long numbers.
    Row {
        name: "versus_longest",
        what: What::Versus {
            left: LONGEST_SIDES.0,
            right: LONGEST_SIDES.1,
            values: Some((
                || quantity(1_250_000.0, Unit::Usd, "$1,250,000"),
                || quantity(950_000.0, Unit::Usd, "$950,000"),
            )),
            mark: Some(VERSUS_MARK_AT),
        },
        expect: Expect::InZone,
    },
    // One word of 36 wide letters: wider than a side at the smallest size.
    Row {
        name: "versus_too_wide",
        what: What::Versus {
            left: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
            right: "In a batch",
            values: None,
            mark: None,
        },
        expect: Expect::NotDrawn,
    },
    // P317: a term and its gloss; the longest the row takes (24 and 72
    // characters, of the widest letters a word can hold); a term of 24 wide
    // letters, wider than a card at the smallest size.
    Row {
        name: "definition",
        what: What::Definition {
            term: "Batching",
            gloss: "Doing every edit of one kind at once",
        },
        expect: Expect::InZone,
    },
    Row {
        name: "definition_longest",
        what: What::Definition {
            term: LONGEST_TERM,
            gloss: LONGEST_GLOSS,
        },
        expect: Expect::InZone,
    },
    Row {
        name: "definition_too_wide",
        what: What::Definition {
            term: LONGEST_TITLE,
            gloss: "One kind at once",
        },
        expect: Expect::NotDrawn,
    },
    // P318: three steps; the row's five at their longest label (32
    // characters); a label of 32 wide letters, which a step's label (the
    // card's whole width, under the row) still takes; one of 48, past
    // the row's limit and wider than a card.
    Row {
        name: "steps_three",
        what: What::Steps {
            labels: &["Record", "Cut", "Post"],
        },
        expect: Expect::InZone,
    },
    Row {
        name: "steps_longest",
        what: What::Steps {
            labels: &[LONGEST_LABEL; 5],
        },
        expect: Expect::InZone,
    },
    Row {
        name: "steps_widest",
        what: What::Steps {
            labels: &[WIDEST_LABEL, "Rest"],
        },
        expect: Expect::InZone,
    },
    Row {
        name: "steps_too_wide",
        what: What::Steps {
            labels: &[STEP_TOO_WIDE, "Rest"],
        },
        expect: Expect::NotDrawn,
    },
    // P319: three points; the row's five at their longest label (32
    // characters), taller than the zone (as a list of six); a label of 48
    // wide letters, wider than a card.
    Row {
        name: "timeline_three",
        what: What::Timeline {
            labels: &["Started", "Quit", "Came back"],
        },
        expect: Expect::InZone,
    },
    Row {
        name: "timeline_longest",
        what: What::Timeline {
            labels: &[LONGEST_LABEL; 5],
        },
        expect: Expect::Grown,
    },
    Row {
        name: "timeline_too_wide",
        what: What::Timeline {
            labels: &[STEP_TOO_WIDE, "Rest"],
        },
        expect: Expect::NotDrawn,
    },
    // P320: three items; the row's six at their longest label (32
    // characters), taller than the zone; a label of 48 wide letters, wider
    // than a card.
    Row {
        name: "checklist_three",
        what: What::Checklist {
            labels: &["Hook works", "Captions right", "Music quiet"],
        },
        expect: Expect::InZone,
    },
    Row {
        name: "checklist_longest",
        what: What::Checklist {
            labels: &[LONGEST_LABEL; 6],
        },
        expect: Expect::Grown,
    },
    Row {
        name: "checklist_too_wide",
        what: What::Checklist {
            labels: &[STEP_TOO_WIDE, "Rest"],
        },
        expect: Expect::NotDrawn,
    },
];

/// P318: a label of 48 wide letters, wider than a card at the smallest size.
const STEP_TOO_WIDE: &str = "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW";

/// P317: the longest term and gloss a definition's row takes, in capitals:
/// 24 and 72 characters.
const LONGEST_TERM: &str = "MAKE EVERY CAPTION COUNT";
const LONGEST_GLOSS: &str =
    "WRITE EACH LINE SO THE VIEWER READS IT AT A GLANCE AND KEEPS ON WATCHING";

/// When a comparison's right number is said, in the rows that have a mark.
const VERSUS_MARK_AT: u32 = 3_200;

/// When every row is shown: 2,000 to 4,000 ms; the bare frame is held
/// 1,200 ms more, a kind as long as it holds.
const SPAN: (u32, u32) = (2_000, 4_000);
const HOLD_MS: u32 = 1_200;

/// A row laid out: how it is drawn, and when. `steps` are the times a part
/// of it comes in after the card (a list's rows after its first, a
/// comparison's right side); `settles` is how long after it enters its body
/// comes to rest (a count, a bar). Of a row with steps: `opens` is how many
/// rectangles it shows before the first, `step_in_ms` how long a step's
/// entrance takes, and `step_adds` how many rectangles a step brings at its
/// instant and once it is in.
struct Laid {
    draw: Box<dyn Fn(OutMs) -> Vec<DrawCmd>>,
    enters: u32,
    leaves: u32,
    gone: u32,
    steps: Vec<u32>,
    settles: u32,
    opens: usize,
    step_in_ms: u32,
    step_adds: (usize, usize),
}

impl Laid {
    fn at(&self, t: u32) -> Vec<DrawCmd> {
        (self.draw)(OutMs::new(t))
    }
}

fn span() -> OutSpan {
    OutSpan::new(OutMs::new(SPAN.0), OutMs::new(SPAN.1)).unwrap()
}

/// When a list's row `i` is said: the first with the card, the others from
/// 2,700 ms, 200 ms apart (after the card's entrance has long ended).
fn said(i: usize) -> u32 {
    if i == 0 {
        SPAN.0
    } else {
        2_500 + 200 * i as u32
    }
}

/// A validated item with `params` and `marks`, spoken over `SPAN`.
fn item(kind: EventKind, params: EventParams, marks: Vec<TimeMs>) -> ValidItem {
    ValidItem {
        id: EventId::new(1),
        kind,
        anchors: WordRange {
            start: WordIdx::new(0),
            end: WordIdx::new(1),
        },
        span: Span::new(TimeMs::new(SPAN.0), TimeMs::new(SPAN.1)).unwrap(),
        params,
        marks,
        confidence: None,
    }
}

/// `item` laid out in `zone` as the scene lays it out: through
/// `events::layout`, in Clean, on a program that plays the whole recording.
fn track(item: &ValidItem, zone: Rect) -> Option<EventTrack> {
    let transcript = Transcript {
        words: Vec::new(),
        sentences: Vec::new(),
        numbers: Vec::new(),
        model_version: "cards".to_owned(),
    };
    let (style, theme) = (spec(StyleId::Clean), Theme::default_for(StyleId::Clean));
    let map = TimeMap::identity(DurMs::new(10_000));
    let fonts = FontSet::embedded();
    let place = (span(), zone);
    events::layout(item, place, &transcript, &map, &style, &theme, &fonts).unwrap()
}

/// `what` laid out in `zone`, in Clean; `None` when it cannot fit.
fn lay(what: What, zone: Rect, look: Look) -> Option<Laid> {
    let theme = Theme::default_for(StyleId::Clean);
    let fonts = FontSet::embedded();
    match what {
        What::Bare { title, body } => {
            let when = (span(), HOLD_MS);
            let frame = card::bare(zone, body, title, when, (&theme, &fonts, look)).unwrap()?;
            assert_eq!(frame.enters(), OutMs::new(SPAN.0));
            assert_eq!(frame.leaves(), OutMs::new(SPAN.1 + HOLD_MS));
            Some(Laid {
                enters: frame.enters().get(),
                leaves: frame.leaves().get(),
                gone: frame.gone().get(),
                steps: Vec::new(),
                opens: 0,
                step_in_ms: 0,
                step_adds: (0, 0),
                settles: 0,
                draw: Box::new(move |t| {
                    let mut out = Vec::new();
                    card::draw_bare(&frame, t, &mut out);
                    out
                }),
            })
        }
        What::Number { value, form, label } => {
            let params = EventParams::NumberMoment {
                value: value(),
                form,
                label: Some(label.to_owned()).filter(|label| !label.is_empty()),
            };
            let track = track(&item(EventKind::NumberMoment, params, Vec::new()), zone)?;
            assert_eq!(track.kind(), EventKind::NumberMoment);
            let frame = track.card().expect("a number moment is a card").clone();
            assert_eq!(frame.enters(), OutMs::new(SPAN.0));
            assert_eq!(frame.leaves(), OutMs::new(SPAN.1 + NUMBER_HOLD_MS));
            Some(Laid {
                enters: frame.enters().get(),
                leaves: frame.leaves().get(),
                gone: frame.gone().get(),
                steps: Vec::new(),
                opens: 0,
                step_in_ms: 0,
                step_adds: (0, 0),
                settles: NUMBER_COUNT_MS.max(NUMBER_BAR_MS),
                draw: Box::new(move |t| {
                    let mut out = Vec::new();
                    events::draw(&track, t, &mut out);
                    out
                }),
            })
        }
        What::Quote { text } => {
            let params = EventParams::QuoteCard { text: text() };
            let track = track(&item(EventKind::QuoteCard, params, Vec::new()), zone)?;
            let EventTrack::QuoteCard(quote) = &track else {
                panic!("a quote card");
            };
            let settles = quote.settles_ms();
            let frame = track.card().expect("a quote is a card").clone();
            assert_eq!(frame.enters(), OutMs::new(SPAN.0));
            assert_eq!(frame.leaves(), OutMs::new(SPAN.1 + QUOTE_HOLD_MS));
            Some(Laid {
                enters: frame.enters().get(),
                leaves: frame.leaves().get(),
                gone: frame.gone().get(),
                steps: Vec::new(),
                opens: 0,
                step_in_ms: 0,
                step_adds: (0, 0),
                settles,
                draw: Box::new(move |t| {
                    let mut out = Vec::new();
                    events::draw(&track, t, &mut out);
                    out
                }),
            })
        }
        What::Versus {
            left,
            right,
            values,
            mark,
        } => {
            let (left_value, right_value) = match values {
                Some((a, b)) => (Some(a()), Some(b())),
                None => (None, None),
            };
            let params = EventParams::Versus {
                left: left.to_owned(),
                right: right.to_owned(),
                left_value,
                right_value,
            };
            let marks = mark.map(TimeMs::new).into_iter().collect();
            let track = track(&item(EventKind::Versus, params, marks), zone)?;
            let EventTrack::Versus(versus) = &track else {
                panic!("a versus");
            };
            // Its right side: at its mark, else at the middle of its span.
            let right_at = versus.right_at().get();
            assert_eq!(right_at, mark.unwrap_or((SPAN.0 + SPAN.1) / 2));
            assert_eq!(versus.has_bars(), values.is_some());
            let frame = track.card().expect("a versus is a card").clone();
            assert_eq!(frame.enters(), OutMs::new(SPAN.0));
            assert_eq!(frame.leaves(), OutMs::new(SPAN.1 + VERSUS_HOLD_MS));
            // A side is its panel and, with numbers, its bar's track and
            // the bar's fill (from the instant after the side comes in).
            let (opens, step_adds) = if values.is_some() {
                (4, (2, 3))
            } else {
                (2, (1, 1))
            };
            Some(Laid {
                enters: frame.enters().get(),
                leaves: frame.leaves().get(),
                gone: frame.gone().get(),
                steps: vec![right_at],
                settles: VERSUS_BAR_MS,
                opens,
                step_in_ms: VERSUS_SIDE_IN_MS,
                step_adds,
                draw: Box::new(move |t| {
                    let mut out = Vec::new();
                    events::draw(&track, t, &mut out);
                    out
                }),
            })
        }
        What::Definition { term, gloss } => {
            let params = EventParams::DefinitionCard {
                term: term.to_owned(),
                gloss: gloss.to_owned(),
            };
            let track = track(&item(EventKind::DefinitionCard, params, Vec::new()), zone)?;
            let EventTrack::DefinitionCard(definition) = &track else {
                panic!("a definition card");
            };
            let settles = definition.settles_ms();
            let frame = track.card().expect("a definition is a card").clone();
            assert_eq!(frame.enters(), OutMs::new(SPAN.0));
            assert_eq!(frame.leaves(), OutMs::new(SPAN.1 + DEF_HOLD_MS));
            Some(Laid {
                enters: frame.enters().get(),
                leaves: frame.leaves().get(),
                gone: frame.gone().get(),
                steps: Vec::new(),
                opens: 0,
                step_in_ms: 0,
                step_adds: (0, 0),
                settles,
                draw: Box::new(move |t| {
                    let mut out = Vec::new();
                    events::draw(&track, t, &mut out);
                    out
                }),
            })
        }
        What::Steps { labels } => {
            let items: Vec<ListItem> = (1u8..)
                .zip(labels)
                .map(|(ordinal, label)| ListItem {
                    ordinal,
                    text: (*label).to_owned(),
                    at: TimeMs::new(said(usize::from(ordinal) - 1)),
                })
                .collect();
            let marks: Vec<TimeMs> = items.iter().map(|item| item.at).collect();
            let params = EventParams::StepTracker { steps: items };
            let track = track(&item(EventKind::StepTracker, params, marks), zone)?;
            assert_eq!(track.kind(), EventKind::StepTracker);
            let frame = track.card().expect("a step tracker is a card").clone();
            assert_eq!(frame.enters(), OutMs::new(SPAN.0));
            assert_eq!(frame.leaves(), OutMs::new(SPAN.1 + STEP_HOLD_MS));
            Some(Laid {
                enters: frame.enters().get(),
                leaves: frame.leaves().get(),
                gone: frame.gone().get(),
                steps: (1..labels.len()).map(said).collect(),
                settles: 0,
                // The panel, the track and its accent part, a dot a step, and
                // the first step's filled dot; a filled dot a step.
                opens: labels.len() + 4,
                step_in_ms: STEP_IN_MS,
                step_adds: (1, 1),
                draw: Box::new(move |t| {
                    let mut out = Vec::new();
                    events::draw(&track, t, &mut out);
                    out
                }),
            })
        }
        What::Timeline { labels } => {
            let items: Vec<ListItem> = (1u8..)
                .zip(labels)
                .map(|(ordinal, label)| ListItem {
                    ordinal,
                    text: (*label).to_owned(),
                    at: TimeMs::new(said(usize::from(ordinal) - 1)),
                })
                .collect();
            let marks: Vec<TimeMs> = items.iter().map(|item| item.at).collect();
            let params = EventParams::Timeline { points: items };
            let track = track(&item(EventKind::Timeline, params, marks), zone)?;
            assert_eq!(track.kind(), EventKind::Timeline);
            let frame = track.card().expect("a timeline is a card").clone();
            assert_eq!(frame.enters(), OutMs::new(SPAN.0));
            assert_eq!(frame.leaves(), OutMs::new(SPAN.1 + TL_HOLD_MS));
            Some(Laid {
                enters: frame.enters().get(),
                leaves: frame.leaves().get(),
                gone: frame.gone().get(),
                steps: (1..labels.len()).map(said).collect(),
                settles: 0,
                // The panel, the line and its accent part, and the first
                // point's dot; a dot a point.
                opens: 4,
                step_in_ms: TL_IN_MS,
                step_adds: (1, 1),
                draw: Box::new(move |t| {
                    let mut out = Vec::new();
                    events::draw(&track, t, &mut out);
                    out
                }),
            })
        }
        What::Checklist { labels } => {
            let items: Vec<ListItem> = (1u8..)
                .zip(labels)
                .map(|(ordinal, label)| ListItem {
                    ordinal,
                    text: (*label).to_owned(),
                    at: TimeMs::new(said(usize::from(ordinal) - 1)),
                })
                .collect();
            let marks: Vec<TimeMs> = items.iter().map(|item| item.at).collect();
            let params = EventParams::Checklist { items };
            let track = track(&item(EventKind::Checklist, params, marks), zone)?;
            assert_eq!(track.kind(), EventKind::Checklist);
            let frame = track.card().expect("a checklist is a card").clone();
            assert_eq!(frame.enters(), OutMs::new(SPAN.0));
            assert_eq!(frame.leaves(), OutMs::new(SPAN.1 + CHECK_HOLD_MS));
            Some(Laid {
                enters: frame.enters().get(),
                leaves: frame.leaves().get(),
                gone: frame.gone().get(),
                steps: (1..labels.len()).map(said).collect(),
                settles: 0,
                // The panel, an empty box a row, and the first row's filled
                // box; a filled box a tick.
                opens: labels.len() + 2,
                step_in_ms: CHECK_TICK_MS,
                step_adds: (1, 1),
                draw: Box::new(move |t| {
                    let mut out = Vec::new();
                    events::draw(&track, t, &mut out);
                    out
                }),
            })
        }
        What::List { header, labels } => {
            let items: Vec<ListItem> = (1u8..)
                .zip(labels)
                .map(|(ordinal, label)| ListItem {
                    ordinal,
                    text: (*label).to_owned(),
                    at: TimeMs::new(said(usize::from(ordinal) - 1)),
                })
                .collect();
            let marks: Vec<TimeMs> = items.iter().map(|item| item.at).collect();
            let params = EventParams::ListBuilder {
                header: header.to_owned(),
                items,
            };
            let track = track(&item(EventKind::ListBuilder, params, marks), zone)?;
            assert_eq!(track.kind(), EventKind::ListBuilder);
            let frame = track.card().expect("a list is a card").clone();
            assert_eq!(frame.enters(), OutMs::new(SPAN.0));
            assert_eq!(frame.leaves(), OutMs::new(SPAN.1 + LIST_HOLD_MS));
            Some(Laid {
                enters: frame.enters().get(),
                leaves: frame.leaves().get(),
                gone: frame.gone().get(),
                steps: (1..labels.len()).map(said).collect(),
                settles: 0,
                // The panel and the first row's badge; a badge a row.
                opens: 2,
                step_in_ms: LIST_ROW_IN_MS,
                step_adds: (1, 1),
                draw: Box::new(move |t| {
                    let mut out = Vec::new();
                    events::draw(&track, t, &mut out);
                    out
                }),
            })
        }
    }
}

/// The event zone at each snap point of the captions: under them at Top,
/// above them at Middle and Bottom.
fn zones() -> [(&'static str, Rect); 3] {
    let at = |p: f32| zone(ZoneId::Event, CaptionPlacement::new(p).unwrap());
    [
        ("bottom", at(SNAP_BOTTOM)),
        ("middle", at(SNAP_MIDDLE)),
        ("top", at(SNAP_TOP)),
    ]
}

/// The card's panel in `cmds`: its first rectangle of the card's radius, as
/// it is drawn (smaller while the card comes in).
fn panel(cmds: &[DrawCmd]) -> Option<Rect> {
    cmds.iter().find_map(|cmd| match cmd {
        DrawCmd::FillRect { rect, .. } => Some(*rect),
        DrawCmd::FillPath { .. }
        | DrawCmd::GlyphRun { .. }
        | DrawCmd::PushLayer { .. }
        | DrawCmd::PopLayer
        | DrawCmd::Video { .. }
        | DrawCmd::Image { .. }
        | DrawCmd::Backdrop { .. }
        | DrawCmd::Frost { .. } => None,
    })
}

/// The opacity of the layer a list opens with; 1 when it opens with none.
fn opacity(cmds: &[DrawCmd]) -> f32 {
    match cmds.first() {
        Some(DrawCmd::PushLayer { opacity, .. }) => *opacity,
        _ => 1.0,
    }
}

/// Every instant a row is looked at: each 20 ms of its time, and its last.
fn instants(laid: &Laid) -> impl Iterator<Item = u32> {
    (laid.enters..laid.gone).step_by(20).chain([laid.gone - 1])
}

#[test]
fn every_row_lies_in_its_room_at_its_longest_text() {
    for row in &ROWS {
        for (placement, zone) in zones() {
            let room = card::room(zone);
            assert!(inside(room, SAFE_AREA), "{placement}: the room is safe");
            let Some(laid) = lay(row.what, zone, Look::none()) else {
                assert_eq!(row.expect, Expect::NotDrawn, "{} {placement}", row.name);
                continue;
            };
            assert_ne!(row.expect, Expect::NotDrawn, "{} {placement}", row.name);
            let mut drawn = 0;
            for t in instants(&laid) {
                for cmd in laid.at(t) {
                    let Some(r) = bounds(&cmd) else {
                        continue;
                    };
                    drawn += 1;
                    assert!(
                        inside(r, room),
                        "{} {placement} at {t}: {} at {r:?} leaves {room:?}",
                        row.name,
                        describe(&cmd)
                    );
                }
            }
            assert!(drawn > 0, "{} {placement}: something is drawn", row.name);
            // In the zone itself unless it is taller: then on the zone's
            // bottom, past its top.
            let rest = panel(&laid.at(laid.enters + CARD_IN_MS)).unwrap();
            let grown = rest.h > zone.h;
            assert_eq!(
                grown,
                row.expect == Expect::Grown,
                "{} {placement}",
                row.name
            );
            if grown {
                assert!((rest.y + rest.h - (zone.y + zone.h)).abs() < 0.01);
                assert!(rest.y < zone.y);
            } else {
                assert!(inside(rest, zone), "{} {placement}", row.name);
                let above = rest.y - zone.y;
                let below = zone.y + zone.h - (rest.y + rest.h);
                assert!((above - below).abs() < 0.01, "centred down the zone");
            }
            let left = rest.x - zone.x;
            let right = zone.x + zone.w - (rest.x + rest.w);
            assert!((left - right).abs() < 0.01, "centred across the zone");
        }
    }
}

#[test]
fn nothing_is_drawn_before_the_span_or_after_the_hold_and_fade() {
    for row in &ROWS {
        for (placement, zone) in zones() {
            let Some(laid) = lay(row.what, zone, Look::none()) else {
                continue;
            };
            let name = format!("{} {placement}", row.name);
            assert_eq!(laid.enters, SPAN.0, "{name}");
            assert_eq!(laid.gone, laid.leaves + CARD_OUT_MS, "{name}");
            assert!(laid.leaves >= SPAN.1 + 1_000, "{name}: held after its span");
            for t in [0, laid.enters - 1, laid.gone, laid.gone + 1, 60_000] {
                assert_eq!(laid.at(t), [], "{name} at {t}");
            }
            for t in instants(&laid) {
                assert!(!laid.at(t).is_empty(), "{name} at {t}");
            }
            // Held at full opacity to the end of the hold, then fading.
            let leaves = laid.leaves;
            assert_eq!(opacity(&laid.at(leaves)), 1.0, "{name}");
            let half = opacity(&laid.at(leaves + CARD_OUT_MS / 2));
            assert!((half - 0.5).abs() < 0.01, "{name}: {half}");
            let last = opacity(&laid.at(laid.gone - 1));
            assert!(last > 0.0 && last < 0.02, "{name}: {last}");
        }
    }
}

#[test]
fn the_entrance_ends_at_full_size_and_opacity() {
    let theme = Theme::default_for(StyleId::Clean);
    for row in &ROWS {
        for (placement, zone) in zones() {
            let Some(laid) = lay(row.what, zone, Look::none()) else {
                continue;
            };
            let name = format!("{} {placement}", row.name);
            let rested = laid.at(laid.enters + CARD_IN_MS);
            // At rest: no layer, the panel first, in the theme's panel
            // colour at the card's opacity.
            let Some(DrawCmd::FillRect {
                rect: rest,
                radius,
                color,
            }) = rested.first().cloned()
            else {
                panic!("{name}: the panel is the first command at rest");
            };
            assert_eq!(radius, CARD_RADIUS, "{name}");
            let alpha = (CARD_ALPHA * 255.0).round() as u8;
            assert_eq!(color, theme.panel.with_alpha(alpha), "{name}");
            // Once its body has settled it is in no layer, and does not move.
            let still = laid.enters + CARD_IN_MS.max(laid.settles);
            assert!(
                !laid
                    .at(still)
                    .iter()
                    .any(|cmd| matches!(cmd, DrawCmd::PushLayer { .. })),
                "{name}: no layer at rest"
            );
            assert_eq!(laid.at(still + 400), laid.at(still), "{name}");

            // It starts clear and at `CARD_SCALE_FROM` of its size, about
            // its centre; then only grows and only becomes more solid.
            let first = laid.at(laid.enters);
            assert_eq!(opacity(&first), 0.0, "{name}");
            let small = panel(&first).unwrap();
            assert!((small.w - rest.w * CARD_SCALE_FROM).abs() < 0.01, "{name}");
            assert!((small.h - rest.h * CARD_SCALE_FROM).abs() < 0.01, "{name}");
            let centre = |r: Rect| (r.x + r.w / 2.0, r.y + r.h / 2.0);
            let (a, b) = (centre(small), centre(rest));
            assert!(
                (a.0 - b.0).abs() < 0.01 && (a.1 - b.1).abs() < 0.01,
                "{name}"
            );
            let mut before = (0.0f32, small.w);
            for t in (laid.enters..=laid.enters + CARD_IN_MS).step_by(10) {
                let cmds = laid.at(t);
                let now = (opacity(&cmds), panel(&cmds).unwrap().w);
                assert!(now.0 >= before.0 && now.1 >= before.1, "{name} at {t}");
                assert!(now.1 <= rest.w + 0.01, "{name} at {t}: never over its size");
                before = now;
            }
            assert_eq!(before, (1.0, rest.w), "{name}");
        }
    }
}

/// The filled rectangles in `cmds`: a card's panel, and a list's badges.
fn rects(cmds: &[DrawCmd]) -> usize {
    cmds.iter()
        .filter(|cmd| panel(&[(*cmd).clone()]).is_some())
        .count()
}

#[test]
fn a_card_that_builds_steps_at_its_marks() {
    let mut stepped = 0;
    for row in &ROWS {
        for (placement, zone) in zones() {
            let Some(laid) = lay(row.what, zone, Look::none()) else {
                continue;
            };
            let name = format!("{} {placement}", row.name);
            // A list: the panel and the first row's badge, then one more
            // badge at each mark. A comparison: the panel and its left
            // side, then its right side at its mark. Never one rectangle
            // fewer, to the end of the hold.
            let mut shown = rects(&laid.at(laid.enters + CARD_IN_MS));
            if !laid.steps.is_empty() {
                assert_eq!(shown, laid.opens, "{name}");
            }
            let (at_once, adds) = laid.step_adds;
            for step in &laid.steps {
                stepped += 1;
                assert_eq!(
                    rects(&laid.at(step - 1)),
                    shown,
                    "{name}: not before {step}"
                );
                assert_eq!(rects(&laid.at(*step)), shown + at_once, "{name}: at {step}");
                // The part comes in under a layer of its own, then rests.
                let layers = |t: u32| {
                    let cmds = laid.at(t);
                    cmds.iter()
                        .filter(|cmd| matches!(cmd, DrawCmd::PushLayer { .. }))
                        .count()
                };
                assert_eq!(layers(*step), 1, "{name}");
                assert_eq!(layers(step + laid.step_in_ms), 0, "{name}");
                shown += adds;
                assert_eq!(
                    rects(&laid.at(step + laid.step_in_ms)),
                    shown,
                    "{name}: once it is in"
                );
            }
            assert_eq!(
                rects(&laid.at(laid.leaves)),
                shown,
                "{name}: all of it is held"
            );
        }
    }
    assert!(stepped > 0, "a row of the table builds in steps");
}

#[test]
fn the_snapshot_of_the_list() {
    let (_, zone) = zones()[0];
    let what = What::List {
        header: "3 reasons",
        labels: &["It is fast", "It is cheap", "It is simple"],
    };
    let laid = lay(what, zone, Look::none()).unwrap();
    // Half way through the second row's entrance; all of it held; half way
    // out.
    let instants = [
        ("second_row", said(1) + LIST_ROW_IN_MS / 2),
        ("hold", SPAN.1),
        ("exit", laid.leaves + CARD_OUT_MS / 2),
    ];
    let drawn: Vec<(&str, u32, Vec<DrawCmd>)> = instants
        .iter()
        .map(|(name, t)| (*name, *t, laid.at(*t)))
        .collect();
    insta::assert_json_snapshot!("list_builder", drawn);
}

/// The texts a list of commands draws, in order.
fn texts(cmds: &[DrawCmd]) -> Vec<String> {
    cmds.iter()
        .filter_map(|cmd| {
            if let DrawCmd::GlyphRun { text, .. } = cmd {
                Some(text.clone())
            } else {
                None
            }
        })
        .collect()
}

/// P300's acceptance (D-667): the card's text is the transcript's words as
/// the person has them. With "showing" corrected to "TURNING" the card says
/// so, letter for letter, and without the full stop that closes the sentence.
#[test]
fn a_quote_card_shows_the_transcript_s_words_with_a_word_edit() {
    let said = "The work only pays when you keep showing up";
    let plain = look::look_case(&look::QUOTE_CARD, StyleId::Clean);
    let edits = BTreeMap::from([(WordIdx::new(12), "TURNING".to_owned())]);
    let edited = look::look_case_edited(&look::QUOTE_CARD, StyleId::Clean, edits);
    let cases = [
        (&plain, said.to_owned()),
        (&edited, said.replace("showing", "TURNING")),
    ];
    for (case, want) in cases {
        // The words of the item's anchors, as the person has them.
        let item = &case.plan.items()[0];
        let range = item.anchors.start.get()..item.anchors.end.get();
        let words: Vec<String> = range
            .map(|index| {
                let word = &case.transcript.words[index as usize];
                let shown = case.edit.word_edits.get(&WordIdx::new(index));
                shown.unwrap_or(&word.text).clone()
            })
            .collect();
        assert_eq!(words.join(" ").trim_end_matches('.'), want);
        // The validated text, and what the card draws after its mark.
        let EventParams::QuoteCard { text } = &item.params else {
            panic!("a quote");
        };
        assert_eq!(*text, want);
        let (_, zone) = zones()[0];
        let track = track(item, zone).unwrap();
        let mut out = Vec::new();
        // (`track` lays every item out over `SPAN`.)
        events::draw(&track, OutMs::new(SPAN.1), &mut out);
        let drawn = texts(&out);
        assert_eq!(drawn[0], QUOTE_MARK);
        assert_eq!(drawn[1..].join(" "), want);
    }
}

#[test]
fn the_snapshot_of_the_quote() {
    let (_, zone) = zones()[0];
    let what = What::Quote {
        text: || "The work only pays when you keep showing up".to_owned(),
    };
    let laid = lay(what, zone, Look::none()).unwrap();
    // As its second line fades in; held; half way out.
    let instants = [
        ("second_line", SPAN.0 + QUOTE_LINE_STAGGER_MS + 40),
        ("hold", SPAN.1),
        ("exit", laid.leaves + CARD_OUT_MS / 2),
    ];
    let drawn: Vec<(&str, u32, Vec<DrawCmd>)> = instants
        .iter()
        .map(|(name, t)| (*name, *t, laid.at(*t)))
        .collect();
    insta::assert_json_snapshot!("quote_card", drawn);
}

/// P317's snapshot: the term and its underline as the gloss fades in; held;
/// half way out.
#[test]
fn the_snapshot_of_the_definition() {
    let (_, zone) = zones()[0];
    let what = What::Definition {
        term: "Batching",
        gloss: "Doing every edit of one kind at once",
    };
    let laid = lay(what, zone, Look::none()).unwrap();
    let instants = [
        ("gloss_in", SPAN.0 + DEF_GLOSS_DELAY_MS + 80),
        ("hold", SPAN.1),
        ("exit", laid.leaves + CARD_OUT_MS / 2),
    ];
    let drawn: Vec<(&str, u32, Vec<DrawCmd>)> = instants
        .iter()
        .map(|(name, t)| (*name, *t, laid.at(*t)))
        .collect();
    insta::assert_json_snapshot!("definition_card", drawn);
}

#[test]
fn the_snapshot_of_the_versus() {
    let (_, zone) = zones()[0];
    let what = What::Versus {
        left: "By hand",
        right: "In a batch",
        values: Some((
            || quantity(3.0, Unit::Hours, "3 hours"),
            || quantity(12.0, Unit::Hours, "12 hours"),
        )),
        mark: Some(VERSUS_MARK_AT),
    };
    let laid = lay(what, zone, Look::none()).unwrap();
    // Half way through its right side's entrance; at the peak of the larger
    // number's pulse; held; half way out.
    let instants = [
        ("right_side", VERSUS_MARK_AT + VERSUS_SIDE_IN_MS / 2),
        (
            "pulse",
            VERSUS_MARK_AT + VERSUS_BAR_MS + VERSUS_PULSE_MS / 2,
        ),
        ("hold", SPAN.1),
        ("exit", laid.leaves + CARD_OUT_MS / 2),
    ];
    let drawn: Vec<(&str, u32, Vec<DrawCmd>)> = instants
        .iter()
        .map(|(name, t)| (*name, *t, laid.at(*t)))
        .collect();
    insta::assert_json_snapshot!("versus", drawn);
}

#[test]
fn the_snapshot_of_the_number() {
    let (_, zone) = zones()[0];
    let what = What::Number {
        value: || quantity(3_000.0, Unit::Hours, "3,000 hours"),
        form: NumberForm::Count,
        label: "editing by hand",
    };
    let laid = lay(what, zone, Look::none()).unwrap();
    // Half way through its count; held; half way out.
    let instants = [
        ("counting", SPAN.0 + NUMBER_COUNT_MS / 2),
        ("hold", SPAN.1),
        ("exit", laid.leaves + CARD_OUT_MS / 2),
    ];
    let drawn: Vec<(&str, u32, Vec<DrawCmd>)> = instants
        .iter()
        .map(|(name, t)| (*name, *t, laid.at(*t)))
        .collect();
    insta::assert_json_snapshot!("number_moment", drawn);
}

/// D-668: a bar asked of a quantity that is no share of a whole is the same
/// card as the count asked of it.
#[test]
fn a_bar_on_dollars_is_drawn_as_a_count() {
    let (_, zone) = zones()[0];
    let dollars = |form| What::Number {
        value: || quantity(50.0, Unit::Usd, "$50"),
        form,
        label: "to make",
    };
    let bar = lay(dollars(NumberForm::Bar), zone, Look::none()).unwrap();
    let count = lay(dollars(NumberForm::Count), zone, Look::none()).unwrap();
    for t in instants(&bar) {
        assert_eq!(bar.at(t), count.at(t), "at {t}");
    }
    // The panel alone: no track, no fill.
    assert_eq!(rects(&bar.at(SPAN.1)), 1);
    // A percentage asked as a bar has both.
    let share = What::Number {
        value: || quantity(72.0, Unit::Percent, "72%"),
        form: NumberForm::Bar,
        label: "",
    };
    assert_eq!(
        rects(&lay(share, zone, Look::none()).unwrap().at(SPAN.1)),
        3
    );
}

#[test]
fn the_snapshot_of_the_bare_frame() {
    let (_, zone) = zones()[0];
    let what = What::Bare {
        title: Some("3 reasons to ship"),
        body: 150.0,
    };
    let laid = lay(what, zone, Look::none()).unwrap();
    // Half way in; held; half way out.
    let instants = [
        ("entrance", SPAN.0 + CARD_IN_MS / 2),
        ("hold", SPAN.1),
        ("exit", SPAN.1 + HOLD_MS + CARD_OUT_MS / 2),
    ];
    let drawn: Vec<(&str, u32, Vec<DrawCmd>)> = instants
        .iter()
        .map(|(name, t)| (*name, *t, laid.at(*t)))
        .collect();
    insta::assert_json_snapshot!("bare_frame", drawn);
}

/// The six cases of the look (`common/look.rs`), each one card.
const LOOK_INPUTS: [&look::LookInput; 10] = [
    &look::LIST_BUILDER,
    &look::LIST_BUILDER_SIX,
    &look::NUMBER_MOMENT,
    &look::NUMBER_MOMENT_BAR,
    &look::QUOTE_CARD,
    &look::VERSUS,
    &look::DEFINITION_CARD,
    &look::STEP_TRACKER,
    &look::TIMELINE,
    &look::CHECKLIST,
];

fn frosts(cmds: &[DrawCmd]) -> usize {
    let frost = |cmd: &&DrawCmd| matches!(cmd, DrawCmd::Frost { .. });
    cmds.iter().filter(frost).count()
}

/// The scene of `case` on a 1920 x 1080 recording shown whole (`split`: as a
/// Split, the screen the whole frame and the window low on its right) over
/// the whole clip: every frame is on a stage.
fn staged(case: &scenes::Case, split: bool) -> Scene {
    let whole = NormRect {
        x: 0.0,
        y: 0.0,
        w: 1.0,
        h: 1.0,
    };
    let window = NormRect {
        x: 0.70,
        y: 0.60,
        w: 0.25,
        h: 0.35,
    };
    let layout = if split {
        FrameLayout::Split {
            top: whole,
            bottom: window,
            cover: None,
        }
    } else {
        FrameLayout::Fit
    };
    let path = FramePath::from_stored(vec![FrameKey {
        at: TimeMs::new(0),
        cx: 0.5,
        cut: true,
        layout,
        zone: None,
    }]);
    assert_eq!(path.keys().len(), 1, "the key is a valid path");
    let input = SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip: &ClipInfo {
            duration: DurMs::new(case.length),
            display_width: Px::new(1920),
            display_height: Px::new(1080),
            rotation: Rotation::R0,
            orientation: Orientation::Landscape,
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
        time_map: &TimeMap::identity(DurMs::new(case.length)),
        theme: &Theme::default_for(case.edit.style),
        fonts: &FontSet::embedded(),
    };
    build_scene_framed(input, &path).unwrap()
}

/// P303 (D-669, D-681): with glass the first command of a card is a `Frost`
/// on a Single frame and never on a staged one.
#[test]
fn with_glass_the_first_command_of_a_card_is_a_frost_on_a_single_frame_and_never_on_a_staged_one() {
    let theme = Theme::default_for(StyleId::Clean);
    let alpha = |share: f32| (share * 255.0).round() as u8;
    for input in LOOK_INPUTS {
        let name = input.name;
        let case = look::look_case(input, StyleId::Clean);
        let [before, held, after] = look::instants(&case, input);
        let start = case.plan.items()[0].span.start.get();

        // A Single frame (a scene with no path).
        let plain = scenes::build(&case, 1080);
        let glazed = scenes::build(&case, 1080).with_look(look::GLASS);
        let bare = scenes::build(&look::switched_off(&case), 1080).with_look(look::GLASS);
        assert!(glazed.frosted(), "{name}: a card on glass");
        assert!(!plain.frosted() && !bare.frosted(), "{name}");
        for t in [before, start + CARD_IN_MS / 2, held, after] {
            let at = OutMs::new(t);
            let (cmds, under) = (glazed.frame_at(at).cmds, bare.frame_at(at).cmds);
            assert!(
                matches!(cmds.first(), Some(DrawCmd::Video { .. })),
                "{name} at {t}: the list starts with its one video"
            );
            assert!(cmds.starts_with(&under), "{name} at {t}: the card is last");
            let card = &cmds[under.len()..];
            assert_eq!(frosts(&plain.frame_at(at).cmds), 0, "{name} at {t}");
            if t == before || t == after {
                assert!(card.is_empty(), "{name} at {t}: no card");
                assert_eq!(frosts(&cmds), 0, "{name} at {t}");
                continue;
            }
            assert_eq!(frosts(&cmds), 1, "{name} at {t}: one frost a card");
            let DrawCmd::Frost {
                rect,
                radius,
                opacity,
                dim,
                plain: solid,
            } = &card[0]
            else {
                panic!("{name} at {t}: a card starts with {:?}", card[0]);
            };
            assert_eq!(*dim, GLASS_DIM, "{name} at {t}");
            assert_eq!(*solid, theme.panel.with_alpha(alpha(CARD_ALPHA)), "{name}");
            if t == held {
                // At rest: the frost is the panel's rectangle, under the
                // panel at `GLASS_ALPHA`, and nothing fades.
                assert_eq!((*radius, *opacity), (CARD_RADIUS, 1.0), "{name}");
                let panel = DrawCmd::FillRect {
                    rect: *rect,
                    radius: CARD_RADIUS,
                    color: theme.panel.with_alpha(alpha(GLASS_ALPHA)),
                };
                assert_eq!(card[1], panel, "{name}");
                assert!(
                    matches!(card[2], DrawCmd::FillPath { .. }),
                    "{name}: the border"
                );
            } else {
                // Coming in: it fades with the card's layer, which is next.
                assert!(*opacity < 1.0 && *radius < CARD_RADIUS, "{name} at {t}");
                assert_eq!(
                    card[1],
                    DrawCmd::PushLayer {
                        opacity: *opacity,
                        clip: None
                    },
                    "{name} at {t}"
                );
            }
        }

        // With `Look::none()` the scene is the scene it was, value for value.
        assert_eq!(
            scenes::build(&case, 1080).with_look(Look::none()),
            plain,
            "{name}"
        );

        // On a stage: no frost at any time, and the list is the list without
        // glass, command for command (the solid panel of P297).
        for split in [false, true] {
            let (solid, glazed) = (staged(&case, split), staged(&case, split));
            let glazed = glazed.with_look(look::GLASS);
            for t in [start + CARD_IN_MS / 2, held] {
                let at = OutMs::new(t);
                assert!(glazed.stage_at(at).is_some(), "{name}: a stage");
                let cmds = glazed.frame_at(at).cmds;
                assert_eq!(frosts(&cmds), 0, "{name} at {t}, split {split}");
                assert_eq!(
                    cmds,
                    solid.frame_at(at).cmds,
                    "{name} at {t}, split {split}"
                );
            }
        }
    }
}

/// P303: with the captions above the canvas's middle the event zone is under
/// them, and a card that grew past the zone's top would stand on them. The
/// scene's look step draws it fitted into the zone instead; a card that fits
/// the zone, and every card under the default placement, is where it was.
#[test]
fn a_card_that_grew_is_kept_off_captions_that_are_above_it() {
    let at_top = |input: &look::LookInput| {
        let mut case = look::look_case(input, StyleId::Clean);
        case.edit.caption_position = CaptionPlacement::new(SNAP_TOP).unwrap();
        case
    };
    let card_of = |scene: &Scene, bare: &Scene, t: u32| -> Vec<Rect> {
        let (cmds, under) = (
            scene.frame_at(OutMs::new(t)).cmds,
            bare.frame_at(OutMs::new(t)).cmds,
        );
        assert!(cmds.starts_with(&under));
        cmds[under.len()..].iter().filter_map(bounds).collect()
    };
    // Six rows: taller than the zone.
    let input = &look::LIST_BUILDER_SIX;
    let case = at_top(input);
    let held = look::instants(&case, input)[1];
    let bare = scenes::build(&look::switched_off(&case), 1080);
    let block = bare.caption_block();
    let zone = placement::event_zone(block);
    assert!(zone.y > block.y + block.h, "the zone is under the captions");
    let overlaps = |r: &Rect| r.y < block.y + block.h && block.y < r.y + r.h;
    let built = scenes::build(&case, 1080);
    let as_built = card_of(&built, &bare, held);
    assert!(
        as_built.iter().any(overlaps),
        "as laid out it reaches the captions"
    );
    for look in [Look::none(), look::GLASS] {
        let kept = scenes::build(&case, 1080).with_look(look);
        let rects = card_of(&kept, &bare, held);
        // The same card: on glass its frost and its border are two more.
        let more = 2 * frosts(&kept.frame_at(OutMs::new(held)).cmds);
        assert_eq!(rects.len(), as_built.len() + more);
        for r in &rects {
            assert!(inside(*r, zone), "{r:?} leaves {zone:?}");
            assert!(!overlaps(r));
        }
    }
    // Three rows fit the zone: not moved, at the top or at the default.
    for case in [
        at_top(&look::LIST_BUILDER),
        look::look_case(input, StyleId::Clean),
    ] {
        let built = scenes::build(&case, 1080);
        assert_eq!(
            scenes::build(&case, 1080).with_look(Look::none()),
            built,
            "{}",
            case.name
        );
    }
}

// --- P310 (D-679): the big emoji, the event zone's visual that is no card.

/// The big emoji's picture in `cmds`, as drawn: its rectangle and opacity.
fn big_emoji(cmds: &[DrawCmd]) -> Option<(Rect, f32)> {
    let mut found = cmds.iter().filter_map(|cmd| match cmd {
        DrawCmd::Image {
            image,
            rect,
            opacity,
        } if image.0 >= BIG_BASE => Some((*rect, *opacity)),
        DrawCmd::Image { .. }
        | DrawCmd::FillRect { .. }
        | DrawCmd::FillPath { .. }
        | DrawCmd::GlyphRun { .. }
        | DrawCmd::PushLayer { .. }
        | DrawCmd::PopLayer
        | DrawCmd::Video { .. }
        | DrawCmd::Backdrop { .. }
        | DrawCmd::Frost { .. } => None,
    });
    let first = found.next();
    assert!(found.next().is_none(), "one big emoji at a time");
    first
}

/// A case of written `sentences` in `style` with a fire, big, at `word`,
/// and `more` items of catalog 4.
fn big_case(sentences: &[&str], word: u32, style: StyleId, more: Vec<PlanItem>) -> scenes::Case {
    let case = scenes::written("big", sentences, BTreeMap::new(), |edit, _| {
        edit.style = style;
    });
    let emoji = PlanItem {
        id: EventId::new(look::LOOK_ID),
        kind: EventKind::Emoji,
        anchors: WordRange {
            start: WordIdx::new(word),
            end: WordIdx::new(word + 1),
        },
        params: ItemParams::Emoji {
            word: WordIdx::new(word),
            emoji: EmojiId::Fire,
            place: EmojiPlace::Big,
        },
        confidence: None,
    };
    look::with_look_items(case, std::iter::once(emoji).chain(more).collect())
}

/// The first and the last instant (ms) the scene draws a big emoji, looked
/// at every millisecond of the clip.
fn shown(scene: &Scene, length: u32) -> Option<(u32, u32)> {
    let at = |t: u32| big_emoji(&scene.frame_at(OutMs::new(t)).cmds).is_some();
    let first = (0..length).find(|&t| at(t))?;
    let last = (first..length + 5_000).take_while(|&t| at(t)).last()?;
    Some((first, last))
}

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

/// In every style, with the captions at the bottom, the middle and the top:
/// the emoji is a square of 4.5 capitals (its picture's 256 at most), and at
/// every instant, through its pop, its bob and its exit, it lies inside the
/// event zone and so inside the safe area.
#[test]
fn a_big_emoji_lies_inside_the_event_zone_in_every_style_at_every_position() {
    let fonts = FontSet::embedded();
    for style in STYLES {
        let row = spec(style);
        let theme = Theme::default_for(style);
        let cap = offcut_scene::layout::cap_height(theme.font(row.font), row.size, &fonts).unwrap();
        let want = (BIG_EMOJI_CAPS * cap).min(EMOJI_BIG_PX as f32);
        for position in [SNAP_BOTTOM, SNAP_MIDDLE, SNAP_TOP] {
            let name = format!("{style:?} at {position}");
            let mut case = look::look_case(&look::BIG_EMOJI, style);
            case.edit.caption_position = CaptionPlacement::new(position).unwrap();
            let scene = scenes::build(&case, 1080);
            assert!(scene.draws_big_emoji(), "{name}");
            let zone = placement::event_zone(scene.caption_block());
            assert!(inside(zone, SAFE_AREA), "{name}");
            let (first, last) = shown(&scene, case.length).unwrap();
            let mut rested = false;
            for t in (first..=last).step_by(10).chain([last]) {
                let (rect, opacity) = big_emoji(&scene.frame_at(OutMs::new(t)).cmds).unwrap();
                assert!(
                    inside(rect, zone),
                    "{name} at {t}: {rect:?} leaves {zone:?}"
                );
                assert!(opacity > 0.0 && opacity <= 1.0, "{name} at {t}");
                assert!((rect.w - rect.h).abs() < 1e-3 && rect.w <= want + 1e-3);
                // Centred across the zone, whatever its size at the instant.
                let middle = zone.x + zone.w / 2.0;
                assert!(
                    (rect.x + rect.w / 2.0 - middle).abs() < 1e-3,
                    "{name} at {t}"
                );
                if (rect.w - want).abs() < 1e-3 {
                    rested = true;
                    assert!((rect.y + rect.h / 2.0 - (zone.y + zone.h / 2.0)).abs() <= BIG_BOB_LP);
                }
            }
            assert!(rested, "{name}: it reaches its size, {want}");
            // Nothing of it without the item.
            let bare = scenes::build(&look::switched_off(&case), 1080);
            assert!(!bare.draws_big_emoji(), "{name}");
            assert_eq!(shown(&bare, case.length), None, "{name}");
        }
    }
}

/// The program end of the last word of the sentence that holds `word`.
fn sentence_end(case: &scenes::Case, word: u32) -> u32 {
    let word = WordIdx::new(word);
    let sentence = case
        .transcript
        .sentences
        .iter()
        .find(|s| s.words.start <= word && word < s.words.end)
        .unwrap();
    let last = usize::try_from(sentence.words.end.get() - 1).unwrap();
    case.transcript.words[last].end_ms.get()
}

fn word_start(case: &scenes::Case, word: u32) -> u32 {
    case.transcript.words[usize::try_from(word).unwrap()]
        .start_ms
        .get()
}

/// From its word's start to its sentence's end; 1.5 s at least, when the
/// word ends its sentence; 4 s at most, in a long one.
#[test]
fn a_big_emoji_is_shown_from_its_word_to_its_sentence_s_end_between_1_5_s_and_4_s() {
    // "fire" with five more words to "day.".
    let case = look::look_case(&look::BIG_EMOJI, StyleId::Clean);
    let (start, end) = (word_start(&case, 8), sentence_end(&case, 8));
    assert!(
        (BIG_MIN_MS..=BIG_MAX_MS).contains(&(end - start)),
        "{}",
        end - start
    );
    let scene = scenes::build(&case, 1080);
    assert_eq!(shown(&scene, case.length), Some((start, end - 1)));
    // The entrance: the pop's first size at its first instant, its size 120 ms on.
    let size = |t: u32| big_emoji(&scene.frame_at(OutMs::new(t)).cmds).unwrap().0.w;
    let full = size(start + events::IMAGE_POP_MS);
    assert!((size(start) - full * events::IMAGE_POP_FROM).abs() < 1e-2);
    assert_eq!(size(start + 600), full);
    // The exit: its last 150 ms, smaller and fainter.
    let at = |t: u32| big_emoji(&scene.frame_at(OutMs::new(t)).cmds).unwrap();
    assert_eq!(at(end - BIG_OUT_MS).1, 1.0);
    assert!(at(end - BIG_OUT_MS / 2).1 < 1.0 && at(end - BIG_OUT_MS / 2).0.w < full);
    assert!(at(end - 1).1 > 0.0);

    // The sentence's last word: 1.5 s, into the next sentence.
    let sentences = [
        "Most launches are quiet.",
        "This one was on fire.",
        look_tail(),
    ];
    let case = big_case(&sentences, 8, StyleId::Clean, Vec::new());
    let (start, end) = (word_start(&case, 8), sentence_end(&case, 8));
    assert!(end - start < BIG_MIN_MS);
    let scene = scenes::build(&case, 1080);
    assert_eq!(
        shown(&scene, case.length),
        Some((start, start + BIG_MIN_MS - 1))
    );

    // A sentence that goes on for more than 4 s: 4 s.
    let sentences = [
        "This fire kept on burning through every single one of the long weeks that followed \
         the launch and nobody on the whole team could put it out.",
        look_tail(),
    ];
    let case = big_case(&sentences, 1, StyleId::Clean, Vec::new());
    let (start, end) = (word_start(&case, 1), sentence_end(&case, 1));
    assert!(end - start > BIG_MAX_MS, "{}", end - start);
    let scene = scenes::build(&case, 1080);
    assert_eq!(
        shown(&scene, case.length),
        Some((start, start + BIG_MAX_MS - 1))
    );
}

fn look_tail() -> &'static str {
    "Thanks for watching, and see you next week."
}

/// One visual in the zone at a time: a card that starts while the emoji
/// would still be shown ends it, and the two are never drawn together.
#[test]
fn a_big_emoji_leaves_when_a_card_of_the_zone_starts() {
    // One long sentence: the emoji at "fire" (word 1), a number's card at
    // "3000 hours" (words 11 and 12), while the sentence still goes on.
    let sentences = [
        "This fire kept on burning through every single one of our 3000 hours of sleep that \
         long and lonely week.",
        look_tail(),
    ];
    let value = WordRange {
        start: WordIdx::new(11),
        end: WordIdx::new(13),
    };
    let number = PlanItem {
        id: EventId::new(look::LOOK_ID + 1),
        kind: EventKind::NumberMoment,
        anchors: value,
        params: ItemParams::NumberMoment {
            value: offcut_types::QuantityRef { words: value },
            form: NumberForm::Count,
            label: None,
        },
        confidence: None,
    };
    let case = big_case(&sentences, 1, StyleId::Clean, vec![number]);
    assert_eq!(case.plan.items().len(), 2, "V-6 and V-9 keep both");
    let (start, card) = (word_start(&case, 1), word_start(&case, 11));
    let alone = big_case(&sentences, 1, StyleId::Clean, Vec::new());
    let (_, last) = shown(&scenes::build(&alone, 1080), alone.length).unwrap();
    assert!(
        card < last && card - start >= BIG_MIN_MS,
        "alone it is shown from {start} to {last}; the card starts at {card}"
    );
    let scene = scenes::build(&case, 1080);
    assert_eq!(shown(&scene, case.length), Some((start, card - 1)));
    // It left with its fade, not cut off whole.
    let (_, opacity) = big_emoji(&scene.frame_at(OutMs::new(card - 1)).cmds).unwrap();
    assert!(opacity < 0.1);
    // The card is drawn from there: the frame without the emoji's item is the same frame.
    let mut without = case.edit.clone();
    without
        .event_overrides
        .insert(EventId::new(look::LOOK_ID), false);
    let card_only = scenes::build(
        &scenes::Case {
            name: case.name.clone(),
            transcript: case.transcript.clone(),
            plan: case.plan.clone(),
            edit: without,
            length: case.length,
        },
        1080,
    );
    for t in [card, card + 200, card + 1_000] {
        assert_eq!(
            scene.frame_at(OutMs::new(t)).cmds,
            card_only.frame_at(OutMs::new(t)).cmds,
            "{t}"
        );
    }
}

/// A word the captions do not show (the person emptied it) has no big emoji.
#[test]
fn a_big_emoji_on_a_word_that_is_not_shown_is_not_drawn() {
    let mut case = look::look_case(&look::BIG_EMOJI, StyleId::Clean);
    assert!(scenes::build(&case, 1080).draws_big_emoji());
    case.edit.word_edits.insert(WordIdx::new(8), String::new());
    let scene = scenes::build(&case, 1080);
    assert!(!scene.draws_big_emoji());
    assert_eq!(shown(&scene, case.length), None);
}

/// P310's snapshot: the emoji as its pop ends, at rest in its bob, and half
/// way through its exit.
#[test]
fn the_snapshot_of_the_big_emoji() {
    let case = look::look_case(&look::BIG_EMOJI, StyleId::Clean);
    let (start, end) = (word_start(&case, 8), sentence_end(&case, 8));
    let scene = scenes::build(&case, 1080);
    let bare = scenes::build(&look::switched_off(&case), 1080);
    let instants = [
        ("pop", start + events::IMAGE_POP_MS / 2),
        ("bob", start + BIG_BOB_MS / 4),
        ("exit", end - BIG_OUT_MS / 2),
    ];
    let drawn: Vec<(&str, u32, Vec<DrawCmd>)> = instants
        .iter()
        .map(|(name, t)| {
            let (cmds, under) = (
                scene.frame_at(OutMs::new(*t)).cmds,
                bare.frame_at(OutMs::new(*t)).cmds,
            );
            assert!(cmds.starts_with(&under), "{name}: drawn after the captions");
            (*name, *t - start, cmds[under.len()..].to_vec())
        })
        .collect();
    insta::assert_json_snapshot!("big_emoji", drawn);
}

// --- P311a (the founder's CP 2 answer): a big emoji ends where the picture
// cuts to another shot.

use offcut_scene::events::big_emoji::BIG_CUT_MIN_MS;

/// The scene of `case` on a 1920 x 1080 recording, played whole, whose
/// picture cuts to another shot at each of `cuts` (ms).
fn cut_scene(case: &scenes::Case, cuts: &[u32]) -> Scene {
    let key = |at: u32, cx: f32| FrameKey {
        at: TimeMs::new(at),
        cx,
        cut: true,
        layout: FrameLayout::Single,
        zone: None,
    };
    let keys: Vec<FrameKey> = std::iter::once(key(0, 0.5))
        .chain(cuts.iter().map(|&at| key(at, 0.4)))
        .collect();
    let path = FramePath::from_stored(keys);
    assert_eq!(path.keys().len(), cuts.len() + 1, "a valid path");
    let input = SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip: &ClipInfo {
            duration: DurMs::new(case.length),
            display_width: Px::new(1920),
            display_height: Px::new(1080),
            rotation: Rotation::R0,
            orientation: Orientation::Landscape,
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
        time_map: &TimeMap::identity(DurMs::new(case.length)),
        theme: &Theme::default_for(case.edit.style),
        fonts: &FontSet::embedded(),
    };
    build_scene_framed(input, &path).unwrap()
}

/// A cut of the picture inside the stay ends the emoji at the cut: whole
/// until its last 150 ms, gone on the cut's own frame, and where and as
/// large as it was until then.
#[test]
fn a_big_emoji_ends_where_the_picture_cuts_to_another_shot() {
    let case = look::look_case(&look::BIG_EMOJI, StyleId::Clean);
    let (start, end) = (word_start(&case, 8), sentence_end(&case, 8));
    let cut = start + 1_000;
    assert!(cut < end, "the cut is inside the stay");
    let plain = cut_scene(&case, &[]);
    let scene = cut_scene(&case, &[cut]);
    assert_eq!(shown(&plain, case.length), Some((start, end - 1)));
    assert_eq!(shown(&scene, case.length), Some((start, cut - 1)));
    let at = |scene: &Scene, t: u32| big_emoji(&scene.frame_at(OutMs::new(t)).cmds);
    // Until its exit starts it is drawn as it is with no cut.
    for t in [start, start + 60, start + 400, cut - BIG_OUT_MS] {
        assert_eq!(at(&scene, t), at(&plain, t), "{t}");
    }
    assert_eq!(at(&scene, cut - BIG_OUT_MS).unwrap().1, 1.0);
    let (_, last) = at(&scene, cut - 1).unwrap();
    assert!(last > 0.0 && last < 0.01, "{last}");
    assert_eq!(at(&scene, cut), None);
}

/// A cut before the emoji, on its first instant, on its end or after it is
/// not inside its stay: the emoji is shown as long as it was.
#[test]
fn a_cut_outside_a_big_emoji_s_stay_leaves_it_as_it_was() {
    let case = look::look_case(&look::BIG_EMOJI, StyleId::Clean);
    let (start, end) = (word_start(&case, 8), sentence_end(&case, 8));
    for cuts in [
        vec![start - 300],
        vec![start],
        vec![end],
        vec![start - 300, end + 400],
    ] {
        let scene = cut_scene(&case, &cuts);
        assert_eq!(
            shown(&scene, case.length),
            Some((start, end - 1)),
            "{cuts:?}"
        );
    }
}

/// With less than 0.8 s before the cut the emoji is not drawn at all; with
/// 0.8 s it is, for those 0.8 s.
#[test]
fn a_big_emoji_with_under_0_8_s_before_the_cut_is_not_drawn() {
    let case = look::look_case(&look::BIG_EMOJI, StyleId::Clean);
    let start = word_start(&case, 8);
    let scene = cut_scene(&case, &[start + BIG_CUT_MIN_MS - 1]);
    assert!(!scene.draws_big_emoji());
    assert_eq!(shown(&scene, case.length), None);
    let scene = cut_scene(&case, &[start + BIG_CUT_MIN_MS]);
    assert!(scene.draws_big_emoji());
    assert_eq!(
        shown(&scene, case.length),
        Some((start, start + BIG_CUT_MIN_MS - 1))
    );
}

// --- P311ab: P311a's test of a join that lands in another shot. It builds a
// map with cuts, which `timemap_build.rs`'s guard keeps to `offcut-plan` and
// to test files; it was a unit test of `events/big_emoji.rs` until push
// 3b's CI ran that guard.

#[test]
fn a_join_is_a_cut_only_when_it_lands_in_another_shot() {
    use offcut_scene::events::big_emoji::shot_cuts;
    use offcut_types::{DurMs, OutMs, Segment, Span, TimeMap};

    let ms = |times: &[u32]| -> Vec<OutMs> { times.iter().map(|&t| OutMs::new(t)).collect() };
    // A program that plays these parts of the recording, one after another.
    let played = |parts: &[(u32, u32)]| -> TimeMap {
        let segments = parts
            .iter()
            .map(|&(start, end)| Segment::Source {
                src: Span {
                    start: TimeMs::new(start),
                    end: TimeMs::new(end),
                },
            })
            .collect();
        TimeMap::from_segments(segments).unwrap()
    };
    // The recording's shots start at 0 and at 10 s.
    let keys: Vec<FrameKey> = [0, 10_000]
        .iter()
        .map(|&at| FrameKey {
            at: TimeMs::new(at),
            cx: 0.5,
            cut: true,
            layout: FrameLayout::Single,
            zone: None,
        })
        .collect();
    let path = FramePath::from_stored(keys);
    assert_eq!(path.keys().len(), 2, "a valid path");
    // A pause taken out of the first shot (the join at 4 s), then a join
    // at 7 s into the second shot: the key's own instant is not played.
    let map = played(&[(0, 4_000), (5_000, 8_000), (12_000, 15_000)]);
    assert_eq!(map.joins(), ms(&[4_000, 7_000]));
    assert_eq!(shot_cuts(&path, &map, &map.joins()), ms(&[7_000]));
    // The key's instant is played: the cut is at its program time (5 s),
    // not at the join before it (4 s).
    let map = played(&[(0, 4_000), (9_000, 15_000)]);
    assert_eq!(shot_cuts(&path, &map, &map.joins()), ms(&[5_000]));
    // A short's join points count as joins do: the one inside a shot is
    // no cut, the one on the key is one cut, not two.
    let whole = TimeMap::identity(DurMs::new(20_000));
    assert_eq!(
        shot_cuts(&path, &whole, &ms(&[3_000, 10_000])),
        ms(&[10_000])
    );
}

// --- P313 (F-2, D-673): the progress bar. A line along the safe area's top
// edge and, over it, the part played; after every item and before the
// watermark; absent unless the look asks.

/// A look that asks for the progress bar and for nothing else.
const BAR: Look = Look {
    progress_bar: true,
    reveal: false,
    glass: false,
};

/// The progress bar's rectangles in `cmds`, drawn `scale` output pixels a
/// logical pixel, with their colours, and where the first of them is.
fn progress_bar(cmds: &[DrawCmd], scale: f32) -> (Vec<(Rect, f32, offcut_scene::Rgba)>, usize) {
    use offcut_scene::progress_bar::PROGRESS_HEIGHT;
    let part = |cmd: &DrawCmd| {
        if let DrawCmd::FillRect {
            rect,
            radius,
            color,
        } = cmd
            && rect.y == SAFE_AREA.y * scale
            && rect.h == PROGRESS_HEIGHT * scale
        {
            Some((*rect, *radius, *color))
        } else {
            None
        }
    };
    let first = cmds.iter().position(|cmd| part(cmd).is_some());
    (
        cmds.iter().filter_map(part).collect(),
        first.unwrap_or(cmds.len()),
    )
}

/// `cmds` without the progress bar's rectangles.
fn without_bar(cmds: &[DrawCmd], scale: f32) -> Vec<DrawCmd> {
    let (parts, first) = progress_bar(cmds, scale);
    let mut rest = cmds.to_vec();
    rest.drain(first..first + parts.len());
    rest
}

#[test]
fn the_progress_bar_is_absent_unless_the_look_asks() {
    let input = &look::LIST_BUILDER;
    let case = look::look_case(input, StyleId::Clean);
    let plain = scenes::build_with(&case, 1080, true);
    let off = plain.clone().with_look(Look::none());
    for t in (0..case.length).step_by(33) {
        let (was, now) = (plain.frame_at(OutMs::new(t)), off.frame_at(OutMs::new(t)));
        assert_eq!(now, was, "{t}");
        assert!(progress_bar(&now.cmds, 1.0).0.is_empty(), "{t}");
    }
    // The reveal and the glass alone draw no bar either.
    let others = plain.clone().with_look(Look {
        progress_bar: false,
        reveal: true,
        glass: true,
    });
    let middle = OutMs::new(look::instants(&case, input)[1]);
    assert!(
        progress_bar(&others.frame_at(middle).cmds, 1.0)
            .0
            .is_empty()
    );
}

#[test]
fn the_progress_bar_is_a_line_and_its_fill_under_the_watermark() {
    use offcut_scene::progress_bar::{PROGRESS_HEIGHT, PROGRESS_TRACK_ALPHA};
    let input = &look::LIST_BUILDER;
    let case = look::look_case(input, StyleId::Clean);
    let theme = Theme::default_for(StyleId::Clean);
    let middle = look::instants(&case, input)[1];
    let last = (case.length - 1) / 33 * 33;
    for (width, scale) in [(1080, 1.0), (540, 0.5)] {
        let plain = scenes::build_with(&case, width, true);
        let scene = plain.clone().with_look(BAR);
        assert_eq!(scene.duration(), plain.duration());
        for t in [0, 33, middle, case.length / 2, last] {
            let (was, now) = (
                plain.frame_at(OutMs::new(t)).cmds,
                scene.frame_at(OutMs::new(t)).cmds,
            );
            // Nothing but the bar is added, and nothing is moved by it.
            assert_eq!(without_bar(&now, scale), was, "{t} at {width}");
            let (parts, first) = progress_bar(&now, scale);
            assert_eq!(parts.len(), if t == 0 { 1 } else { 2 }, "{t}: {parts:?}");
            // After every item and before the watermark: the three commands
            // that end the list (its layer, its text, the layer's end).
            assert_eq!(first + parts.len() + 3, now.len(), "{t} at {width}");
            assert_eq!(now[first + parts.len()], was[was.len() - 3]);
            // The line: the safe area's top edge, across its width.
            let (line, radius, colour) = parts[0];
            let want = Rect {
                x: SAFE_AREA.x * scale,
                y: SAFE_AREA.y * scale,
                w: SAFE_AREA.w * scale,
                h: PROGRESS_HEIGHT * scale,
            };
            assert_eq!(line, want, "{t} at {width}");
            assert_eq!(radius, PROGRESS_HEIGHT * scale / 2.0);
            let alpha = (PROGRESS_TRACK_ALPHA * 255.0).round() as u8;
            assert_eq!(colour, theme.text.with_alpha(alpha));
            assert_eq!(alpha, 77);
            // The part played: from the line's left, as far as the program is.
            if let Some((played, radius, colour)) = parts.get(1) {
                let share = t as f32 / case.length as f32;
                assert_eq!((played.x, played.y, played.h), (line.x, line.y, line.h));
                assert!((played.w - line.w * share).abs() < 1e-2, "{t}: {played:?}");
                assert!(played.w <= line.w && *radius <= played.h / 2.0);
                assert_eq!(*colour, theme.accent);
            }
            // Inside the safe area, both.
            for (rect, _, _) in &parts {
                let logical = Rect {
                    x: rect.x / scale,
                    y: rect.y / scale,
                    w: rect.w / scale,
                    h: rect.h / scale,
                };
                assert!(inside(logical, SAFE_AREA), "{t}: {logical:?}");
            }
        }
        // Half way, half the line; on the last frame, all but its last frame's share.
        let half = progress_bar(&scene.frame_at(OutMs::new(case.length / 2)).cmds, scale).0;
        assert!((half[1].0.w - SAFE_AREA.w * scale / 2.0).abs() < 1.0);
        let end = progress_bar(&scene.frame_at(OutMs::new(last)).cmds, scale).0;
        assert!(end[1].0.w > SAFE_AREA.w * scale * 0.98, "{:?}", end[1]);
    }
}

/// P314's map before P314: a program that ends in a held frame. Over the
/// hold the line is full; before it, it measures the played part alone.
#[test]
fn over_a_held_end_the_progress_bar_is_full() {
    use offcut_types::Segment;
    let input = &look::LIST_BUILDER;
    let case = look::look_case(input, StyleId::Clean);
    let hold = 2_500;
    let map = TimeMap::from_segments(vec![
        Segment::Source {
            src: Span {
                start: TimeMs::new(0),
                end: TimeMs::new(case.length),
            },
        },
        Segment::Hold {
            at: TimeMs::new(case.length - 1),
            dur: DurMs::new(hold),
        },
    ])
    .unwrap();
    let scene = offcut_scene::build_scene(SceneInput {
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
        time_map: &map,
        theme: &Theme::default_for(case.edit.style),
        fonts: &FontSet::embedded(),
    })
    .unwrap()
    .with_look(BAR);
    assert_eq!(scene.duration(), DurMs::new(case.length + hold));
    let played = |t: u32| {
        progress_bar(&scene.frame_at(OutMs::new(t)).cmds, 1.0).0[1]
            .0
            .w
    };
    assert!((played(case.length / 2) - SAFE_AREA.w / 2.0).abs() < 1.0);
    for t in [case.length, case.length + 33, case.length + hold - 1] {
        assert_eq!(played(t), SAFE_AREA.w, "{t}: full over the hold");
    }
}

// --- P316 (F-1, D-685, D-688): the end card. Its rows are laid out over the
// hold that ends the map, in its own place (`end_card::end_zone`): nothing
// before the hold; at rest from `CARD_IN_MS` into it to the program's end.
// In the scene, the hold shows the last played picture, dimmed, the card,
// the progress bar (full) and the watermark: no caption and no other item.

use offcut_plan::config::END_CARD_DUR;
use offcut_scene::events::end_card::{self as end_kind, CTA_MAX_LINES, CTA_SIZE_MAX, END_CARD_DIM};

/// The end card's rows: the request it carries, and what it comes to.
const END_ROWS: [(&str, &str, Expect); 4] = [
    ("end_short", "Follow for more", Expect::InZone),
    // The longest request its row takes: 32 characters, in capitals.
    ("end_longest", LONGEST_LABEL, Expect::InZone),
    // One word of 32 wide letters: wider than the card at its smallest size.
    ("end_too_wide", WIDEST_LABEL, Expect::NotDrawn),
    // No word: no card.
    ("end_blank", "   ", Expect::NotDrawn),
];

/// How much of the program plays before the end card's hold.
const PLAYED: u32 = 10_000;

/// An end card carrying `cta`, laid out as the scene lays it out, on a map
/// that plays `PLAYED` and then holds its last frame `END_CARD_DUR`.
fn end_laid(cta: &str) -> Option<EventTrack> {
    use offcut_types::Segment;
    let map = TimeMap::from_segments(vec![
        Segment::Source {
            src: Span::new(TimeMs::new(0), TimeMs::new(PLAYED)).unwrap(),
        },
        Segment::Hold {
            at: TimeMs::new(PLAYED - 1),
            dur: END_CARD_DUR,
        },
    ])
    .unwrap();
    let params = EventParams::EndCard {
        cta: cta.to_owned(),
    };
    let item = item(EventKind::EndCard, params, Vec::new());
    let transcript = Transcript {
        words: Vec::new(),
        sentences: Vec::new(),
        numbers: Vec::new(),
        model_version: "cards".to_owned(),
    };
    let (style, theme) = (spec(StyleId::Clean), Theme::default_for(StyleId::Clean));
    let place = (span(), zones()[0].1);
    let fonts = FontSet::embedded();
    events::layout(&item, place, &transcript, &map, &style, &theme, &fonts).unwrap()
}

fn end_drawn(track: &EventTrack, t: u32) -> Vec<DrawCmd> {
    let mut out = Vec::new();
    events::draw(track, OutMs::new(t), &mut out);
    out
}

#[test]
fn an_end_card_lies_in_its_place_over_its_hold_only() {
    let theme = Theme::default_for(StyleId::Clean);
    let place = end_kind::end_zone();
    assert!(inside(place, SAFE_AREA), "its place is safe");
    let end = PLAYED + END_CARD_DUR.get();
    for (name, cta, expect) in END_ROWS {
        let Some(track) = end_laid(cta) else {
            assert_eq!(expect, Expect::NotDrawn, "{name}");
            continue;
        };
        assert_ne!(expect, Expect::NotDrawn, "{name}");
        assert_eq!(track.kind(), EventKind::EndCard, "{name}");
        // Nothing before the hold, whatever the item's span.
        for t in [0, SPAN.0, SPAN.1, PLAYED - 1] {
            assert_eq!(end_drawn(&track, t), [], "{name} at {t}");
        }
        // Every instant of the hold: something, and all of it in its place.
        for t in (PLAYED..end).step_by(20).chain([end - 1]) {
            let cmds = end_drawn(&track, t);
            assert!(!cmds.is_empty(), "{name} at {t}");
            for cmd in &cmds {
                if let Some(r) = bounds(cmd) {
                    assert!(inside(r, place), "{name} at {t}: {}", describe(cmd));
                }
            }
        }
        // It comes in as a card does: clear, at `CARD_SCALE_FROM` of its size.
        let rested = end_drawn(&track, PLAYED + CARD_IN_MS);
        let Some(DrawCmd::FillRect {
            rect: rest,
            radius,
            color,
        }) = rested.first().cloned()
        else {
            panic!("{name}: the panel is the first command at rest");
        };
        assert_eq!(radius, CARD_RADIUS, "{name}");
        let alpha = (CARD_ALPHA * 255.0).round() as u8;
        assert_eq!(color, theme.panel.with_alpha(alpha), "{name}");
        let first = end_drawn(&track, PLAYED);
        assert_eq!(opacity(&first), 0.0, "{name}");
        let small = panel(&first).unwrap();
        assert!((small.w - rest.w * CARD_SCALE_FROM).abs() < 0.01, "{name}");
        // Centred across its place; then still to the program's end: it
        // never fades out before the short ends.
        let (left, right) = (rest.x - place.x, place.x + place.w - (rest.x + rest.w));
        assert!((left - right).abs() < 0.01, "{name}: centred");
        assert_eq!(end_drawn(&track, end - 1), rested, "{name}");
    }
}

#[test]
fn an_end_card_sets_its_request_at_its_largest_size_on_two_lines_at_most() {
    let lines = |cta: &str| {
        let Some(EventTrack::EndCard(card)) = end_laid(cta) else {
            panic!("{cta}: an end card");
        };
        card.lines()
    };
    assert_eq!(lines("Follow for more"), ["Follow for more"]);
    let long = lines(LONGEST_LABEL);
    assert!(long.len() <= CTA_MAX_LINES, "{long:?}");
    assert_eq!(long.join(" "), LONGEST_LABEL);
    // At its largest size when it fits there.
    let track = end_laid("Follow for more").unwrap();
    let rested = end_drawn(&track, PLAYED + CARD_IN_MS);
    let sizes: Vec<f32> = rested
        .iter()
        .filter_map(|cmd| {
            if let DrawCmd::GlyphRun { size, .. } = cmd {
                Some(*size)
            } else {
                None
            }
        })
        .collect();
    assert_eq!(sizes, [CTA_SIZE_MAX]);
}

#[test]
fn in_its_hold_the_short_shows_its_last_picture_dimmed_under_the_card_and_nothing_else() {
    let case = look::look_case(&look::END_CARD, StyleId::Clean);
    let (from, end) = (case.length, case.length + END_CARD_DUR.get());
    let scene = look::build_held(&case, 1080, false);
    assert_eq!(scene.duration(), DurMs::new(end));
    let last = scene.frame_at(OutMs::new(from - 1)).cmds;
    let held = scene.frame_at(OutMs::new(from + CARD_IN_MS)).cmds;
    // The picture of the last played instant, then the dim on the whole canvas.
    assert_eq!(held[0], last[0]);
    assert!(matches!(held[0], DrawCmd::Video { .. }));
    let Some(DrawCmd::FillRect { rect, color, .. }) = held.get(1).cloned() else {
        panic!("the dim follows the picture");
    };
    assert_eq!((rect.x, rect.y, rect.w, rect.h), (0.0, 0.0, 1080.0, 1920.0));
    assert_eq!(color.a, (END_CARD_DIM * 255.0).round() as u8);
    // The card's words and nothing else: no caption is shown in the hold.
    assert_eq!(texts(&held), ["Follow for more"]);
    let captioned = (0..from)
        .step_by(100)
        .any(|t| !texts(&scene.frame_at(OutMs::new(t)).cmds).is_empty());
    assert!(captioned, "the captions show before the hold");
    // One picture to the program's end.
    assert_eq!(scene.frame_at(OutMs::new(end - 1)).cmds, held);
    // Before the hold the short is the short without its end card.
    let bare = scenes::build(&look::switched_off(&case), 1080);
    for t in [0, from / 2, from - 1] {
        let t = OutMs::new(t);
        assert_eq!(scene.frame_at(t), bare.frame_at(t), "{t:?}");
    }
    // The watermark stays, last; and the bar, full, under it.
    let marked = look::build_held(&case, 1080, true).frame_at(OutMs::new(end - 1));
    assert!(marked.cmds.starts_with(&held) && marked.cmds.len() > held.len());
    let barred = scene.with_look(BAR).frame_at(OutMs::new(end - 1)).cmds;
    let (parts, first) = progress_bar(&barred, 1.0);
    assert_eq!(parts.len(), 2);
    assert_eq!(parts[1].0.w, SAFE_AREA.w, "full");
    assert_eq!(
        first + parts.len(),
        barred.len(),
        "the bar is the last of the frame"
    );
    assert_eq!(without_bar(&barred, 1.0), held);
}

/// P316's snapshot: what the hold draws over the picture (the dim and the
/// card) as the card comes in, at rest, and at the program's last instant.
#[test]
fn the_snapshot_of_the_end_card() {
    let case = look::look_case(&look::END_CARD, StyleId::Clean);
    let from = case.length;
    let scene = look::build_held(&case, 1080, false);
    let instants = [
        ("entrance", CARD_IN_MS / 2),
        ("rest", CARD_IN_MS),
        ("last", END_CARD_DUR.get() - 1),
    ];
    let drawn: Vec<(&str, u32, Vec<DrawCmd>)> = instants
        .iter()
        .map(|(name, since)| {
            let cmds = scene.frame_at(OutMs::new(from + since)).cmds;
            (*name, *since, cmds[1..].to_vec())
        })
        .collect();
    insta::assert_json_snapshot!("end_card", drawn);
}

/// P318's snapshot: the first step in; the second as its dot comes in and
/// the line grows to it; the third in, held; half way out.
#[test]
fn the_snapshot_of_the_step_tracker() {
    let (_, zone) = zones()[0];
    let what = What::Steps {
        labels: &["Record", "Cut", "Post"],
    };
    let laid = lay(what, zone, Look::none()).unwrap();
    let instants = [
        ("first", SPAN.0 + CARD_IN_MS),
        ("second_in", said(1) + STEP_IN_MS / 2),
        ("held", said(2) + STEP_GROW_MS),
        ("exit", laid.leaves + CARD_OUT_MS / 2),
    ];
    let drawn: Vec<(&str, u32, Vec<DrawCmd>)> = instants
        .iter()
        .map(|(name, t)| (*name, *t, laid.at(*t)))
        .collect();
    insta::assert_json_snapshot!("step_tracker", drawn);
}

/// P319's snapshot: the first point in; the second as it comes in and the
/// line grows down to it; the third in, held; half way out.
#[test]
fn the_snapshot_of_the_timeline() {
    let (_, zone) = zones()[0];
    let what = What::Timeline {
        labels: &["Started", "Quit", "Came back"],
    };
    let laid = lay(what, zone, Look::none()).unwrap();
    let instants = [
        ("first", SPAN.0 + CARD_IN_MS),
        ("second_in", said(1) + TL_IN_MS / 2),
        ("held", said(2) + TL_GROW_MS),
        ("exit", laid.leaves + CARD_OUT_MS / 2),
    ];
    let drawn: Vec<(&str, u32, Vec<DrawCmd>)> = instants
        .iter()
        .map(|(name, t)| (*name, *t, laid.at(*t)))
        .collect();
    insta::assert_json_snapshot!("timeline", drawn);
}

/// P320's snapshot: the first row ticked; the second as its tick is drawn;
/// all three ticked, held; half way out.
#[test]
fn the_snapshot_of_the_checklist() {
    let (_, zone) = zones()[0];
    let what = What::Checklist {
        labels: &["Hook works", "Captions right", "Music quiet"],
    };
    let laid = lay(what, zone, Look::none()).unwrap();
    let instants = [
        ("first", SPAN.0 + CARD_IN_MS),
        ("second_ticking", said(1) + CHECK_TICK_MS / 2),
        ("held", said(2) + CHECK_TICK_MS),
        ("exit", laid.leaves + CARD_OUT_MS / 2),
    ];
    let drawn: Vec<(&str, u32, Vec<DrawCmd>)> = instants
        .iter()
        .map(|(name, t)| (*name, *t, laid.at(*t)))
        .collect();
    insta::assert_json_snapshot!("checklist", drawn);
}

// --- P321e (D-712, D-714, D-715): the text moment. Over its frame (its first
// word's start to its last word's end, then `MOMENT_HOLD_MS` and
// `MOMENT_FADE_MS`) the whole canvas is dimmed by one fill and the words land
// one by one, TE-48's trail behind each while it lands; no caption is drawn
// then, and the short is as before outside it. No layer.

use offcut_plan::validate_moment::{MOMENT_CARD_OUT_MS, MOMENT_FADE_MS, MOMENT_HOLD_MS};
use offcut_scene::events::kinetic_moment::{
    MOMENT_DIM, MOMENT_IN_MS, MOMENT_SHIFT_MS, MOMENT_TRAIL, MOMENT_TRAIL_MS,
};
use offcut_scene::theme::MOMENT_INK;

/// The words the moment's case shows, as the validator gives them.
const MOMENT_WORDS: [&str; 5] = ["nobody", "tells", "you", "this", "part"];

/// The moment's case, its scene, and its frame (first instant, first after).
fn moment_scene() -> (scenes::Case, Scene, (u32, u32)) {
    let case = look::look_case(&look::KINETIC_MOMENT, StyleId::Clean);
    let span = case.plan.items()[0].span;
    let end = span.end.get() + MOMENT_HOLD_MS + MOMENT_FADE_MS;
    let scene = scenes::build(&case, 1080);
    (case, scene, (span.start.get(), end))
}

/// The scrim's opacity, if `cmd` is the scrim: the whole canvas in the ink.
fn scrim(cmd: &DrawCmd) -> Option<u8> {
    let DrawCmd::FillRect { rect, color, .. } = cmd else {
        return None;
    };
    let canvas = (rect.x, rect.y, rect.w, rect.h) == (0.0, 0.0, 1080.0, 1920.0);
    let ink = (color.r, color.g, color.b) == (MOMENT_INK.r, MOMENT_INK.g, MOMENT_INK.b);
    (canvas && ink).then_some(color.a)
}

#[test]
fn a_text_moment_dims_the_picture_and_no_caption_is_drawn_in_its_frame() {
    let (case, scene, (from, until)) = moment_scene();
    let bare = scenes::build(&look::switched_off(&case), 1080);
    let full = (MOMENT_DIM * 255.0).round() as u8;
    let mut hidden = 0;
    for t in (from..until).step_by(20).chain([until - 1]) {
        let cmds = scene.frame_at(OutMs::new(t)).cmds;
        // The picture, then the scrim.
        assert!(matches!(cmds[0], DrawCmd::Video { .. }), "{t}");
        let alpha = scrim(&cmds[1]).unwrap_or_else(|| panic!("the scrim at {t}"));
        assert!(alpha <= full, "{t}");
        // The moment's words and nothing else: no caption.
        for text in texts(&cmds) {
            assert!(MOMENT_WORDS.contains(&text.as_str()), "{text:?} at {t}");
        }
        if !texts(&bare.frame_at(OutMs::new(t)).cmds).is_empty() {
            hidden += 1;
        }
        // Fade and trail by the fill's alpha: no layer (plan section 16, TE-45).
        let layered = cmds.iter().any(|c| matches!(c, DrawCmd::PushLayer { .. }));
        assert!(!layered, "{t}");
    }
    assert!(hidden > 50, "the moment hides the captions: {hidden}");
    // In from nothing, full at rest, and out again by the frame's end.
    let alpha_at = |t: u32| scrim(&scene.frame_at(OutMs::new(t)).cmds[1]);
    assert_eq!(alpha_at(from), Some(0));
    assert_eq!(alpha_at(from + MOMENT_FADE_MS), Some(full));
    assert_eq!(alpha_at(until - MOMENT_FADE_MS), Some(full));
    assert!(alpha_at(until - 1).unwrap() < 3);
    // Outside its frame the short is the short without its moment, captions and all.
    for t in [from - 1, until, until + 200] {
        let t = OutMs::new(t);
        assert_eq!(scene.frame_at(t), bare.frame_at(t), "{t:?}");
    }
    assert!(!texts(&scene.frame_at(OutMs::new(until + 200)).cmds).is_empty());
    // The progress bar stays over it, last of the frame.
    let barred = scene.with_look(BAR).frame_at(OutMs::new(from + 1_000)).cmds;
    let (parts, first) = progress_bar(&barred, 1.0);
    assert_eq!((parts.len(), first + parts.len()), (2, barred.len()));
}

#[test]
fn each_word_of_a_moment_lands_at_its_own_start_with_its_trail() {
    let (case, scene, _) = moment_scene();
    let marks = case.plan.items()[0].marks.clone();
    assert_eq!(marks.len(), MOMENT_WORDS.len());
    let runs = |t: u32| texts(&scene.frame_at(OutMs::new(t)).cmds);
    for (i, mark) in marks.iter().enumerate() {
        let at = mark.get();
        // Not before its start (the first word's start is the frame's).
        if i > 0 {
            assert_eq!(runs(at - 1), MOMENT_WORDS[..i], "before word {i}");
        }
        // While it lands: its trail, then the word.
        let landing = runs(at + MOMENT_TRAIL_MS * MOMENT_TRAIL as u32 + 1);
        let copies = landing.iter().filter(|w| *w == MOMENT_WORDS[i]).count();
        assert_eq!(copies, MOMENT_TRAIL + 1, "word {i}: its trail");
        // Landed: once, its trail gone.
        assert_eq!(
            runs(at + MOMENT_IN_MS),
            MOMENT_WORDS[..=i],
            "word {i} landed"
        );
    }
}

#[test]
fn a_moment_the_cuts_bring_into_the_first_3_s_is_not_drawn_and_its_captions_are() {
    use offcut_types::Segment;
    let case = look::look_case(&look::KINETIC_MOMENT, StyleId::Clean);
    // 2.5 s of the first sentence cut: the moment's first word plays at about 2 s.
    let map = TimeMap::from_segments(vec![
        Segment::Source {
            src: Span::new(TimeMs::new(0), TimeMs::new(1_000)).unwrap(),
        },
        Segment::Source {
            src: Span::new(TimeMs::new(3_500), TimeMs::new(case.length)).unwrap(),
        },
    ])
    .unwrap();
    let start = map.to_out(case.plan.items()[0].span.start).unwrap().get();
    assert!(start < 3_000, "{start}");
    let scene = look::build_on(&case, &map, 1080, false);
    let bare = look::build_on(&look::switched_off(&case), &map, 1080, false);
    for t in (0..map.out_duration().get()).step_by(50) {
        let t = OutMs::new(t);
        assert_eq!(scene.frame_at(t), bare.frame_at(t), "{t:?}");
    }
    let said = texts(&scene.frame_at(OutMs::new(start + 300)).cmds);
    assert!(!said.is_empty(), "its captions");
}

/// P321e's snapshot: what the moment draws over the picture (the scrim, then
/// the words): the scrim coming in; the second line moving the first up; the
/// third word landing with its trail; all of it at rest; half way out.
#[test]
fn the_snapshot_of_the_kinetic_moment() {
    let (case, scene, (from, until)) = moment_scene();
    let marks = &case.plan.items()[0].marks;
    let instants = [
        ("scrim_in", from + MOMENT_FADE_MS / 2),
        ("moving_up", marks[1].get() + MOMENT_SHIFT_MS / 2),
        ("landing", marks[2].get() + MOMENT_IN_MS / 2),
        ("rest", until - MOMENT_FADE_MS - 100),
        ("fading", until - MOMENT_FADE_MS / 2),
    ];
    let drawn: Vec<(&str, u32, Vec<DrawCmd>)> = instants
        .iter()
        .map(|(name, t)| {
            let cmds = scene.frame_at(OutMs::new(*t)).cmds;
            (*name, *t, cmds[1..].to_vec())
        })
        .collect();
    insta::assert_json_snapshot!("kinetic_moment", drawn);
}

// P321f (D-711 as run): the moment's rule counts a card's fade as the scene draws it.
#[test]
fn the_moment_s_rule_counts_the_card_s_fade_as_drawn() {
    assert_eq!(MOMENT_CARD_OUT_MS, CARD_OUT_MS);
}

// --- P323 (D-684): the shape frame. Over its span a Single frame's list is a
// blurred fill of the picture, then the one video in a square of 86% of the
// canvas width centred at 40% of its height, under the shape's mask; the rest
// of the frame (captions, items, the bar) is drawn as on any frame. It goes in
// over 200 ms from the full picture and is back to it by its span's end.

use offcut_scene::events::shape_frame::{self, SHAPE_CENTRE_Y, SHAPE_IN_MS, SHAPE_WIDTH};
use offcut_scene::reveal::REVEAL_MS;
use offcut_scene::{CropRect, PathEl};

const CANVAS: Rect = Rect {
    x: 0.0,
    y: 0.0,
    w: 1080.0,
    h: 1920.0,
};

/// The shape frame's case, its scene, and its span in program time.
fn shape_scene() -> (scenes::Case, Scene, (u32, u32)) {
    let case = look::look_case(&look::SHAPE_FRAME, StyleId::Clean);
    let span = case.plan.items()[0].span;
    let scene = scenes::build(&case, 1080);
    (case, scene, (span.start.get(), span.end.get()))
}

/// The points a mask's path goes through or is pulled towards.
fn mask_points(mask: &[PathEl]) -> Vec<(f32, f32)> {
    let mut points = Vec::new();
    for el in mask {
        match *el {
            PathEl::MoveTo(x, y) | PathEl::LineTo(x, y) => points.push((x, y)),
            PathEl::QuadTo(a, b, x, y) => points.extend([(a, b), (x, y)]),
            PathEl::CurveTo(a, b, c, d, x, y) => points.extend([(a, b), (c, d), (x, y)]),
            PathEl::Close => {}
        }
    }
    points
}

/// A frame held in a shape, read as the renderer's masked shape
/// (`offcut-render`'s `mask::masked_of`): the fill first, blurred, of `src`;
/// then the one video, opaque, under a mask; no other video or fill. Its
/// `(fill src, video src, dst, mask)`; `None` for a list that starts with its
/// video, unmasked. Any other list fails.
fn in_shape(cmds: &[DrawCmd], t: u32) -> Option<(CropRect, CropRect, Rect, Vec<PathEl>)> {
    let pictures = |cmds: &[DrawCmd]| {
        let picture = |c: &&DrawCmd| matches!(c, DrawCmd::Video { .. } | DrawCmd::Backdrop { .. });
        cmds.iter().filter(picture).count()
    };
    match cmds {
        [DrawCmd::Video { mask: None, .. }, rest @ ..] => {
            assert_eq!(pictures(rest), 0, "{t}");
            None
        }
        [
            DrawCmd::Backdrop {
                src: fill,
                blur: true,
                ..
            },
            DrawCmd::Video {
                src,
                dst,
                opacity,
                mask: Some(mask),
                ..
            },
            rest @ ..,
        ] => {
            assert_eq!(*opacity, 1.0, "{t}");
            assert_eq!(pictures(rest), 0, "{t}: one fill and one video");
            Some((*fill, *src, *dst, mask.clone()))
        }
        other => panic!("{t}: not a list the renderer knows: {:?}", &other[..2]),
    }
}

#[test]
fn a_shape_frame_holds_the_video_in_its_shape_at_every_instant_of_its_span() {
    let (case, scene, (start, end)) = shape_scene();
    let bare = scenes::build(&look::switched_off(&case), 1080);
    assert!(scene.masked() && !bare.masked());
    assert!(end - start > 4 * SHAPE_IN_MS, "the frame comes to rest");
    let rest = shape_frame::placed(1.0, (1080.0, 1920.0));
    // A square of 86% of the width, centred at 40% of the height, on whole pixels.
    assert_eq!((rest.w, rest.h), (929.0, 929.0));
    assert!((rest.w - SHAPE_WIDTH * 1080.0).abs() < 1.0);
    assert!((rest.y + rest.h / 2.0 - SHAPE_CENTRE_Y * 1920.0).abs() <= 1.0);
    assert!((rest.x + rest.w / 2.0 - 540.0).abs() <= 1.0);
    let mut last = CANVAS;
    // Every millisecond of the way in and of the way out, and every frame between.
    let entering = start..=start + SHAPE_IN_MS;
    let leaving = end - SHAPE_IN_MS..=end;
    let held = (start + SHAPE_IN_MS..end - SHAPE_IN_MS).step_by(33);
    for t in entering.chain(held).chain(leaving) {
        let cmds = scene.frame_at(OutMs::new(t)).cmds;
        let plain = bare.frame_at(OutMs::new(t)).cmds;
        let Some(DrawCmd::Video { src: whole, .. }) = plain.first() else {
            panic!("{t}: the plain frame starts with its video");
        };
        let Some((fill, src, dst, mask)) = in_shape(&cmds, t) else {
            // Its first instant and its end: the frame of the short without it.
            assert!(t == start || t == end, "{t}");
            assert_eq!(cmds, plain, "{t}");
            continue;
        };
        // The fill is of the picture the plain frame shows; the video is a part of it,
        // of the shape's own proportions: never stretched.
        assert_eq!(fill, *whole, "{t}");
        assert!(src.x >= whole.x - 0.01 && src.y >= whole.y - 0.01, "{t}");
        assert!(src.x + src.w <= whole.x + whole.w + 0.01, "{t}");
        assert!(src.y + src.h <= whole.y + whole.h + 0.01, "{t}");
        assert!((src.w / src.h - dst.w / dst.h).abs() < 0.002, "{t}");
        // The video and its mask lie inside the canvas, on whole pixels.
        assert!(boxes::inside(dst, CANVAS), "{t}: {dst:?}");
        assert_eq!(
            (dst.x.fract(), dst.y.fract(), dst.w.fract()),
            (0.0, 0.0, 0.0)
        );
        assert!(
            mask.len() >= 3 && matches!(mask.last(), Some(PathEl::Close)),
            "{t}"
        );
        for (x, y) in mask_points(&mask) {
            assert!(x.is_finite() && y.is_finite(), "{t}");
            assert!(x >= dst.x - 0.01 && x <= dst.x + dst.w + 0.01, "{t}: {x}");
            assert!(y >= dst.y - 0.01 && y <= dst.y + dst.h + 0.01, "{t}: {y}");
        }
        // Everything over the picture is drawn as on any frame.
        assert_eq!(cmds[2..], plain[1..], "{t}");
        // In, then held, then out: the picture never jumps.
        if t <= start + SHAPE_IN_MS {
            assert!(dst.w <= last.w && dst.h <= last.h, "{t}: going in");
        } else if t >= end - SHAPE_IN_MS {
            assert!(dst.w >= last.w && dst.h >= last.h, "{t}: going out");
        } else {
            assert_eq!(dst, rest, "{t}: at rest");
        }
        assert!(
            (dst.w - last.w).abs() < 40.0,
            "{t}: a step of {}",
            dst.w - last.w
        );
        last = dst;
    }
    // One frame in, the picture is all but whole; at rest it is the circle.
    let Some((_, _, first, _)) = in_shape(&scene.frame_at(OutMs::new(start + 1)).cmds, start + 1)
    else {
        panic!("the first frame of the way in");
    };
    assert!(first.w > 1_060.0 && first.h > 1_880.0, "{first:?}");
    let at_rest = scene.frame_at(OutMs::new(start + SHAPE_IN_MS)).cmds;
    let Some((_, _, dst, mask)) = in_shape(&at_rest, start + SHAPE_IN_MS) else {
        panic!("the frame at rest");
    };
    assert_eq!(dst, rest);
    assert_eq!(
        mask,
        shape_frame::mask(offcut_types::ShapeId::Circle, rest, 1.0)
    );
    // Outside its span the short is the short without it.
    for t in (0..case.length)
        .step_by(100)
        .filter(|t| *t <= start || *t >= end)
    {
        let t = OutMs::new(t);
        assert_eq!(scene.frame_at(t), bare.frame_at(t), "{t:?}");
    }
}

#[test]
fn a_shape_frame_is_one_visual_moment_and_without_a_mask_it_is_not_drawn_or_counted() {
    let (case, scene, (start, end)) = shape_scene();
    let bare = scenes::build(&look::switched_off(&case), 1080);
    assert_eq!(
        scene.summary().visual_moments,
        bare.summary().visual_moments + 1
    );
    // A device without the mask's pass (`Renderer::has_mask`): plan section 15.5.
    let without = scene.clone().without_mask();
    assert!(!without.masked());
    assert_eq!(without.summary(), bare.summary());
    for t in (start.saturating_sub(200)..end + 200).step_by(20) {
        let t = OutMs::new(t);
        assert_eq!(without.frame_at(t), bare.frame_at(t), "{t:?}");
    }
    // A scene with no shape frame is left as it is.
    assert_eq!(bare.clone().without_mask(), bare);
}

#[test]
fn the_progress_bar_and_the_watermark_are_drawn_over_a_shape_frame_as_on_any_frame() {
    let (case, scene, (start, _)) = shape_scene();
    let at = OutMs::new(start + SHAPE_IN_MS + 500);
    let barred = scene.clone().with_look(BAR).frame_at(at).cmds;
    assert!(in_shape(&barred, at.get()).is_some());
    let (parts, first) = progress_bar(&barred, 1.0);
    assert_eq!((parts.len(), first + parts.len()), (2, barred.len()));
    // The watermark's commands close the list, as they close the plain frame's.
    let marked = scenes::build_with(&case, 1080, true).frame_at(at).cmds;
    let plain = scenes::build_with(&look::switched_off(&case), 1080, true)
        .frame_at(at)
        .cmds;
    assert!(in_shape(&marked, at.get()).is_some());
    assert_eq!(marked[2..], plain[1..]);
    assert!(
        marked.len() > scene.frame_at(at).cmds.len(),
        "the watermark is drawn"
    );
}

/// The opening reveal plays whole first: a shape frame the cuts bring inside
/// it starts where the reveal ends, so no frame holds both.
#[test]
fn a_shape_frame_that_would_start_inside_the_opening_reveal_starts_at_its_end() {
    use offcut_types::Segment;
    let input = look::LookInput {
        anchors: (0, 7),
        ..look::SHAPE_FRAME
    };
    let case = look::look_case(&input, StyleId::Clean);
    // The first 300 ms cut: the first word plays at 200 ms, inside the reveal.
    let map = TimeMap::from_segments(vec![Segment::Source {
        src: Span::new(TimeMs::new(300), TimeMs::new(case.length)).unwrap(),
    }])
    .unwrap();
    let span = case.plan.items()[0].span;
    let start = map.to_out(span.start).unwrap().get();
    assert!(start < REVEAL_MS, "{start}");
    let reveal = Look {
        progress_bar: false,
        reveal: true,
        glass: false,
    };
    let plain = look::build_on(&case, &map, 1080, false);
    let opened = plain.clone().with_reveal(reveal, true);
    let bare = look::build_on(&look::switched_off(&case), &map, 1080, false);
    let bare_opened = bare.clone().with_reveal(reveal, true);
    assert!(opened.reveals() && opened.masked());
    // Without the reveal the shape is in from its first word.
    assert!(in_shape(&plain.frame_at(OutMs::new(start + 50)).cmds, start + 50).is_some());
    // With it: the reveal's frames as without the shape, then the shape from the full picture.
    for t in 0..=REVEAL_MS {
        let t = OutMs::new(t);
        assert_eq!(opened.frame_at(t), bare_opened.frame_at(t), "{t:?}");
    }
    let Some((_, _, first, _)) = in_shape(&opened.frame_at(OutMs::new(REVEAL_MS + 1)).cmds, 0)
    else {
        panic!("the shape starts after the reveal");
    };
    assert!(first.w > 1_060.0, "{first:?}");
    let at = REVEAL_MS + SHAPE_IN_MS;
    let Some((_, _, dst, _)) = in_shape(&opened.frame_at(OutMs::new(at)).cmds, at) else {
        panic!("the shape at rest");
    };
    assert_eq!(dst, shape_frame::placed(1.0, (1080.0, 1920.0)));
}

/// On a smaller canvas (the preview's) the square and its mask are that
/// canvas' own: whole pixels, inside it.
#[test]
fn a_shape_frame_on_a_preview_canvas_is_placed_in_that_canvas_pixels() {
    let (case, _, (start, _)) = shape_scene();
    let scene = scenes::build(&case, 540);
    let at = start + SHAPE_IN_MS + 100;
    let Some((_, _, dst, mask)) = in_shape(&scene.frame_at(OutMs::new(at)).cmds, at) else {
        panic!("the shape at rest");
    };
    assert_eq!(dst, shape_frame::placed(1.0, (540.0, 960.0)));
    assert_eq!((dst.x, dst.y, dst.w, dst.h), (38.0, 152.0, 464.0, 464.0));
    assert_eq!(
        mask,
        shape_frame::mask(offcut_types::ShapeId::Circle, dst, 1.0)
    );
}

/// P323's snapshot: the fill and the video with its mask, half way in, at
/// rest, and half way out; and the rounded square at rest.
#[test]
fn the_snapshot_of_the_shape_frame() {
    let (case, scene, (start, end)) = shape_scene();
    let rounded = look::LookInput {
        params: || offcut_types::ItemParams::ShapeFrame {
            shape: offcut_types::ShapeId::Rounded,
        },
        ..look::SHAPE_FRAME
    };
    let square = scenes::build(&look::look_case(&rounded, StyleId::Clean), 1080);
    assert_eq!(case.plan.items()[0].span, {
        let other = look::look_case(&rounded, StyleId::Clean);
        other.plan.items()[0].span
    });
    let instants = [
        ("going_in", start + SHAPE_IN_MS / 2, &scene),
        ("rest", start + SHAPE_IN_MS + 300, &scene),
        ("going_out", end - SHAPE_IN_MS / 2, &scene),
        ("rounded_rest", start + SHAPE_IN_MS + 300, &square),
    ];
    let drawn: Vec<(&str, u32, Vec<DrawCmd>)> = instants
        .iter()
        .map(|(name, t, scene)| {
            let cmds = scene.frame_at(OutMs::new(*t)).cmds;
            assert!(in_shape(&cmds, *t).is_some(), "{name}");
            (*name, *t, cmds[..2].to_vec())
        })
        .collect();
    insta::assert_json_snapshot!("shape_frame", drawn);
}

// --- P324 (D-684): the transition. A shape in the accent colour grows to cover
// the canvas over 180 ms, covers it for 40 ms about its word's start, and
// leaves over 180 ms: one filled path, over everything but the watermark, and
// nothing else of the frame changes. Never while the plan's hook is shown.

use offcut_scene::events::transition::{WIPE_HOLD_MS, WIPE_IN_MS, WIPE_OUT_MS};

/// The transition's case, its scene, and the program time its word starts.
fn wipe_scene() -> (scenes::Case, Scene, u32) {
    let case = look::look_case(&look::TRANSITION, StyleId::Clean);
    let at = case.plan.items()[0].span.start.get();
    let scene = scenes::build(&case, 1080);
    (case, scene, at)
}

/// The whole canvas `scale` output pixels a logical pixel, as a wipe's path.
fn whole_canvas(scale: f32) -> Vec<PathEl> {
    let (w, h) = (1080.0 * scale, 1920.0 * scale);
    vec![
        PathEl::MoveTo(0.0, 0.0),
        PathEl::LineTo(w, 0.0),
        PathEl::LineTo(w, h),
        PathEl::LineTo(0.0, h),
        PathEl::Close,
    ]
}

/// The wipe of a frame: the path of its one fill in the accent colour that
/// `bare` (the same frame without the item) lacks, and where it is.
fn wipe_of(cmds: &[DrawCmd], bare: &[DrawCmd], t: u32) -> Option<(usize, Vec<PathEl>)> {
    if cmds.len() == bare.len() {
        assert_eq!(cmds, bare, "{t}");
        return None;
    }
    assert_eq!(cmds.len(), bare.len() + 1, "{t}: one command more");
    let at = (0..bare.len())
        .find(|i| cmds[*i] != bare[*i])
        .unwrap_or(bare.len());
    assert_eq!(cmds[..at], bare[..at], "{t}");
    assert_eq!(
        cmds[at + 1..],
        bare[at..],
        "{t}: the rest of the frame is unchanged"
    );
    let DrawCmd::FillPath { path, color } = &cmds[at] else {
        panic!("{t}: a filled path: {:?}", cmds[at]);
    };
    assert_eq!(*color, Theme::default_for(StyleId::Clean).accent, "{t}");
    Some((at, path.clone()))
}

#[test]
fn a_transition_covers_the_canvas_at_its_word_s_start_and_is_gone_220_ms_later() {
    let (case, scene, at) = wipe_scene();
    let bare = scenes::build(&look::switched_off(&case), 1080);
    assert_eq!((WIPE_IN_MS, WIPE_HOLD_MS, WIPE_OUT_MS), (180, 40, 180));
    let frame = |scene: &Scene, t: u32| scene.frame_at(OutMs::new(t)).cmds;
    // At its word's start, and for 20 ms each side, the whole canvas is covered; the
    // wipe is the frame's last command (no watermark here).
    for t in at - WIPE_HOLD_MS / 2..=at + WIPE_HOLD_MS / 2 {
        let (cmds, plain) = (frame(&scene, t), frame(&bare, t));
        let (index, path) = wipe_of(&cmds, &plain, t).expect("the wipe");
        assert_eq!(path, whole_canvas(1.0), "{t}");
        assert_eq!(index, cmds.len() - 1, "{t}");
    }
    // 220 ms after, and 220 ms before, nothing is drawn; nor anywhere else in the clip.
    let (from, until) = (
        at - WIPE_HOLD_MS / 2 - WIPE_IN_MS,
        at + WIPE_HOLD_MS / 2 + WIPE_OUT_MS,
    );
    assert_eq!((from, until), (at - 200, at + 200));
    for t in [at - 220, from, until, at + 220] {
        assert_eq!(frame(&scene, t), frame(&bare, t), "{t}");
    }
    for t in (0..case.length)
        .step_by(100)
        .filter(|t| *t <= from || *t >= until)
    {
        assert_eq!(frame(&scene, t), frame(&bare, t), "{t}");
    }
    // Every millisecond between: one path more than the frame without it, and no layer.
    let mut drawn = 0;
    for t in from + 1..until {
        let (cmds, plain) = (frame(&scene, t), frame(&bare, t));
        let (_, path) = wipe_of(&cmds, &plain, t).expect("the wipe");
        assert!(matches!(path.last(), Some(PathEl::Close)), "{t}");
        let layers = |cmds: &[DrawCmd]| {
            let layer = |c: &&DrawCmd| matches!(c, DrawCmd::PushLayer { .. });
            cmds.iter().filter(layer).count()
        };
        assert_eq!(layers(&cmds), layers(&plain), "{t}");
        assert!(matches!(cmds[0], DrawCmd::Video { mask: None, .. }), "{t}");
        drawn += 1;
    }
    assert_eq!(drawn, 399);
    assert_eq!(
        scene.summary().visual_moments,
        bare.summary().visual_moments + 1
    );
}

#[test]
fn a_transition_is_over_the_progress_bar_and_under_the_watermark() {
    let (case, _, at) = wipe_scene();
    let off = look::switched_off(&case);
    let at = OutMs::new(at);
    // With the bar and the watermark: the wipe comes after the bar's two parts, and
    // the watermark's commands close the list.
    let marked = scenes::build_with(&case, 1080, true).with_look(BAR);
    let plain = scenes::build_with(&off, 1080, true).with_look(BAR);
    let unmarked = scenes::build_with(&off, 1080, false).with_look(BAR);
    let (cmds, bare) = (marked.frame_at(at).cmds, plain.frame_at(at).cmds);
    let (index, path) = wipe_of(&cmds, &bare, at.get()).expect("the wipe");
    assert_eq!(path, whole_canvas(1.0));
    let (parts, first) = progress_bar(&cmds, 1.0);
    assert_eq!(parts.len(), 2);
    assert_eq!(index, first + parts.len(), "right after the bar");
    let before_mark = unmarked.frame_at(at).cmds.len();
    assert_eq!(
        index, before_mark,
        "the watermark's commands follow the wipe"
    );
    assert!(cmds.len() > index + 1, "the watermark is drawn");
}

#[test]
fn a_transition_on_a_preview_canvas_covers_that_canvas() {
    let (case, _, at) = wipe_scene();
    let scene = scenes::build(&case, 540);
    let bare = scenes::build(&look::switched_off(&case), 540);
    let t = OutMs::new(at);
    let (cmds, plain) = (scene.frame_at(t).cmds, bare.frame_at(t).cmds);
    let (_, path) = wipe_of(&cmds, &plain, at).expect("the wipe");
    assert_eq!(path, whole_canvas(0.5));
}

/// A wipe that would start while the plan's hook is shown (the program's
/// first 2 s) is not drawn at any instant; one that starts at the hook's end
/// or after is.
#[test]
fn a_transition_is_never_drawn_before_the_hook_s_end() {
    use offcut_scene::events::hook_title::HOOK_DUR_MS;
    let words = look::look_case(&look::TRANSITION, StyleId::Clean)
        .transcript
        .words;
    let starts: Vec<u32> = words.iter().map(|word| word.start_ms.get()).collect();
    let early = |start: &&u32| **start > 300 && **start < HOOK_DUR_MS + 200;
    let early = starts
        .iter()
        .rposition(|s| early(&s))
        .expect("a word in the hook");
    let late = starts
        .iter()
        .position(|start| *start >= HOOK_DUR_MS + 200)
        .expect("a word after the hook");
    for (word, drawn) in [(early, false), (late, true)] {
        let case = look::hooked_case(&look::TRANSITION, "How I plan a week", word as u32);
        let wipe = case
            .plan
            .items()
            .iter()
            .find(|item| item.kind == EventKind::Transition)
            .expect("the transition is kept");
        let at = wipe.span.start.get();
        assert_eq!(at, starts[word]);
        let scene = scenes::build(&case, 1080);
        // The same short with the transition switched off: its hook and nothing else.
        let mut edit = case.edit.clone();
        edit.event_overrides.insert(wipe.id, false);
        let off = scenes::Case {
            name: case.name.clone(),
            transcript: case.transcript.clone(),
            plan: case.plan.clone(),
            edit,
            length: case.length,
        };
        let bare = scenes::build(&off, 1080);
        let differs = |t: u32| scene.frame_at(OutMs::new(t)) != bare.frame_at(OutMs::new(t));
        let frames = (0..case.length).filter(|t| differs(*t)).count();
        if drawn {
            // Its 399 ms, about its word's start; the canvas covered at that start.
            assert_eq!(frames, 399, "word {word} at {at}");
            assert!(differs(at) && !differs(at - 200) && !differs(at + 200));
            let cmds = scene.frame_at(OutMs::new(at)).cmds;
            let plain = bare.frame_at(OutMs::new(at)).cmds;
            let (_, path) = wipe_of(&cmds, &plain, at).expect("the wipe");
            assert_eq!(path, whole_canvas(1.0));
        } else {
            assert_eq!(frames, 0, "word {word} at {at}: a wipe inside the hook");
        }
    }
}

/// A wipe whose word the cuts removed is not laid out: nothing is drawn or counted.
#[test]
fn a_transition_whose_word_is_cut_is_not_drawn_or_counted() {
    use offcut_types::Segment;
    let (case, _, at) = wipe_scene();
    // The second sentence's first word is cut, with 300 ms each side of its start.
    let map = TimeMap::from_segments(vec![
        Segment::Source {
            src: Span::new(TimeMs::new(0), TimeMs::new(at - 300)).unwrap(),
        },
        Segment::Source {
            src: Span::new(TimeMs::new(at + 300), TimeMs::new(case.length)).unwrap(),
        },
    ])
    .unwrap();
    assert_eq!(map.to_out(TimeMs::new(at)), None);
    let scene = look::build_on(&case, &map, 1080, false);
    let bare = look::build_on(&look::switched_off(&case), &map, 1080, false);
    assert_eq!(scene.summary(), bare.summary());
    for t in (0..map.out_duration().get()).step_by(20) {
        let t = OutMs::new(t);
        assert_eq!(scene.frame_at(t), bare.frame_at(t), "{t:?}");
    }
}

/// P324's snapshot: the wipe's path coming in, covering, and leaving, for the
/// circle and for the diagonal.
#[test]
fn the_snapshot_of_the_transition() {
    let (case, scene, at) = wipe_scene();
    let diagonal = look::LookInput {
        params: || offcut_types::ItemParams::Transition {
            at: WordIdx::new(9),
            kind: offcut_types::TransitionId::DiagonalWipe,
        },
        ..look::TRANSITION
    };
    let swept = scenes::build(&look::look_case(&diagonal, StyleId::Clean), 1080);
    let bare = scenes::build(&look::switched_off(&case), 1080);
    let instants = [
        ("circle_in", at - 110, &scene),
        ("circle_held", at, &scene),
        ("circle_out", at + 110, &scene),
        ("diagonal_in", at - 110, &swept),
        ("diagonal_held", at, &swept),
        ("diagonal_out", at + 110, &swept),
    ];
    let drawn: Vec<(&str, u32, Vec<PathEl>)> = instants
        .iter()
        .map(|(name, t, scene)| {
            let cmds = scene.frame_at(OutMs::new(*t)).cmds;
            let plain = bare.frame_at(OutMs::new(*t)).cmds;
            let (_, path) = wipe_of(&cmds, &plain, *t).unwrap_or_else(|| panic!("{name}"));
            (*name, *t, path)
        })
        .collect();
    insta::assert_json_snapshot!("transition", drawn);
}

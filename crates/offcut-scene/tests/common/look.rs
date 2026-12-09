//! V6.6b (Prompt 298 on): a kind of the look as a scene input. Written
//! sentences, timed as `scenes.rs` times them, with a model's plan of
//! catalog 4 holding one item of the kind, validated as the worker validates
//! (`admit`, then `validate` under catalog 4's config). `staged_look.rs`,
//! the look's snapshots and `offcut-render`'s goldens draw these cases, so
//! they show one look. Needs `scenes.rs` as the module `scenes`.

use std::collections::BTreeMap;

use offcut_plan::validate_look::{admit, quotes_as_edited, wipes_kept};
use offcut_plan::validate_moment::{anchors_mended, moments_kept};
use offcut_plan::validate_shape::frames_kept;
use offcut_plan::{CATALOG_LOOK, PlanConfig, validate};
use offcut_types::{
    EditPlan, EventId, EventKind, ItemParams, Label, ListPoint, NumberForm, PlanItem, PlanSource,
    QuantityRef, StyleId, WordIdx, WordRange,
};
// P310: the big emoji's params.
use offcut_types::{EmojiId, EmojiPlace};

use crate::scenes::{Case, written};

/// A kind's sentences and its one item: the words it is anchored to and its
/// params, as a model writes them.
pub struct LookInput {
    pub kind: EventKind,
    pub name: &'static str,
    pub sentences: &'static [&'static str],
    pub anchors: (u32, u32),
    pub params: fn() -> ItemParams,
    /// How long the kind's card stays after the item's last word.
    pub hold_ms: u32,
}

/// The sentence after each: room for the "after" instant, and no item.
const TAIL: &str = "Thanks for watching, and see you next week.";

fn label(text: &str) -> Label {
    Label::new(text.to_owned())
}

fn point(at: u32, text: &str) -> ListPoint {
    ListPoint {
        at: WordIdx::new(at),
        label: label(text),
    }
}

/// "3 reasons": a header and three rows, each at the word that starts it
/// ("First,", "Second,", "Third,"). It fits the event zone.
pub const LIST_BUILDER: LookInput = LookInput {
    kind: EventKind::ListBuilder,
    name: "list_builder",
    sentences: &[
        "Here are 3 reasons to ship.",
        "First, it is fast.",
        "Second, it is cheap.",
        "Third, it is simple.",
        TAIL,
    ],
    anchors: (0, 18),
    params: || ItemParams::ListBuilder {
        header: Some(label("3 reasons")),
        items: vec![
            point(6, "It is fast"),
            point(10, "It is cheap"),
            point(14, "It is simple"),
        ],
    },
    hold_ms: 1_500,
};

/// Six rows and a header: a card taller than the event zone.
pub const LIST_BUILDER_SIX: LookInput = LookInput {
    kind: EventKind::ListBuilder,
    name: "list_builder_six",
    sentences: &[
        "Here are 6 steps to a short.",
        "Write. Record. Cut. Caption. Post. Rest.",
        TAIL,
    ],
    anchors: (0, 13),
    params: || ItemParams::ListBuilder {
        header: Some(label("6 steps")),
        items: vec![
            point(7, "Write"),
            point(8, "Record"),
            point(9, "Cut"),
            point(10, "Caption"),
            point(11, "Post"),
            point(12, "Rest"),
        ],
    },
    hold_ms: 1_500,
};

fn words(start: u32, end: u32) -> WordRange {
    WordRange {
        start: WordIdx::new(start),
        end: WordIdx::new(end),
    }
}

/// "3,000 hours" counting up, "editing by hand" under it.
pub const NUMBER_MOMENT: LookInput = LookInput {
    kind: EventKind::NumberMoment,
    name: "number_moment",
    sentences: &["I spent 3000 hours editing by hand.", TAIL],
    anchors: (2, 4),
    params: || ItemParams::NumberMoment {
        value: QuantityRef { words: words(2, 4) },
        form: NumberForm::Count,
        label: Some(label("editing by hand")),
    },
    hold_ms: 1_200,
};

/// "72%" as a bar, "of viewers stay" over it.
pub const NUMBER_MOMENT_BAR: LookInput = LookInput {
    kind: EventKind::NumberMoment,
    name: "number_moment_bar",
    sentences: &["About 72 percent of viewers stay to the end.", TAIL],
    anchors: (1, 3),
    params: || ItemParams::NumberMoment {
        value: QuantityRef { words: words(1, 3) },
        form: NumberForm::Bar,
        label: Some(label("of viewers stay")),
    },
    hold_ms: 1_200,
};

/// "The work only pays when you keep showing up": the second sentence,
/// words 5 to 14, quoted as it was said.
pub const QUOTE_CARD: LookInput = LookInput {
    kind: EventKind::QuoteCard,
    name: "quote_card",
    sentences: &[
        "Most people quit too early.",
        "The work only pays when you keep showing up.",
        TAIL,
    ],
    anchors: (5, 14),
    params: || ItemParams::QuoteCard {
        quote: words(5, 14),
    },
    hold_ms: 1_000,
};

/// "By hand" against "In a batch": 12 hours and 3 hours, the right side at
/// "3", bars in proportion.
pub const VERSUS: LookInput = LookInput {
    kind: EventKind::Versus,
    name: "versus",
    sentences: &[
        "Editing by hand took 12 hours.",
        "A batch takes 3 hours.",
        TAIL,
    ],
    anchors: (0, 11),
    params: || ItemParams::Versus {
        left: label("By hand"),
        right: label("In a batch"),
        left_value: Some(QuantityRef { words: words(4, 6) }),
        right_value: Some(QuantityRef {
            words: words(9, 11),
        }),
    },
    hold_ms: 1_500,
};

/// P310 (D-679): a fire, big, at "fire" (word 8), in a sentence that goes on
/// for five more words: shown from "fire" to "day.". `hold_ms` is the
/// longest an emoji stays (`BIG_MAX_MS`), so the "after" instant is after it.
pub const BIG_EMOJI: LookInput = LookInput {
    kind: EventKind::Emoji,
    name: "big_emoji",
    sentences: &[
        "Most launches are quiet.",
        "This one was on fire from the very first day.",
        TAIL,
    ],
    anchors: (8, 9),
    params: || ItemParams::Emoji {
        word: WordIdx::new(8),
        emoji: EmojiId::Fire,
        place: EmojiPlace::Big,
    },
    hold_ms: 4_000,
};

/// P317 (D-666): "Batching" and what it means, over the second sentence
/// (words 6 to 16), as a model writes the term and the gloss.
pub const DEFINITION_CARD: LookInput = LookInput {
    kind: EventKind::DefinitionCard,
    name: "definition_card",
    sentences: &[
        "Here is one word to know.",
        "Batching means you do every edit of one kind at once.",
        TAIL,
    ],
    anchors: (6, 17),
    params: || ItemParams::DefinitionCard {
        term: label("Batching"),
        gloss: label("Doing every edit of one kind at once"),
    },
    hold_ms: 1_500,
};

/// P318 (D-666): three steps, each at the word that starts it ("Record,",
/// "cut,", "post.").
pub const STEP_TRACKER: LookInput = LookInput {
    kind: EventKind::StepTracker,
    name: "step_tracker",
    sentences: &[
        "Here is how I make a short.",
        "Record it, cut it, post it.",
        TAIL,
    ],
    anchors: (7, 13),
    params: || ItemParams::StepTracker {
        steps: vec![point(7, "Record"), point(9, "Cut"), point(11, "Post")],
    },
    hold_ms: 1_500,
};

/// P319 (D-666): three points of a year, each at the word that starts it
/// ("In spring", "in summer", "in autumn").
pub const TIMELINE: LookInput = LookInput {
    kind: EventKind::Timeline,
    name: "timeline",
    sentences: &[
        "Here is my year so far.",
        "In spring I started, in summer I quit, and in autumn I came back.",
        TAIL,
    ],
    anchors: (6, 20),
    params: || ItemParams::Timeline {
        points: vec![
            point(6, "Spring: started"),
            point(10, "Summer: quit"),
            point(15, "Autumn: came back"),
        ],
    },
    hold_ms: 1_500,
};

/// P320 (D-666): three things checked before posting, each ticked at the
/// word that starts it ("The hook", "the captions", "the music").
pub const CHECKLIST: LookInput = LookInput {
    kind: EventKind::Checklist,
    name: "checklist",
    sentences: &[
        "Before I post, I check three things.",
        "The hook works, the captions are right, and the music is quiet.",
        TAIL,
    ],
    anchors: (7, 19),
    params: || ItemParams::Checklist {
        items: vec![
            point(7, "Hook works"),
            point(10, "Captions right"),
            point(15, "Music quiet"),
        ],
    },
    hold_ms: 1_500,
};

/// P316 (F-1, D-685): the speaker asks the viewer to follow; the end card
/// carries the request, anchored to the whole clip (its 20 words). Its card
/// is drawn over the hold that ends the map (`build_held`), so
/// `hold_ms` is the hold's own length.
pub const END_CARD: LookInput = LookInput {
    kind: EventKind::EndCard,
    name: "end_card",
    sentences: &[
        "Fix the word and move on.",
        "If this helped, follow for more.",
        TAIL,
    ],
    anchors: (0, 20),
    params: || ItemParams::EndCard {
        cta: label("Follow for more"),
    },
    hold_ms: 2_500,
};

/// P321e (D-712): the speaker's key line, "Nobody tells you this part." (words 11 to
/// 15), as a text moment: after a sentence that ends past 3 s, before one that runs
/// past 2.5 s; its key "Nobody", and "part." too. `hold_ms` is the moment's hold and
/// fade after its last word (`MOMENT_HOLD_MS` + `MOMENT_FADE_MS`).
pub const KINETIC_MOMENT: LookInput = LookInput {
    kind: EventKind::KineticMoment,
    name: "kinetic_moment",
    sentences: &[
        "I have made a short every day for a year now.",
        "Nobody tells you this part.",
        TAIL,
    ],
    anchors: (11, 16),
    params: || ItemParams::KineticMoment {
        key: WordIdx::new(11),
        also: Some(WordIdx::new(15)),
    },
    hold_ms: 560,
};

/// P323 (D-684): the speaker's aside, "Honestly, I almost quit twice in the first
/// year." (words 7 to 15), held in a circle. It draws nothing of its own, so it
/// has no hold: the picture is whole again by its last word's end.
pub const SHAPE_FRAME: LookInput = LookInput {
    kind: EventKind::ShapeFrame,
    name: "shape_frame",
    sentences: &[
        "I started this channel in my bedroom.",
        "Honestly, I almost quit twice in the first year.",
        TAIL,
    ],
    anchors: (7, 16),
    params: || ItemParams::ShapeFrame {
        shape: offcut_types::ShapeId::Circle,
    },
    hold_ms: 0,
};

/// P324 (D-684): the speaker moves on, "Now, the edit takes me ten minutes.": a circle
/// wipe on "Now," (word 9). A wipe has no hold: it is gone 200 ms after its word's start.
pub const TRANSITION: LookInput = LookInput {
    kind: EventKind::Transition,
    name: "transition",
    sentences: &[
        "That is how I plan a week of shorts.",
        "Now, the edit takes me ten minutes.",
        TAIL,
    ],
    anchors: (9, 10),
    params: || ItemParams::Transition {
        at: WordIdx::new(9),
        kind: offcut_types::TransitionId::CircleWipe,
    },
    hold_ms: 0,
};

/// The id of a look case's one item.
pub const LOOK_ID: u64 = 9_800;

/// `case` with a model's plan of catalog 4 holding `items`, validated
/// against its transcript and word edits. Items the validation drops are
/// not in the plan.
pub fn with_look_items(mut case: Case, items: Vec<PlanItem>) -> Case {
    let mut plan = EditPlan::empty_rules(CATALOG_LOOK);
    plan.source = PlanSource::Model {
        provider: "deepseek".to_owned(),
        model: "test".to_owned(),
    };
    plan.items = items;
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let edits = &case.edit.word_edits;
    let plan = admit(anchors_mended(plan, &case.transcript));
    let (valid, dropped) = validate(plan, &case.transcript, edits, &cfg).unwrap();
    assert_eq!(dropped, [], "{}: nothing of the plan is dropped", case.name);
    // As the worker does (`look_api.rs`): a quote's text from the edits themselves,
    // then the text moment's rule (P321c, D-711).
    let quoted = quotes_as_edited(valid, &case.transcript, edits);
    // P324 (D-684): between the two, the transition's rule.
    let (quoted, wiped) = wipes_kept(quoted);
    assert_eq!(
        wiped,
        [],
        "{}: no transition of the plan is dropped",
        case.name
    );
    // P327c (CP 3): then the shape frame's 2 s.
    let (quoted, short) = frames_kept(quoted);
    assert_eq!(
        short,
        [],
        "{}: no shape frame of the plan is too short",
        case.name
    );
    let (kept, refused) = moments_kept(quoted, &case.transcript);
    assert_eq!(
        refused,
        [],
        "{}: no moment of the plan is refused",
        case.name
    );
    case.plan = kept;
    case
}

/// P324: `input`'s case with the plan's hook as well: a `HookTitle` over the whole clip
/// (`extras.hook` its text), then the input's item pointed at the word `at` instead of
/// its own. Both are kept.
pub fn hooked_case(input: &LookInput, hook: &str, at: u32) -> Case {
    let mut case = written(
        input.name,
        input.sentences,
        Default::default(),
        |edit, _| {
            edit.style = StyleId::Clean;
        },
    );
    let words = u32::try_from(case.transcript.words.len()).unwrap();
    let range = |start: u32, end: u32| WordRange {
        start: WordIdx::new(start),
        end: WordIdx::new(end),
    };
    let ItemParams::Transition { kind, .. } = (input.params)() else {
        panic!("{}: a hooked case is a transition's", input.name);
    };
    let mut plan = EditPlan::empty_rules(CATALOG_LOOK);
    plan.source = PlanSource::Model {
        provider: "deepseek".to_owned(),
        model: "test".to_owned(),
    };
    plan.extras.hook = Some(label(hook));
    plan.items = vec![
        PlanItem {
            id: EventId::new(1),
            kind: EventKind::HookTitle,
            anchors: range(0, words),
            params: ItemParams::HookTitle { accent: 0 },
            confidence: None,
        },
        PlanItem {
            id: EventId::new(LOOK_ID),
            kind: input.kind,
            anchors: range(at, at + 1),
            params: ItemParams::Transition {
                at: WordIdx::new(at),
                kind,
            },
            confidence: None,
        },
    ];
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let edits = &case.edit.word_edits;
    let plan = admit(anchors_mended(plan, &case.transcript));
    let (valid, dropped) = validate(plan, &case.transcript, edits, &cfg).unwrap();
    assert_eq!(dropped, [], "{}: the hook and the item are kept", case.name);
    case.plan = valid;
    case
}

/// The case of `input` in `style`: it holds one item, of the input's kind.
pub fn look_case(input: &LookInput, style: StyleId) -> Case {
    look_case_edited(input, style, BTreeMap::new())
}

/// `look_case` with the person's word `edits`.
pub fn look_case_edited(
    input: &LookInput,
    style: StyleId,
    edits: BTreeMap<WordIdx, String>,
) -> Case {
    let case = written(input.name, input.sentences, edits, |edit, _| {
        edit.style = style;
    });
    let item = PlanItem {
        id: EventId::new(LOOK_ID),
        kind: input.kind,
        anchors: WordRange {
            start: WordIdx::new(input.anchors.0),
            end: WordIdx::new(input.anchors.1),
        },
        params: (input.params)(),
        confidence: None,
    };
    let case = with_look_items(case, vec![item]);
    let kinds: Vec<EventKind> = case.plan.items().iter().map(|item| item.kind).collect();
    assert_eq!(kinds, [input.kind], "{}", case.name);
    case
}

/// Three instants of a look case, in ms: before its card, while all of it
/// shows (300 ms after its last word), and after its fade.
pub fn instants(case: &Case, input: &LookInput) -> [u32; 3] {
    let span = case.plan.items()[0].span;
    let (start, end) = (span.start.get(), span.end.get());
    [start - 100, end + 300, end + input.hold_ms + 300]
}

/// V6.6b (P303): the look that asks for glass and nothing else.
pub const GLASS: offcut_types::Look = offcut_types::Look {
    progress_bar: false,
    reveal: false,
    glass: true,
};

/// `case` with its one item switched off: the frame without the card.
pub fn switched_off(case: &Case) -> Case {
    let mut edit = case.edit.clone();
    let items = case.plan.items();
    assert_eq!(items.len(), 1, "{}: one item", case.name);
    edit.event_overrides.insert(items[0].id, false);
    Case {
        name: case.name.clone(),
        transcript: case.transcript.clone(),
        plan: case.plan.clone(),
        edit,
        length: case.length,
    }
}

/// V6.6b (P316): the map the render worker makes when the plan keeps an end
/// card: the whole clip played, then its last frame held `END_CARD_DUR`.
pub fn held_map(case: &Case) -> offcut_types::TimeMap {
    use offcut_types::{DurMs, TimeMap};
    let played = TimeMap::identity(DurMs::new(case.length));
    offcut_plan::timemap::with_end_hold(&played, offcut_plan::config::END_CARD_DUR).unwrap()
}

/// `scenes::build_with` on `held_map`: the scene of a clip that ends on its end card.
pub fn build_held(case: &Case, width: u32, watermark: bool) -> offcut_scene::Scene {
    build_on(case, &held_map(case), width, watermark)
}

/// V6.6b (P321e): `scenes::build_with` on `map`: a clip the cuts shortened, or one
/// that ends in a hold.
pub fn build_on(
    case: &Case,
    map: &offcut_types::TimeMap,
    width: u32,
    watermark: bool,
) -> offcut_scene::Scene {
    use offcut_scene::{FontSet, SceneInput, Theme, build_scene};
    use offcut_types::{
        BitsPerSec, ClipInfo, DurMs, ExportProfile, Hz, Orientation, ProfileKind, Px, Rotation,
    };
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
            width: Px::new(width),
            height: Px::new(width * 16 / 9),
            watermark,
            video_bitrate: BitsPerSec::new(8_000_000),
            audio_bitrate: BitsPerSec::new(160_000),
        },
        time_map: map,
        theme: &Theme::default_for(case.edit.style),
        fonts: &FontSet::embedded(),
    })
    .unwrap()
}

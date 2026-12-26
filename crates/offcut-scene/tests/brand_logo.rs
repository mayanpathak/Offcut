//! V6.10 P540 (v6.10implementation D-1117 to D-1120, §7.4, §7.5): where the
//! person's logo stands and when it steps aside, one case for each row of
//! §7.4's table, on built scenes. The logo is asked of the scene alone: no
//! kind of card is named by the rule, only here. Since checkpoint 1 (D-1153)
//! it stands in the corner, above everything but a text moment. That it
//! still steps aside for whatever reaches it is proven where cards and
//! captions do stand: `LOW_BOX`, its place before that.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "common/all_kinds.rs"]
mod all_kinds;
#[allow(dead_code)]
#[path = "common/hook.rs"]
mod hook;
#[allow(dead_code)]
#[path = "common/labeled.rs"]
mod labeled;
#[allow(dead_code)]
#[path = "common/layers.rs"]
mod layers;
#[allow(dead_code)]
#[path = "common/look.rs"]
mod look;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use std::collections::BTreeMap;

use offcut_scene::brand::logo::{
    Corner, LOGO_FADE_MS, LOGO_GAP, LOGO_KEY, LOGO_MIN_SHOWN_MS, LOGO_STEP_MS, Placed, place,
    place_in,
};
use offcut_scene::layers::SceneLayers;
use offcut_scene::reveal::REVEAL_MS;
use offcut_scene::zone_panel::extent;
use offcut_scene::{DrawCmd, FontSet, Rect, Scene, SceneInput, Theme, build_scene_framed};
use offcut_types::{
    BitsPerSec, BrollFit, CaptionPlacement, ClipInfo, DurMs, ExportProfile, FaceZone, FrameKey,
    FrameLayout, FramePath, Hz, ItemParams, Look, Orientation, OutMs, ProfileKind, Px, Rotation,
    StyleId, TimeMap, TimeMs, TransitionId, WordIdx,
};

use look::{LookInput, build_held, look_case};
use scenes::{Case, build, written};

/// The two made-up logos of `fixtures/brand/`.
const WIDE: (u32, u32) = (200, 60);
const SQUARE: (u32, u32) = (72, 72);
/// A box right under the progress bar, where cards and high captions stand:
/// the wide logo's at the left and at the right before D-1153.
const LOW_BOX: [Rect; 2] = [low(60.0), low(700.0)];

const fn low(x: f32) -> Rect {
    Rect {
        x,
        y: 268.0,
        w: 260.0,
        h: 80.0,
    }
}

/// `r`, given in logical pixels, on a frame `width` wide.
fn on(r: Rect, width: u32) -> Rect {
    let k = width as f32 / 1080.0;
    Rect {
        x: r.x * k,
        y: r.y * k,
        w: r.w * k,
        h: r.h * k,
    }
}
/// The end of a span with the program's.
const END: u32 = u32::MAX;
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
const BAR: Look = Look {
    progress_bar: true,
    ..Look::none()
};

fn spans(placed: &Placed) -> Vec<(u32, u32)> {
    let ms = |(a, b): &(OutMs, OutMs)| (a.get(), b.get());
    placed.shown().iter().map(ms).collect()
}

/// The spans of the wide logo, which are the same in both corners.
fn shown(scene: &Scene) -> Vec<(u32, u32)> {
    let [left, right] =
        [Corner::TopLeft, Corner::TopRight].map(|corner| spans(&place(scene, WIDE, corner, None)));
    assert_eq!(left, right, "both corners");
    left
}

/// How much of the wide logo is there at `t`.
fn opacity(scene: &Scene, t: u32) -> f32 {
    match place(scene, WIDE, Corner::TopLeft, None).at(OutMs::new(t)) {
        Some(DrawCmd::Image { opacity, .. }) => opacity,
        Some(other) => panic!("{other:?}"),
        None => 0.0,
    }
}

fn cmds(scene: &Scene, t: u32) -> Vec<DrawCmd> {
    scene.frame_at(OutMs::new(t)).cmds
}

/// Whether two rectangles cross when `a` is `gap` wider on every side.
fn cross(a: Rect, b: Rect, gap: f32) -> bool {
    a.x - gap < b.x + b.w && a.x + a.w + gap > b.x && a.y - gap < b.y + b.h && a.y + a.h + gap > b.y
}

/// At every 20 ms: while a command that is not among `under` reaches the
/// logo's box, the logo is not there at all. How many frames that were.
fn never_over(scene: &Scene, logo: &Placed, under: impl Fn(&DrawCmd) -> bool) -> usize {
    let mut met = 0;
    for t in (0..scene.duration().get()).step_by(20) {
        let reached = cmds(scene, t)
            .iter()
            .filter(|cmd| !under(cmd))
            .filter_map(|cmd| extent(std::slice::from_ref(cmd)))
            .any(|r| cross(r, logo.rect(), 0.0));
        if reached {
            met += 1;
            assert_eq!(logo.at(OutMs::new(t)), None, "over something at {t}");
        }
    }
    met
}

fn talk(choose: impl FnOnce(&mut offcut_types::EditState)) -> Case {
    let said = [
        "I started this channel in my bedroom with one lamp and one borrowed phone.",
        "Nobody watched for a year and I still made one short every single day.",
    ];
    written("talk", &said, BTreeMap::new(), |edit, _| choose(edit))
}

/// A face low in a wide recording: its captions go above its eyes.
const LOW: FaceZone = FaceZone {
    eyes_y: 0.36,
    mouth_y: 0.75,
    height: 0.70,
};
/// A face lower still: the captions fit above it, and the cards above them.
const LOWER: FaceZone = FaceZone {
    eyes_y: 0.50,
    mouth_y: 0.78,
    height: 0.60,
};

/// `case` on a 1920 x 1080 recording whose one shot follows a face at `zone`.
fn followed(case: &Case, zone: FaceZone, map: &TimeMap) -> Scene {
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
        time_map: map,
        theme: &Theme::default_for(case.edit.style),
        fonts: &FontSet::embedded(),
    };
    let keys = vec![FrameKey {
        at: TimeMs::new(0),
        cx: 0.5,
        cut: true,
        layout: FrameLayout::Single,
        zone: Some(zone),
    }];
    build_scene_framed(input, &FramePath::from_stored(keys)).unwrap()
}

fn whole(case: &Case) -> TimeMap {
    TimeMap::identity(DurMs::new(case.length))
}

#[test]
fn it_stands_in_its_corner_in_its_own_shape_and_is_never_enlarged() {
    let scene = build(&talk(|_| ()), 1080);
    let rect = |size, corner| {
        let r = place(&scene, size, corner, None).rect();
        (r.x, r.y, r.w, r.h)
    };
    assert_eq!(rect(WIDE, Corner::TopLeft), (48.0, 48.0, 200.0, 60.0));
    assert_eq!(rect(WIDE, Corner::TopRight), (832.0, 48.0, 200.0, 60.0));
    assert_eq!(rect(SQUARE, Corner::TopRight), (960.0, 48.0, 72.0, 72.0));
    // Smaller than the box: as it is. Larger: into the box, its shape kept.
    assert_eq!(rect((40, 20), Corner::TopLeft), (48.0, 48.0, 40.0, 20.0));
    assert_eq!(rect((400, 80), Corner::TopLeft), (48.0, 48.0, 200.0, 40.0));
    assert_eq!(rect((72, 144), Corner::TopRight), (996.0, 48.0, 36.0, 72.0));
    // At half the width everything is half.
    let half = build(&talk(|_| ()), 540);
    let r = place(&half, WIDE, Corner::TopRight, None).rect();
    assert_eq!((r.x, r.y, r.w, r.h), (416.0, 24.0, 100.0, 30.0));
}

// The opening title, the blur-zoom at the start: it fades in when both have ended.
#[test]
fn it_comes_when_the_opening_title_and_the_soft_zoom_have_ended() {
    let titled = hook::with_hook(
        talk(|_| ()),
        "The one thing nobody tells you",
        0,
        Vec::new(),
    );
    let scene = build(&titled, 1080);
    let from = shown(&scene)[0].0;
    // The title is on screen up to there and not after.
    let bare = build(&talk(|_| ()), 1080);
    assert_ne!(cmds(&scene, from - 1), cmds(&bare, from - 1));
    assert_eq!(cmds(&scene, from), cmds(&bare, from));
    assert!(from > 1_000, "{from}");
    assert_eq!(opacity(&scene, from - 1), 0.0);
    assert_eq!(opacity(&scene, from + LOGO_FADE_MS / 2), 0.5);
    assert_eq!(opacity(&scene, from + LOGO_FADE_MS), 1.0);

    let look = Look {
        reveal: true,
        ..Look::none()
    };
    assert_eq!(shown(&bare.with_reveal(look, true)), [(REVEAL_MS, END)]);
}

// Captions at the bottom or in the middle: it stays, from the first frame to the last.
#[test]
fn captions_at_the_bottom_or_in_the_middle_leave_it_alone() {
    for place_at in [1.0, 0.5] {
        for style in STYLES {
            let case = talk(|edit| {
                edit.style = style;
                edit.caption_position = CaptionPlacement::new(place_at).unwrap();
            });
            let scene = build(&case, 1080);
            assert_eq!(shown(&scene), [(0, END)], "{style:?} at {place_at}");
        }
    }
    assert_eq!(opacity(&build(&talk(|_| ()), 1080), 0), 1.0);
}

// Captions at the top (AC-7): the highest place they have never reaches it, in any style, with
// their entrances, their glow and their marks; so it keeps its corner (D-1153).
#[test]
fn captions_at_the_top_never_reach_it() {
    let corners = [(Corner::TopLeft, 48.0), (Corner::TopRight, 960.0)];
    let mut highest = f32::MAX;
    for style in STYLES {
        let high = |edit: &mut offcut_types::EditState| {
            edit.style = style;
            edit.caption_position = CaptionPlacement::new(0.0).unwrap();
        };
        let marked = {
            let mut case = all_kinds::reference(style);
            high(&mut case.edit);
            case
        };
        // The opening title of the marked case has the frame first (D-1120).
        for (case, from) in [(talk(high), 0), (marked, 4_000)] {
            let scene = build(&case, 1080);
            assert_eq!(scene.caption_block().y, 250.0, "the highest there is");
            for t in (from..scene.duration().get()).step_by(20) {
                let texts = cmds(&scene, t);
                let tops = texts
                    .iter()
                    .filter(|cmd| !matches!(cmd, DrawCmd::Video { .. }))
                    .filter_map(|cmd| extent(std::slice::from_ref(cmd)))
                    .map(|r| r.y);
                highest = tops.fold(highest, f32::min);
            }
            for (corner, x) in corners {
                let logo = place(&scene, SQUARE, corner, None);
                assert_eq!((logo.rect().x, logo.rect().y), (x, 48.0), "{style:?}");
                assert_eq!(logo.shown().last().map(|s| s.1.get()), Some(END));
                assert_eq!(logo.shown().len(), 1, "{style:?}: never away again");
            }
        }
    }
    // The box ends at 120, and 12 are kept free under it.
    println!("the highest thing drawn is at {highest}");
    assert!(highest > 120.0 + LOGO_GAP, "{highest}");
}

// Captions that move above the eyes for a while: what stands there steps aside while they reach
// it; the logo's corner is above them.
#[test]
fn captions_that_move_above_the_eyes_make_it_step_aside_while_they_reach_it() {
    let case = talk(|edit| edit.style = StyleId::Silk);
    let scene = followed(&case, LOW, &whole(&case));
    assert!(scene.caption_block().y > 1_000.0);
    let low = place_in(&scene, LOW_BOX[0], None);
    let met = never_over(&scene, &low, |_| false);
    assert!(met > 10, "the captions reach it: {met}");
    // Only for a while: it is there before and after.
    let there = spans(&low);
    assert!(there.len() > 1, "{there:?}");
    assert_eq!((there[0].0, there[there.len() - 1].1), (0, END));
    assert_eq!(shown(&scene), [(0, END)]);
}

// A card that reaches its box: gone before it, back after. No card reaches the logo's corner.
#[test]
fn a_card_that_reaches_it_makes_it_fade_out_before_and_back_after() {
    let mut reached = 0;
    for input in CARDS {
        let case = look_case(&input, StyleId::Clean);
        let scene = followed(&case, LOWER, &whole(&case));
        for rect in LOW_BOX {
            let low = place_in(&scene, rect, None);
            let met = never_over(&scene, &low, |_| false);
            if met == 0 {
                assert_eq!(spans(&low), [(0, END)], "{}", input.name);
                continue;
            }
            reached += 1;
            // Back after it, for as long as the short goes on.
            let there = spans(&low);
            assert_eq!(there.last().map(|s| s.1), Some(END), "{}", input.name);
            assert!(there[there.len() - 1].0 > 0, "{}", input.name);
        }
        assert_eq!(shown(&scene), [(0, END)], "{}", input.name);
    }
    // Seven of the nine, in both boxes.
    assert_eq!(reached, 14);
}

const CARDS: [LookInput; 9] = [
    look::LIST_BUILDER,
    look::LIST_BUILDER_SIX,
    look::NUMBER_MOMENT,
    look::QUOTE_CARD,
    look::VERSUS,
    look::DEFINITION_CARD,
    look::STEP_TRACKER,
    look::TIMELINE,
    look::CHECKLIST,
];

// A text moment: always gone, wherever its words are.
#[test]
fn a_text_moment_always_hides_it() {
    let case = look_case(&look::KINETIC_MOMENT, StyleId::Clean);
    let scene = build(&case, 1080);
    let whole = |cmd: &DrawCmd| matches!(cmd, DrawCmd::FillRect { rect, .. } if rect.w == 1080.0 && rect.h == 1920.0);
    let dimmed: Vec<u32> = (0..scene.duration().get())
        .step_by(10)
        .filter(|t| cmds(&scene, *t).iter().any(whole))
        .collect();
    let (first, last) = (dimmed[0], *dimmed.last().unwrap());
    let two = shown(&scene);
    assert_eq!(two.len(), 2);
    assert!(
        two[0].1 <= first && two[1].0 > last,
        "{two:?} {first} {last}"
    );
    assert!(two[0].1 + 2 * LOGO_STEP_MS > first && two[1].0 < last + 2 * LOGO_STEP_MS);
    assert_eq!(opacity(&scene, first), 0.0);
    assert_eq!(opacity(&scene, two[0].1 - LOGO_FADE_MS / 2), 0.5);
}

// A wipe, growing, holding or leaving: it stays, over it.
#[test]
fn a_wipe_never_hides_it_whatever_its_shape_and_the_width() {
    for kind in TransitionId::ALL {
        for width in [540, 1080] {
            let mut input = look::TRANSITION;
            input.params = match kind {
                TransitionId::CircleWipe => || wipe(TransitionId::CircleWipe),
                TransitionId::DiagonalWipe => || wipe(TransitionId::DiagonalWipe),
                TransitionId::SlideWipe => || wipe(TransitionId::SlideWipe),
                TransitionId::BlindsWipe => || wipe(TransitionId::BlindsWipe),
                TransitionId::ShutterWipe => || wipe(TransitionId::ShutterWipe),
            };
            let case = look_case(&input, StyleId::Clean);
            let scene = build(&case, width);
            let logo = place(&scene, WIDE, Corner::TopLeft, None);
            assert_eq!(spans(&logo), [(0, END)], "{kind:?} at {width}");
            // It was looked at in the wipe: in all its states the paint is on it.
            let at = case.plan.items()[0].span.start.get();
            let mut over = 0;
            for t in at.saturating_sub(300)..at + 300 {
                let still = place(&scene, WIDE, Corner::TopLeft, Some(OutMs::new(t)));
                assert_eq!(spans(&still), [(0, END)], "{kind:?} at {width}, {t}");
                over += u32::from(cmds(&scene, t).iter().skip(1).any(|cmd| {
                    matches!(cmd, DrawCmd::FillPath { .. } | DrawCmd::FillRect { .. })
                        && extent(std::slice::from_ref(cmd))
                            .is_some_and(|r| cross(r, logo.rect(), 0.0))
                }));
            }
            assert!(over > 100, "{kind:?} at {width}: {over}");
        }
    }
}

fn wipe(kind: TransitionId) -> ItemParams {
    ItemParams::Transition {
        at: WordIdx::new(9),
        kind,
    }
}

// Zoom, drift, shape frame, split with its cover, shown whole; a B-roll.
#[test]
fn nothing_the_speakers_picture_does_moves_or_hides_it() {
    let case = talk(|_| ());
    for shot in layers::SHOTS {
        let scene = layers::scene(&case, shot);
        let logo = place(&scene, WIDE, Corner::TopRight, None);
        assert_eq!((logo.rect().x, logo.rect().y), (832.0, 48.0), "{shot}");
        assert_eq!(spans(&logo), [(0, END)], "{shot}");
        // A B-roll is drawn under the same frame's texts: the scene is not another.
        let rows = [layers::row((3, 7), (1920, 1080), BrollFit::Cover)];
        let over = SceneLayers::of(&scene, &case.transcript.words, &rows, true);
        assert_eq!(over.placed().len(), 1, "{shot}");
        assert_eq!(place(&scene, WIDE, Corner::TopRight, None), logo, "{shot}");
    }
    let framed = build(&look_case(&look::SHAPE_FRAME, StyleId::Clean), 1080);
    assert_eq!(shown(&framed), [(0, END)]);
    let masked = |t: &u32| {
        cmds(&framed, *t)
            .iter()
            .any(|c| matches!(c, DrawCmd::Video { mask: Some(_), .. }))
    };
    assert!(
        (0..framed.duration().get())
            .step_by(50)
            .filter(masked)
            .count()
            > 30
    );
}

// The end card and its held frame: over the dimmed picture, unless the card is there.
#[test]
fn it_stays_through_the_end_hold_unless_the_card_reaches_it() {
    let case = look_case(&look::END_CARD, StyleId::Clean);
    let from = case.length;
    let scene = build_held(&case, 1080, false);
    assert_eq!(shown(&scene), [(0, END)]);
    assert!(cmds(&scene, from + 1_000).iter().any(|cmd| matches!(
        cmd,
        DrawCmd::FillRect { rect, .. } if rect.w == 1080.0 && rect.h == 1920.0
    )));
    // Where a card of two lines stands under captions at the top: gone while
    // the card is there. The logo's corner is above it.
    let mut asks = look::END_CARD;
    asks.sentences = &[
        "Fix the word and move on.",
        "If this helped, comment the word template for the whole list.",
        "Then go and record the next one while it is still warm.",
    ];
    asks.anchors = (0, 29);
    asks.params = || ItemParams::EndCard {
        cta: offcut_types::Label::new("Comment the word template".to_owned()),
    };
    let mut high = look_case(&asks, StyleId::Clean);
    high.edit.caption_position = CaptionPlacement::new(0.0).unwrap();
    let scene = build_held(&high, 1080, false);
    let under = Rect {
        x: 60.0,
        y: 1_404.0,
        w: 260.0,
        h: 96.0,
    };
    let logo = place_in(&scene, under, None);
    let dim = |cmd: &DrawCmd| matches!(cmd, DrawCmd::FillRect { rect, .. } if rect.h == 1920.0);
    let met = never_over(&scene, &logo, dim);
    assert!(met > 50, "the card reaches it: {met}");
    let there = spans(&logo);
    assert!(there.iter().all(|s| s.1 <= high.length), "{there:?}");
    assert_eq!(shown(&scene), [(0, END)]);
}

// The progress bar is far under it. What stands exactly `LOGO_GAP` under the bar is not hidden
// either: two edges that touch do not cross, at any width.
#[test]
fn the_progress_bar_does_not_hide_it_at_any_width() {
    let case = talk(|_| ());
    for width in [360, 540, 720, 1080] {
        let scene = build(&case, width).with_look(BAR);
        assert_eq!(shown(&scene), [(0, END)], "{width}");
        let k = width as f32 / 1080.0;
        let low = place_in(&scene, on(LOW_BOX[0], width), None);
        assert_eq!(spans(&low), [(0, END)], "{width}");
        let bar = cmds(&scene, 3_000)
            .iter()
            .filter(|cmd| matches!(cmd, DrawCmd::FillRect { .. }))
            .filter_map(|cmd| extent(std::slice::from_ref(cmd)))
            .find(|r| r.y < low.rect().y)
            .expect("the bar");
        assert!(
            (low.rect().y - (bar.y + bar.h) - LOGO_GAP * k).abs() < 0.01,
            "{width}"
        );
    }
}

// Two things a moment apart: it does not come back between them.
#[test]
fn it_does_not_come_back_for_less_than_a_second_and_a_half() {
    let mut any = 0;
    for input in CARDS {
        for (style, zone) in [(StyleId::Clean, LOWER), (StyleId::Silk, LOW)] {
            let case = look_case(&input, style);
            let scene = followed(&case, zone, &whole(&case));
            for (from, to) in spans(&place_in(&scene, LOW_BOX[0], None)) {
                let to = to.min(scene.duration().get());
                assert!(to - from >= LOGO_MIN_SHOWN_MS, "{from}..{to}");
                any += 1;
            }
        }
    }
    assert!(any > 18, "some shorts have more than one: {any}");
}

// A style card: as the frame it shows, whole or not there.
#[test]
fn a_still_asks_about_its_own_instant_only() {
    let case = look_case(&look::KINETIC_MOMENT, StyleId::Clean);
    let scene = build(&case, 1080);
    let still = |t: u32| place(&scene, WIDE, Corner::TopLeft, Some(OutMs::new(t)));
    let marks = &case.plan.items()[0].marks;
    assert_eq!(spans(&still(1_000)), [(0, END)]);
    assert_eq!(still(marks[3].get()).shown(), []);
    // The first word lands 50 ms after the short's own logo is gone: a still
    // just before it still has it, whole.
    let first = marks[0].get();
    let at = still(first - 20).at(OutMs::new(first - 20));
    assert!(
        matches!(at, Some(DrawCmd::Image { image: LOGO_KEY, opacity, .. }) if opacity == 1.0),
        "{at:?}"
    );
    // Under the opening title it is not there.
    let titled = hook::with_hook(
        talk(|_| ()),
        "The one thing nobody tells you",
        0,
        Vec::new(),
    );
    let scene = build(&titled, 1080);
    let still = place(&scene, WIDE, Corner::TopLeft, Some(OutMs::new(500)));
    assert_eq!(still.shown(), []);
}

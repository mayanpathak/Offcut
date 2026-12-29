//! V6.11 (v6.11implementation D-1200, D-1201, D-1210, §8; P599): the opening
//! title behind the person, from a grid of a drawn one: a head on shoulders.
//! It goes where part of it is hidden and all of it still reads, scaled and
//! moved as one block, without a panel, its shadow stronger; a close face, an
//! empty picture, a split and a title over other seconds leave it in front,
//! each with its reason, and the scene as it was. A cut before the title moves
//! the grid's moments with it. It takes no place where the layer shows
//! anything else. After its two seconds every frame is the frame it was.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[path = "common/boxes.rs"]
#[allow(dead_code)]
mod boxes;
#[path = "common/hook.rs"]
mod hook;
#[path = "common/scenes.rs"]
#[allow(dead_code)]
mod scenes;

use std::collections::BTreeMap;

use offcut_scene::events::hook_title::{HOOK_DUR_MS, HOOK_SHADOW_OPACITY};
use offcut_scene::events::title_behind::{
    BOTTOM_MOST, Grid, HIDDEN_LEAST, HIDDEN_MOST, NUMBER_MOST, SCALES, SHADOW_EDGE_EM,
    SHADOW_OPACITY, TOP_FIRST, WORD_MOST, WhyInFront,
};
use offcut_scene::{DrawCmd, FontSet, Rect, Scene, SceneInput, Theme, build_scene_framed};
use offcut_types::{
    BitsPerSec, ClipInfo, CropOffset, DurMs, EditState, EventId, EventKind, ExportProfile,
    FaceZone, FrameKey, FrameLayout, FramePath, Hz, ItemParams, Look, Orientation, OutMs, PlanItem,
    ProfileKind, Px, QuantityRef, Rotation, Segment, Span, StyleId, TimeMap, TimeMs, WordIdx,
    WordRange,
};

const SENTENCES: [&str; 2] = [
    "The first week felt brutal for everyone.",
    "Thanks for watching, and see you next week.",
];
const HOOK: (&str, u8) = ("The one thing nobody tells you", 3);
const SIDES: (u32, u32) = (27, 48);
/// The middles of eight equal parts of the title's time.
const MOMENTS: [u32; 8] = [125, 375, 625, 875, 1_125, 1_375, 1_625, 1_875];

/// The cells of a head whose hair begins at the row `top` of the short, `wide`
/// pixels wide, on shoulders.
fn person(top: f32, wide: f32) -> String {
    let inside = |x: f32, y: f32| {
        let ellipse = |cx: f32, cy: f32, rx: f32, ry: f32| {
            ((x - cx) / rx).powi(2) + ((y - cy) / ry).powi(2) <= 1.0
        };
        let high = wide * 1.35;
        ellipse(540.0, top + high / 2.0, wide / 2.0, high / 2.0)
            || ellipse(540.0, top + high * 2.1, wide * 1.3, high)
            || (y > top + high * 2.1 && (x - 540.0).abs() < wide * 1.3)
    };
    let mut cells = String::new();
    for row in 0..SIDES.1 {
        for column in 0..SIDES.0 {
            // Each cell of 40 x 40 pixels, by its 64 points.
            let hits = (0..64)
                .filter(|i| {
                    let x = (column * 40) as f32 + ((i % 8) as f32 + 0.5) * 5.0;
                    let y = (row * 40) as f32 + ((i / 8) as f32 + 0.5) * 5.0;
                    inside(x, y)
                })
                .count();
            cells.push_str(&format!("{:02x}", hits * 255 / 64));
        }
    }
    cells
}

fn grid_at(moments: &[u32], cells: &str) -> Grid {
    let at: Vec<(u32, &str)> = moments.iter().map(|at| (*at, cells)).collect();
    Grid::new(SIDES.0, SIDES.1, &at).unwrap()
}

/// Someone at a talking distance: the hair at row 620.
fn standing() -> Grid {
    grid_at(&MOMENTS, &person(620.0, 420.0))
}

fn clip(length: u32) -> ClipInfo {
    ClipInfo {
        duration: DurMs::new(length),
        display_width: Px::new(1080),
        display_height: Px::new(1920),
        rotation: Rotation::R0,
        orientation: Orientation::Portrait,
        is_vfr: false,
        video_codec_string: "avc1.640028".to_owned(),
        audio_codec_string: "mp4a.40.2".to_owned(),
        audio_sample_rate: Hz::new(48_000),
        audio_channels: 2,
    }
}

fn plain() -> scenes::Case {
    scenes::written("behind", &SENTENCES, BTreeMap::new(), |edit, _| {
        edit.style = StyleId::Clean;
    })
}

fn titled(more: Vec<PlanItem>) -> scenes::Case {
    hook::with_hook(plain(), HOOK.0, HOOK.1, more)
}

/// The scene of `case`, 1080 wide, by `map` and `path`.
fn build(case: &scenes::Case, map: &TimeMap, path: &FramePath) -> Scene {
    let input = SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip: &clip(case.length),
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
    build_scene_framed(input, path).unwrap()
}

fn whole(case: &scenes::Case) -> Scene {
    let map = TimeMap::identity(DurMs::new(case.length));
    build(case, &map, &FramePath::none())
}

fn played(start: u32, end: u32) -> Segment {
    Segment::Source {
        src: Span {
            start: TimeMs::new(start),
            end: TimeMs::new(end),
        },
    }
}

fn single(zone: FaceZone) -> FramePath {
    path(FrameLayout::Single, Some(zone))
}

fn path(layout: FrameLayout, zone: Option<FaceZone>) -> FramePath {
    FramePath::from_stored(vec![FrameKey {
        at: TimeMs::new(0),
        cx: 0.5,
        cut: true,
        layout,
        zone,
    }])
}

fn behind(scene: &Scene, length: u32, grid: &Grid) -> Result<Scene, WhyInFront> {
    scene.title_behind(grid, &clip(length), None)
}

/// The title's letters at rest: each run's text and its box.
fn letters(scene: &Scene) -> Vec<(String, Rect)> {
    let list = scene.frame_at(OutMs::new(1_000));
    let runs = list.cmds.iter().filter_map(|cmd| {
        let DrawCmd::GlyphRun { text, .. } = cmd else {
            return None;
        };
        Some((text.clone(), boxes::bounds(cmd).unwrap()))
    });
    // The shadow's runs come first.
    let all: Vec<_> = runs.collect();
    all[all.len() / 2..].to_vec()
}

fn shadow(scene: &Scene) -> f32 {
    let list = scene.frame_at(OutMs::new(1_000));
    list.cmds
        .iter()
        .find_map(|cmd| {
            let DrawCmd::PushLayer { opacity, .. } = cmd else {
                return None;
            };
            Some(*opacity)
        })
        .unwrap()
}

#[test]
fn it_stands_behind_the_head_as_one_block_without_a_panel_and_then_the_frames_are_as_before() {
    let case = titled(Vec::new());
    let look = Look::defaults(false);
    let front = whole(&case);
    let back = behind(&front, case.length, &standing()).unwrap();
    // As the session does it: the panel only for a title in front.
    let panelled = front.clone().with_hook_panel(look);
    let has_panel = |scene: &Scene| {
        let list = scene.frame_at(OutMs::new(1_000));
        list.cmds
            .iter()
            .any(|cmd| matches!(cmd, DrawCmd::FillRect { .. }))
    };
    assert!(has_panel(&panelled));
    let back_again = behind(&panelled, case.length, &standing()).unwrap();
    assert_eq!(back_again, back, "the panel is gone");
    assert_eq!(
        (shadow(&front), shadow(&back)),
        (HOOK_SHADOW_OPACITY, SHADOW_OPACITY)
    );

    // The same runs, all scaled by one of the four sizes about one point.
    let (was, now) = (letters(&front), letters(&back));
    assert_eq!(was.len(), now.len());
    let k = now[0].1.w / was[0].1.w;
    assert!(SCALES.iter().any(|scale| (scale - k).abs() < 1e-3), "{k}");
    for ((text, a), (same, b)) in was.iter().zip(&now) {
        assert_eq!(text, same);
        assert!((b.w - a.w * k).abs() < 0.1, "{text}");
        let apart = |a: &Rect, first: &Rect| (a.x - first.x, a.y + a.h - first.y - first.h);
        let (x, y) = apart(a, &was[0].1);
        let (to_x, to_y) = apart(b, &now[0].1);
        assert!(
            (to_x - x * k).abs() < 0.1 && (to_y - y * k).abs() < 0.1,
            "{text}"
        );
    }
    // It reaches the hair, and its first line stands free above it.
    let bottom = now.iter().map(|(_, r)| r.y + r.h).fold(0.0, f32::max);
    assert!(bottom > 640.0 && bottom < BOTTOM_MOST, "{bottom}");
    assert!(
        now[0].1.y >= TOP_FIRST - 40.0 && now[0].1.y < 620.0,
        "{:?}",
        now[0].1
    );

    for t in (0..HOOK_DUR_MS).step_by(20) {
        let within = back.behind_at(OutMs::new(t)).unwrap();
        assert_eq!(front.behind_at(OutMs::new(t)), None);
        for cmd in &back.frame_at(OutMs::new(t)).cmds {
            if let Some(drawn) = boxes::bounds(cmd) {
                assert!(boxes::inside(drawn, within), "{t}: {drawn:?} in {within:?}");
            }
        }
    }
    for t in (HOOK_DUR_MS..case.length).step_by(33) {
        assert_eq!(back.behind_at(OutMs::new(t)), None);
        assert_eq!(
            back.frame_at(OutMs::new(t)),
            front.frame_at(OutMs::new(t)),
            "{t}"
        );
    }
}

#[test]
fn what_leaves_it_in_front_says_why() {
    let case = titled(Vec::new());
    let scene = whole(&case);
    let why = |scene: &Scene, grid: &Grid| {
        let done = behind(scene, case.length, grid);
        done.map(|_| "behind").unwrap_err()
    };
    // A face as wide as the picture, from its top.
    let close = grid_at(&MOMENTS, &person(-60.0, 1_100.0));
    assert_eq!(why(&scene, &close), WhyInFront::TooClose);
    // Nobody there; and somebody whose hair begins under every place.
    let nobody = grid_at(&MOMENTS, &"00".repeat(27 * 48));
    assert_eq!(why(&scene, &nobody), WhyInFront::NoReach);
    let low = grid_at(&MOMENTS, &person(1_300.0, 300.0));
    assert_eq!(why(&scene, &low), WhyInFront::NoReach);
    // The title's time shows none of the grid's moments.
    let late = grid_at(&[2_400, 5_000], &person(620.0, 420.0));
    assert_eq!(why(&scene, &late), WhyInFront::OtherSeconds);
    // A wide recording shown whole.
    let mut wide = clip(case.length);
    (wide.display_width, wide.display_height) = (Px::new(1920), Px::new(1080));
    wide.orientation = Orientation::Landscape;
    let shown_whole = path(FrameLayout::Fit, None);
    let fit = scene.with_frame_path(&shown_whole, &wide, CropOffset::new(0.0).unwrap());
    let why = fit.title_behind(&standing(), &wide, None).map(|_| ());
    assert_eq!(why, Err(WhyInFront::OtherShot));
}

#[test]
fn without_a_title_the_scene_is_given_back_as_it_is() {
    let case = plain();
    let scene = whole(&case);
    let same = behind(&scene, case.length, &standing()).unwrap();
    assert_eq!(same, scene);
    assert_eq!(same.behind_at(OutMs::new(500)), None);
}

#[test]
fn a_cut_before_the_title_moves_the_moments_with_it() {
    let case = titled(Vec::new());
    let cut = 3_000;
    let later = TimeMap::from_segments(vec![played(cut, case.length)]).unwrap();
    let scene = build(&case, &later, &FramePath::none());
    let moments = MOMENTS.map(|at| at + cut);
    let moved = behind(
        &scene,
        case.length,
        &grid_at(&moments, &person(620.0, 420.0)),
    )
    .unwrap();
    // The very place it has in the short that begins there.
    let at_start = behind(&whole(&case), case.length, &standing()).unwrap();
    assert_eq!(letters(&moved), letters(&at_start));
    // The recording's first two seconds are not shown any more.
    let old = behind(&scene, case.length, &standing()).unwrap_err();
    assert_eq!(old, WhyInFront::OtherSeconds);

    // Of eight moments the four that are still there decide: before the cut
    // nobody was near, and it is left out.
    let nobody = "00".repeat(27 * 48);
    let someone = person(620.0, 420.0);
    let half: Vec<(u32, &str)> = MOMENTS
        .iter()
        .map(|at| (*at, nobody.as_str()))
        .chain(moments.iter().map(|at| (*at, someone.as_str())))
        .collect();
    let half = Grid::new(SIDES.0, SIDES.1, &half).unwrap();
    let decided = behind(&scene, case.length, &half).unwrap();
    assert_eq!(letters(&decided), letters(&moved));
}

#[test]
fn it_takes_no_place_where_the_layer_shows_something_else() {
    // A plan keeps 2.5 s between the title and a number; what is cut out
    // between them brings the number under the title.
    let words = |start: u32, end: u32| WordRange {
        start: WordIdx::new(start),
        end: WordIdx::new(end),
    };
    let number = PlanItem {
        id: EventId::new(41),
        kind: EventKind::NumberReveal,
        anchors: words(9, 11),
        params: ItemParams::NumberReveal {
            value: QuantityRef {
                words: words(9, 11),
            },
            label: None,
        },
        confidence: None,
    };
    let sentences = [SENTENCES[0], "I spent 3000 hours editing by hand."];
    let said = scenes::written("card", &sentences, BTreeMap::new(), |edit, _| {
        edit.style = StyleId::Clean;
    });
    let case = hook::with_hook(said, HOOK.0, HOOK.1, vec![number]);
    let items = case.plan.items();
    assert_eq!(items.len(), 2, "the title and the number");
    let at = items
        .iter()
        .find(|item| item.id == EventId::new(41))
        .unwrap();
    let at = at.span.start.get();
    let map = TimeMap::from_segments(vec![played(0, 1_200), played(at - 100, case.length)]);
    let scene = build(&case, &map.unwrap(), &FramePath::none());
    let title = HOOK.0.to_uppercase();
    let others = |scene: &Scene, t: u32| -> Vec<Rect> {
        let list = scene.frame_at(OutMs::new(t));
        let is_other = |cmd: &&DrawCmd| !matches!(cmd, DrawCmd::GlyphRun { text, .. } if title.contains(text.trim()));
        let cmds = list.cmds.iter().filter(is_other);
        cmds.filter_map(boxes::bounds).collect()
    };
    let last = others(&scene, HOOK_DUR_MS - 40);
    assert!(
        !last.is_empty(),
        "the case: the number comes before the title goes"
    );
    let touches = |a: Rect, b: &Rect| {
        a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
    };
    // A head for which the title alone would stand where the number is.
    let alone = titled(Vec::new());
    let at = |scene: &Scene| scene.behind_at(OutMs::new(1_000)).unwrap();
    let low = grid_at(&MOMENTS, &person(last[0].y, 420.0));
    let free = behind(&whole(&alone), alone.length, &low).unwrap();
    assert!(
        last.iter().any(|b| touches(at(&free), b)),
        "{:?} {last:?}",
        at(&free)
    );
    match behind(&scene, case.length, &low) {
        Ok(back) => {
            for t in (0..HOOK_DUR_MS).step_by(20) {
                let clear = others(&back, t).iter().all(|b| !touches(at(&back), b));
                assert!(clear, "{t}");
            }
        }
        Err(why) => assert_eq!(why, WhyInFront::InTheWay),
    }
}

/// The progress bar runs along the safe area's top: somebody who fills the
/// picture up to there has the only good place under it.
#[test]
fn a_progress_bar_in_the_only_good_place_is_the_reason_and_not_the_face() {
    let case = titled(Vec::new());
    let scene = whole(&case);
    let near = grid_at(&MOMENTS, &person(330.0, 760.0));
    let free = behind(&scene, case.length, &near).unwrap();
    assert!(free.behind_at(OutMs::new(1_000)).unwrap().y < 250.0);
    let bar = Look {
        progress_bar: true,
        ..Look::none()
    };
    let barred = scene.with_look(bar);
    let why = behind(&barred, case.length, &near).map(|_| ());
    assert_eq!(why, Err(WhyInFront::InTheWay));
}

#[test]
fn the_pictures_crop_zoom_and_cut_are_the_grids_too() {
    // A wide recording: the person stands in the strip that the short shows.
    let case = titled(Vec::new());
    let mut wide = clip(case.length);
    (wide.display_width, wide.display_height) = (Px::new(1920), Px::new(1080));
    wide.orientation = Orientation::Landscape;
    let short = person(620.0, 420.0);
    // The short's 27 columns are 15.19 of the wide grid's 48; here 48 x 27.
    let mut cells = String::new();
    for row in 0..27 {
        for column in 0..48 {
            let x = ((column as f32 + 0.5) * 40.0 - 656.25) / 607.5 * 27.0;
            let y = (row as f32 + 0.5) / 27.0 * 48.0;
            let at = (y as usize * 27 + x.max(0.0) as usize) * 2;
            let inside = (0.0..27.0).contains(&x);
            cells.push_str(if inside { &short[at..at + 2] } else { "00" });
        }
    }
    let moments: Vec<(u32, &str)> = MOMENTS.iter().map(|at| (*at, cells.as_str())).collect();
    let grid = Grid::new(48, 27, &moments).unwrap();
    let map = TimeMap::identity(DurMs::new(case.length));
    let shown = |edit: &EditState| {
        let input = SceneInput {
            transcript: &case.transcript,
            plan: &case.plan,
            edit,
            clip: &wide,
            profile: &ExportProfile {
                kind: ProfileKind::Preview,
                width: Px::new(540),
                height: Px::new(960),
                watermark: false,
                video_bitrate: BitsPerSec::new(8_000_000),
                audio_bitrate: BitsPerSec::new(160_000),
            },
            time_map: &map,
            theme: &Theme::default_for(StyleId::Clean),
            fonts: &FontSet::embedded(),
        };
        build_scene_framed(input, &FramePath::none()).unwrap()
    };
    let scene = shown(&case.edit);
    let back = scene.title_behind(&grid, &wide, None).unwrap();
    let upright = behind(&whole(&case), case.length, &standing()).unwrap();
    let (a, b) = (
        back.behind_at(OutMs::new(1_000)).unwrap(),
        upright.behind_at(OutMs::new(1_000)).unwrap(),
    );
    // The same place, whatever the recording's shape and the output's size.
    assert!((a.y - b.y).abs() <= 40.0, "{a:?} {b:?}");
    // The strip moved off the person: nothing to hide behind.
    let mut aside = case.edit.clone();
    aside.crop_offset = CropOffset::new(-1.0).unwrap();
    let beside = shown(&aside);
    assert_eq!(
        beside.title_behind(&grid, &wide, None).unwrap_err(),
        WhyInFront::NoReach
    );
    // The source's own captions cut off: the picture is larger from its top,
    // the head lower, and the title follows it.
    let whole_ = whole(&case);
    let cut = whole_
        .title_behind(&standing(), &clip(case.length), Some(0.88))
        .unwrap();
    let lower = cut.behind_at(OutMs::new(1_000)).unwrap();
    assert!(lower.y > b.y, "{lower:?} {b:?}");
}

#[test]
fn a_grid_that_is_not_one_is_refused() {
    let good = person(620.0, 420.0);
    let new = |w: u32, h: u32, cells: &str| Grid::new(w, h, &[(125, cells)]).is_ok();
    assert!(new(27, 48, &good));
    assert!(!new(27, 47, &good));
    assert!(!new(0, 48, ""));
    assert!(!new(27, 48, &good[1..]));
    assert!(!new(27, 48, &good.replacen("00", "+f", 1)));
    assert!(!new(27, 48, &good.replacen("00", "é", 1)));
    assert!(!new(1_000, 1_000, &"00".repeat(1_000_000)));
    assert!(Grid::new::<&str>(27, 48, &[]).is_err());
}

/// D-1226: someone who sits close to a low camera, on a new background: their
/// hair begins at row 820 and one face zone holds everything under it.
#[test]
fn a_low_head_leaves_the_title_the_wall_above_it_in_front_and_behind() {
    let case = titled(Vec::new());
    let zone = FaceZone {
        eyes_y: (820.0 + 80.0) / 1920.0 + 0.06,
        mouth_y: 0.8,
        height: 1.0,
    };
    let map = TimeMap::identity(DurMs::new(case.length));
    let scene = build(&case, &map, &single(zone)).with_hook_off_eyes(Look::defaults(false));
    let bottom = |scene: &Scene| {
        let all = letters(scene);
        all.iter().map(|(_, r)| r.y + r.h).fold(0.0, f32::max)
    };
    assert!(
        bottom(&scene) < 820.0,
        "in front, over the hair: {}",
        bottom(&scene)
    );
    let low = grid_at(&MOMENTS, &person(820.0, 700.0));
    let back = behind(&scene, case.length, &low).unwrap();
    assert!(
        bottom(&back) > 830.0,
        "behind, the hair hides some: {}",
        bottom(&back)
    );
    let share = hidden(&back, &low_cells());
    assert!((HIDDEN_LEAST..=HIDDEN_MOST).contains(&share), "{share}");
}

/// D-1227: a word that is half gone can be guessed, a number cannot.
#[test]
fn no_word_is_lost_behind_the_head_and_no_number_is_touched() {
    let cells = person(620.0, 420.0);
    let stood = |text: &str, accent: u8| {
        // A title may only name a number that is said.
        let said = [
            "The first 500 users felt brutal for everyone.",
            SENTENCES[1],
        ];
        let case = scenes::written("behind", &said, BTreeMap::new(), |edit, _| {
            edit.style = StyleId::Clean;
        });
        let case = hook::with_hook(case, text, accent, Vec::new());
        behind(&whole(&case), case.length, &standing())
    };
    let worded = stood("My plan for paying users", 3).unwrap();
    let word = hidden_of(&worded, &cells, |text| text == "PAYING");
    // Two hundredths: the cells are 40 pixels wide.
    assert!(
        word > NUMBER_MOST + 0.02 && word <= WORD_MOST + 0.02,
        "{word}"
    );
    // A number where that word stood: no place is left, and it stays in front.
    assert_eq!(stood("My plan for 500 users", 3), Err(WhyInFront::TooClose));
    // A number beside the head is no reason to stay in front.
    let numbered = stood("500 users in one month", 4).unwrap();
    let number = hidden_of(&numbered, &cells, |text| text == "500");
    assert!(number <= NUMBER_MOST + 0.02, "{number}");
    assert!(hidden(&numbered, &cells) >= HIDDEN_LEAST - 0.02);
}

/// D-1227: white letters on a white wall.
#[test]
fn behind_the_head_the_letters_have_a_dark_edge_and_in_front_none() {
    let case = titled(Vec::new());
    let front = whole(&case);
    let back = behind(&front, case.length, &standing()).unwrap();
    let edges = |scene: &Scene| -> Vec<Option<f32>> {
        let list = scene.frame_at(OutMs::new(1_000));
        let runs = list.cmds.iter().filter_map(|cmd| {
            if let DrawCmd::GlyphRun { size, stroke, .. } = cmd {
                Some(stroke.map(|s| s.width / size))
            } else {
                None
            }
        });
        runs.collect()
    };
    assert!(edges(&front).iter().all(Option::is_none));
    let (shadow, letters) = {
        let mut all = edges(&back);
        let letters = all.split_off(all.len() / 2);
        (all, letters)
    };
    assert!(shadow.iter().all(|edge| {
        let edge = edge.unwrap();
        (edge - SHADOW_EDGE_EM).abs() < 1e-4
    }));
    assert!(
        letters.iter().all(Option::is_none),
        "the edge lies under them"
    );
}

fn low_cells() -> String {
    person(820.0, 700.0)
}

/// Counted here by points, not by the rule's own sums: how much of the
/// letters' boxes the cells cover.
fn hidden(scene: &Scene, cells: &str) -> f32 {
    hidden_of(scene, cells, |_| true)
}

fn hidden_of(scene: &Scene, cells: &str, wanted: impl Fn(&str) -> bool) -> f32 {
    let (mut all, mut gone) = (0.0, 0.0);
    let high = 0.727; // Inter's capitals, of the size
    let list = scene.frame_at(OutMs::new(1_000));
    let runs: Vec<_> = list
        .cmds
        .iter()
        .filter_map(|cmd| {
            let DrawCmd::GlyphRun {
                size,
                transform,
                text,
                ..
            } = cmd
            else {
                return None;
            };
            let at = (boxes::bounds(cmd).unwrap(), size * high, transform.m[5]);
            Some((at, wanted(text)))
        })
        .collect();
    let letters = runs[runs.len() / 2..].iter().filter(|(_, wanted)| *wanted);
    for ((r, high, baseline), _) in letters {
        for i in 0..400 {
            let x = r.x + r.w * ((i % 20) as f32 + 0.5) / 20.0;
            let y = baseline - high * ((i / 20) as f32 + 0.5) / 20.0;
            let at = ((y / 40.0) as usize * 27 + (x / 40.0) as usize) * 2;
            let cell = u8::from_str_radix(&cells[at..at + 2], 16).unwrap();
            all += r.w * high;
            gone += r.w * high * f32::from(cell) / 255.0;
        }
    }
    gone / all
}

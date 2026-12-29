//! V6.11 (v6.11implementation D-1196, D-1200, D-1203, §6.7; P600): the
//! opening title behind the person, in a session. The page puts what it
//! knows of the title's cutouts beside the edit; the grid in it is read
//! here, on its own, as the brand is (`brand_api.rs`), and is gone for a
//! Free export, a short's poster and a style card (INV-34). The scene then
//! says where the title stands, or why it stays in front; the cutouts
//! themselves come with each frame, to `render_behind`.
//!
//! Nothing here can fail a scene: a grid that cannot be read is none, and
//! the title stands in front as before.

use offcut_render::scene::events::title_behind::{Grid, WhyInFront};
use offcut_render::scene::safe_area::CANVAS_WIDTH;
use offcut_render::scene::{Rect, Scene};
use offcut_render::{Hide, Renderer};
use offcut_types::{ClipInfo, Look, OutMs, ProfileKind};
use serde::Deserialize;
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;
use web_sys::VideoFrame;

use crate::brand_api::{HeldLogo, Kit};
use crate::session::{RenderSession, render_error_value};

/// The members of `set_scene`'s input that are read here.
#[derive(Deserialize)]
struct BehindGiven {
    edit: BehindMember,
    profile: ProfileMember,
    #[serde(default)]
    poster: bool,
    /// Sent for a style card (D-1119).
    #[serde(default, rename = "stillAt")]
    still: Option<OutMs>,
}

#[derive(Deserialize)]
struct BehindMember {
    #[serde(default)]
    behind: Option<Drawn>,
}

/// The page's `DrawnBehind`; its path and spans are the worker's to read.
#[derive(Deserialize)]
struct Drawn {
    grid: GridGiven,
}

#[derive(Deserialize)]
struct GridGiven {
    w: u32,
    h: u32,
    at: Vec<MomentGiven>,
}

#[derive(Deserialize)]
struct MomentGiven {
    #[serde(rename = "atMs")]
    at: u32,
    cells: String,
}

#[derive(Deserialize)]
struct ProfileMember {
    kind: ProfileKind,
    width: u32,
}

impl BehindGiven {
    /// The grid of the scene; none on Free, whose profile the worker makes
    /// from the verified token (INV-9, INV-34).
    fn grid(self) -> Option<Grid> {
        let is_shown =
            self.profile.kind != ProfileKind::Free && !self.poster && self.still.is_none();
        let grid = self.edit.behind.filter(|_| is_shown)?.grid;
        let moments: Vec<(u32, String)> = grid.at.into_iter().map(|m| (m.at, m.cells)).collect();
        Grid::new(grid.w, grid.h, &moments).ok()
    }
}

/// Where the title of the scene set stands.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
enum Place {
    /// No grid was given, or the scene has no title.
    #[default]
    NotAsked,
    Behind,
    Front(WhyInFront),
}

/// The title's side of a session.
#[derive(Default)]
pub(crate) struct HeldBehind {
    /// The grid of the scene that is being set.
    grid: Option<Grid>,
    place: Place,
    /// The output's pixels for one of the 1080 the scene is laid out in.
    scale: f32,
}

impl HeldBehind {
    fn read(&mut self, given: Option<BehindGiven>) {
        self.scale = given
            .as_ref()
            .map_or(1.0, |given| given.profile.width as f32 / CANVAS_WIDTH);
        self.grid = given.and_then(BehindGiven::grid);
        self.place = Place::NotAsked;
    }

    /// `scene` with its title where it belongs: behind the person, or in
    /// front on the panel of the `look`, as before.
    fn stand(&mut self, scene: Scene, look: Look, clip: &ClipInfo, text_top: Option<f32>) -> Scene {
        let behind = self
            .grid
            .take()
            .map(|grid| scene.title_behind(&grid, clip, text_top));
        self.place = match behind {
            Some(Ok(behind)) if behind.behind_at(OutMs::new(0)).is_some() => {
                self.place = Place::Behind;
                return behind;
            }
            Some(Err(why)) => Place::Front(why),
            Some(Ok(_)) | None => Place::NotAsked,
        };
        scene.with_hook_panel(look)
    }

    /// Whether the renderer has still to be asked for the pass.
    pub(crate) fn is_owed(&self, renderer: Option<&Renderer>) -> bool {
        self.place == Place::Behind && renderer.is_some_and(Renderer::behind_pending)
    }

    /// Makes the pass where the scene needs it, once.
    pub(crate) async fn ready(&self, renderer: Option<&mut Renderer>) {
        if self.place == Place::Behind
            && let Some(renderer) = renderer
        {
            renderer.ready_behind().await;
        }
    }

    fn name(&self) -> &'static str {
        match self.place {
            Place::NotAsked => "not_asked",
            Place::Behind => "behind",
            Place::Front(WhyInFront::TooClose) => "too_close",
            Place::Front(WhyInFront::NoReach) => "no_reach",
            Place::Front(WhyInFront::OtherShot) => "other_shot",
            Place::Front(WhyInFront::OtherSeconds) => "other_seconds",
            Place::Front(WhyInFront::InTheWay) => "in_the_way",
        }
    }

    /// `within`, of the scene's 1080, in the output's pixels.
    fn on_output(&self, within: Rect) -> Rect {
        Rect {
            x: within.x * self.scale,
            y: within.y * self.scale,
            w: within.w * self.scale,
            h: within.h * self.scale,
        }
    }
}

/// What `input` says of the brand (`brand_api::given`), and of the title.
pub(crate) fn given(input: &JsValue, logo: &mut HeldLogo, behind: &mut HeldBehind) -> Option<Kit> {
    behind.read(serde_wasm_bindgen::from_value(input.clone()).ok());
    crate::brand_api::given(input, logo)
}

/// `scene` with its title behind the person, or in front with its panel.
pub(crate) fn titled(
    scene: Scene,
    look: Look,
    behind: &mut HeldBehind,
    clip: &ClipInfo,
    text_top: Option<f32>,
) -> Scene {
    behind.stand(scene, look, clip, text_top)
}

#[wasm_bindgen]
impl RenderSession {
    /// Where the title of the scene set stands: "behind", or "too_close",
    /// "no_reach", "other_shot", "other_seconds", "in_the_way" for one that was to stand
    /// there and does not; "not_asked" without a grid or without a title.
    pub fn title_behind(&self) -> JsValue {
        JsValue::from_str(self.behind.name())
    }

    /// Whether `t_out_ms` shows the title behind the person.
    pub fn is_behind_at(&self, t_out_ms: u32) -> bool {
        let scene = self.scene.as_ref();
        scene.is_some_and(|scene| scene.behind_at(OutMs::new(t_out_ms)).is_some())
    }

    /// `false`: the device refused the pass, and the title must stand in
    /// front. `ready_fill` is awaited before this is asked.
    pub fn behind_ready(&self) -> bool {
        self.renderer
            .as_ref()
            .is_none_or(|renderer| renderer.behind_pending() || renderer.has_behind())
    }

    /// `render_frame`, with the title hidden where `cutout` (`w` by `h`, one
    /// byte a pixel, upright, in the shape of the clip as it is shown) says
    /// "person". Nothing stays hidden after it, also after an error.
    pub fn render_behind(
        &mut self,
        frame: &VideoFrame,
        cutout: &[u8],
        w: u32,
        h: u32,
        t_out_ms: u32,
    ) -> Result<(), JsValue> {
        let scene = self.scene.as_ref();
        let within = scene.and_then(|scene| scene.behind_at(OutMs::new(t_out_ms)));
        if let (Some(within), Some(renderer)) = (within, self.renderer.as_mut()) {
            let hide = Hide {
                cutout,
                size: (w, h),
                shown: (
                    self.clip.display_width.get(),
                    self.clip.display_height.get(),
                ),
                within: self.behind.on_output(within),
            };
            renderer.hide_next(Some(hide)).map_err(render_error_value)?;
        }
        let drawn = self.render_frame(frame, t_out_ms);
        let shown_again = self
            .renderer
            .as_mut()
            .map_or(Ok(()), |renderer| renderer.hide_next(None));
        drawn.and(shown_again.map_err(render_error_value))
    }
}

#[cfg(test)]
mod tests {
    use offcut_plan::{PlanConfig, from_rules, validate};
    use offcut_render::scene::{DrawCmd, FontSet, SceneInput, Theme, build_scene};
    use offcut_types::{
        BitsPerSec, DurMs, EditState, ExportProfile, Hz, Orientation, PlanSource, Px, Rotation,
        TimeMap, Transcript,
    };
    use serde_json::{Value, json};

    use super::*;

    /// Someone in the lower two thirds of the middle: the right place is a
    /// title whose last line they cover in part.
    fn cells() -> String {
        (0..48 * 27)
            .map(|i| {
                let (row, column) = (i / 27, i % 27);
                if row >= 16 && (9..18).contains(&column) {
                    "ff"
                } else {
                    "00"
                }
            })
            .collect()
    }

    fn drawn(cells: &str) -> Value {
        let at: Vec<Value> = [125, 875, 1_875]
            .iter()
            .map(|at| json!({ "atMs": at, "cells": cells }))
            .collect();
        json!({ "path": "clips/x/room/title-1/title.bin", "spans": [], "grid": { "w": 27, "h": 48, "at": at } })
    }

    fn input(behind: Value, kind: &str) -> Value {
        json!({ "edit": { "behind": behind }, "profile": { "kind": kind, "width": 540 } })
    }

    fn read(input: Value) -> HeldBehind {
        let mut held = HeldBehind::default();
        held.read(serde_json::from_value(input).ok());
        held
    }

    fn clip() -> ClipInfo {
        ClipInfo {
            duration: DurMs::new(8_000),
            display_width: Px::new(1080),
            display_height: Px::new(1920),
            rotation: Rotation::R0,
            orientation: Orientation::Portrait,
            is_vfr: false,
            video_codec_string: String::new(),
            audio_codec_string: String::new(),
            audio_sample_rate: Hz::new(48_000),
            audio_channels: 2,
        }
    }

    /// A scene of a model's plan with the opening title `hook`, or without.
    fn scene(hook: Option<&str>) -> Scene {
        let words: Vec<Value> = (0..12)
            .map(|i| json!({ "text": "word", "start_ms": i * 600, "end_ms": i * 600 + 400, "confidence": 1.0 }))
            .collect();
        let t: Transcript = serde_json::from_value(json!({
            "words": words,
            "sentences": [{ "words": { "start": 0, "end": 12 }, "start_ms": 0, "end_ms": 7_000 }],
            "numbers": [],
            "model_version": "test",
        }))
        .unwrap();
        let mut plan = from_rules(&[], &t);
        plan.source = PlanSource::Model {
            provider: "deepseek".to_owned(),
            model: "test".to_owned(),
        };
        plan.extras.hook = hook.map(|hook| serde_json::from_value(json!(hook)).unwrap());
        let edits = std::collections::BTreeMap::new();
        let (plan, _) = validate(plan, &t, &edits, &PlanConfig::default()).unwrap();
        let edit = EditState::default();
        build_scene(SceneInput {
            transcript: &t,
            plan: &plan,
            edit: &edit,
            clip: &clip(),
            profile: &ExportProfile {
                kind: ProfileKind::Creator,
                width: Px::new(540),
                height: Px::new(960),
                watermark: false,
                video_bitrate: BitsPerSec::new(1),
                audio_bitrate: BitsPerSec::new(1),
            },
            time_map: &TimeMap::identity(DurMs::new(8_000)),
            theme: &Theme::default_for(edit.style),
            fonts: &FontSet::embedded(),
        })
        .unwrap()
    }

    const HOOK: Option<&str> = Some("The one thing nobody tells you");
    const LOOK: Look = Look {
        progress_bar: false,
        reveal: false,
        glass: true,
    };

    fn lists(scene: &Scene) -> Vec<Vec<DrawCmd>> {
        (0..scene.duration().get())
            .step_by(100)
            .map(|t| scene.frame_at(OutMs::new(t)).cmds)
            .collect()
    }

    #[test]
    fn a_free_export_a_poster_and_a_style_card_have_no_grid() {
        let given = |input: Value| read(input).grid.is_some();
        assert!(given(input(drawn(&cells()), "creator")));
        assert!(given(input(drawn(&cells()), "preview")));
        assert!(!given(input(drawn(&cells()), "free")));
        for (name, value) in [("poster", json!(true)), ("stillAt", json!(400))] {
            let mut other = input(drawn(&cells()), "creator");
            other[name] = value;
            assert!(!given(other), "{name}");
        }
    }

    #[test]
    fn a_grid_that_cannot_be_read_is_none_and_the_scene_is_as_before() {
        let front = scene(HOOK).with_hook_panel(LOOK);
        let short = &cells()[2..];
        for behind in [
            json!(null),
            json!("yes"),
            json!({ "path": "x" }),
            drawn(short),
            drawn(&cells().replacen("00", "zz", 1)),
            json!({ "grid": { "w": 27, "h": 48, "at": [] } }),
            json!({ "grid": { "w": 27, "h": 48, "at": [{ "atMs": -5, "cells": cells() }] } }),
        ] {
            let mut held = read(input(behind.clone(), "creator"));
            let stood = held.stand(scene(HOOK), LOOK, &clip(), None);
            assert_eq!(held.name(), "not_asked", "{behind}");
            assert_eq!(stood, front, "{behind}");
        }
    }

    #[test]
    fn the_title_stands_behind_without_its_panel_or_in_front_with_it_and_the_session_knows_why() {
        let mut held = read(input(drawn(&cells()), "creator"));
        assert!(!held.is_owed(None));
        let behind = held.stand(scene(HOOK), LOOK, &clip(), None);
        assert_eq!(held.name(), "behind");
        assert_ne!(lists(&behind), lists(&scene(HOOK).with_hook_panel(LOOK)));
        // The box is asked in the output's pixels: here half the scene's.
        let within = behind.behind_at(OutMs::new(500)).unwrap();
        let on_output = held.on_output(within);
        assert_eq!((on_output.x, on_output.w), (within.x / 2.0, within.w / 2.0));

        let none = "00".repeat(27 * 48);
        let mut held = read(input(drawn(&none), "creator"));
        let front = held.stand(scene(HOOK), LOOK, &clip(), None);
        assert_eq!(held.name(), "no_reach");
        // Whole lists: what a refusal leaves is the scene that was never asked.
        assert_eq!(lists(&front), lists(&scene(HOOK).with_hook_panel(LOOK)));
        let all = "ff".repeat(27 * 48);
        let mut held = read(input(drawn(&all), "creator"));
        held.stand(scene(HOOK), LOOK, &clip(), None);
        assert_eq!(held.name(), "too_close");
    }

    #[test]
    fn without_a_title_nothing_was_asked() {
        let mut held = read(input(drawn(&cells()), "creator"));
        let stood = held.stand(scene(None), LOOK, &clip(), None);
        assert_eq!((held.name(), stood), ("not_asked", scene(None)));
        // The next scene without a grid forgets the one before.
        held.read(None);
        assert_eq!(held.name(), "not_asked");
    }
}

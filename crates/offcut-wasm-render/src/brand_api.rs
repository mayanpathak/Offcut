//! V6.10 (v6.10implementation D-1110, D-1114 to D-1116, §6.1): the person's
//! brand on a scene. The page puts a finished kit beside the edit
//! (`drawnEdit`); it is read here, on its own, from the input of
//! `set_scene`, and is gone for a Free export. `scene_of` takes the theme
//! and the faces from `dress`.
//!
//! The person's logo is held here too (D-1117, D-1127): its file, which the
//! worker hands over before the scene, and its places in the scene set. It is
//! the last command of a finished list, in the three places that make one. A
//! file that is missing or damaged never fails a frame: the short is drawn
//! without it, and `logo_missing` says so.

use offcut_plan::ValidPlan;
use offcut_render::scene::brand::logo::{Corner, LOGO_KEY, Placed, place};
use offcut_render::scene::brand::{self, BrandFont};
use offcut_render::scene::{DisplayList, FontSet, ImageKey, Scene, Theme};
use offcut_render::{RenderError, Renderer};
use offcut_types::{EditState, EventParams, ListItem, OutMs, ProfileKind, Quantity, Transcript};
use serde::Deserialize;
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::session::RenderSession;

/// What is drawn of a person's brand: colours already made readable by the
/// page (D-1111), and one of Offcut's own fonts.
#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
pub(crate) struct Kit {
    #[serde(default)]
    main: Option<String>,
    #[serde(default)]
    second: Option<String>,
    #[serde(default)]
    font: Option<BrandFont>,
    #[serde(default)]
    logo: Option<LogoGiven>,
}

/// The logo of a kit: its file's hash, its size as it is drawn at 1080 wide,
/// and the corner the person chose.
#[derive(Clone, Debug, PartialEq, Deserialize)]
pub(crate) struct LogoGiven {
    sha16: String,
    w: u32,
    h: u32,
    corner: Corner,
}

/// The members of `set_scene`'s input that are read here.
#[derive(Deserialize)]
struct BrandGiven {
    edit: BrandMember,
    profile: KindMember,
    /// Sent for a style card: the one instant it shows (D-1119).
    #[serde(default, rename = "stillAt")]
    still: Option<OutMs>,
}

#[derive(Deserialize)]
struct BrandMember {
    #[serde(default)]
    brand: Option<Kit>,
}

#[derive(Deserialize)]
struct KindMember {
    kind: ProfileKind,
}

impl BrandGiven {
    /// The kit of the scene: none on Free (D-1116), whose profile the worker
    /// makes from the verified token (INV-9).
    fn kit(self) -> Option<Kit> {
        self.edit
            .brand
            .filter(|_| self.profile.kind != ProfileKind::Free)
    }
}

/// The kit `input` names, read on its own. No kit, one that cannot be read,
/// or a Free profile: `None`, and the scene is Offcut's own. What `logo` is
/// to show is set by every scene, so a kit taken away takes its logo along.
pub(crate) fn given(input: &JsValue, logo: &mut HeldLogo) -> Option<Kit> {
    logo.read(serde_wasm_bindgen::from_value(input.clone()).ok())
}

/// The person's logo in a session: the file held, by its hash; whether the
/// renderer has it; what the scene set asks for; and where it stands there.
#[derive(Default)]
pub(crate) struct HeldLogo {
    sha16: String,
    /// The file as stored; empty before one is given, and once it was found
    /// damaged.
    png: Vec<u8>,
    handed: bool,
    wanted: Option<LogoGiven>,
    still: Option<OutMs>,
    placed: Option<Placed>,
}

impl HeldLogo {
    /// The kit of the scene `given`, whose logo is the one wanted from now on.
    fn read(&mut self, given: Option<BrandGiven>) -> Option<Kit> {
        self.still = given.as_ref().and_then(|given| given.still);
        let kit = given.and_then(BrandGiven::kit);
        self.wanted = kit.as_ref().and_then(|kit| kit.logo.clone());
        kit
    }

    /// Whether the file held is the one the scene asks for.
    fn is_wanted(&self) -> bool {
        let held = |logo: &LogoGiven| logo.sha16 == self.sha16 && !self.png.is_empty();
        self.wanted.as_ref().is_some_and(held)
    }

    /// Holds the file `png`. Another file than the one held stands nowhere
    /// until a scene is set.
    fn hold(&mut self, sha16: String, png: Vec<u8>) {
        if sha16 != self.sha16 {
            self.placed = None;
        }
        (self.sha16, self.png, self.handed) = (sha16, png, false);
    }

    /// The logo's places in `scene`, once it is whole (`keep_layers`); none
    /// for a `poster` (D-1120), and none while the file wanted is not held.
    pub(crate) fn place(&mut self, scene: Option<&Scene>, poster: bool) {
        let held = self.is_wanted() && !poster;
        self.placed = match (scene, &self.wanted) {
            (Some(scene), Some(logo)) if held && logo.w > 0 && logo.h > 0 => {
                Some(place(scene, (logo.w, logo.h), logo.corner, self.still))
            }
            _ => None,
        };
    }

    /// `list`, finished, with the logo as its last command where it stands
    /// at `t`.
    pub(crate) fn over(&self, mut list: DisplayList, t: OutMs) -> DisplayList {
        let logo = self.placed.as_ref().and_then(|placed| placed.at(t));
        list.cmds.extend(logo);
        list
    }

    /// Hands the file to the renderer, once, before a list that can name it.
    pub(crate) fn hand(&mut self, renderer: &mut Renderer) {
        self.hand_to(|key, png| renderer.set_own_image(key, png));
    }

    /// `hand`, to whatever `keep`s a picture. One it refuses is damaged: it
    /// is let go, the frames are drawn without it, and `logo_missing` says so.
    fn hand_to(&mut self, keep: impl FnOnce(ImageKey, &[u8]) -> Result<(), RenderError>) {
        if self.placed.is_none() || self.handed {
            return;
        }
        if keep(LOGO_KEY, &self.png).is_err() {
            self.png = Vec::new();
            self.placed = None;
        }
        self.handed = true;
    }

    /// The scene asks for a logo that is not held, or was found damaged.
    fn missing(&self) -> bool {
        self.wanted.is_some() && !self.is_wanted()
    }
}

#[wasm_bindgen]
impl RenderSession {
    /// V6.10 (D-1117, §6.4): the file of the person's logo, before the scene
    /// that asks for it (`edit.brand.logo.sha16`). It is held until another.
    pub fn set_logo(&mut self, sha16: String, png: Vec<u8>) {
        self.logo.hold(sha16, png);
    }

    /// V6.10 (D-1127): whether the scene asks for a logo that is not here or
    /// cannot be read, so that its frames were drawn without it. Never on
    /// Free, whose scenes ask for none.
    pub fn logo_missing(&self) -> bool {
        self.logo.missing()
    }
}

/// The theme and the faces of the scene. Without a kit, the style's own and
/// the embedded ones. The brand's font only when it has every letter that is
/// drawn (D-1114): one short is in one font.
pub(crate) fn dress(
    kit: &Option<Kit>,
    edit: &EditState,
    plan: &ValidPlan,
    t: &Transcript,
) -> (Theme, FontSet) {
    let Some(kit) = kit else {
        return (Theme::default_for(edit.style), FontSet::embedded());
    };
    let color = |value: &Option<String>| value.as_deref().and_then(brand::hex);
    let theme = brand::theme(edit.style, color(&kit.main), color(&kit.second));
    let font = kit.font.filter(|_| {
        texts_of(edit, plan, t)
            .iter()
            .all(|text| brand::covers(text))
    });
    (theme, brand::fonts(font))
}

/// Every text the scene may draw: the words as said and as typed over, the
/// numbers written out, and the plan's own strings with its hook, read after
/// validation, because only then is each number written out ("dollars" typed
/// over with "rupees" is a rupee sign there and nowhere earlier).
pub(crate) fn texts_of(edit: &EditState, plan: &ValidPlan, t: &Transcript) -> Vec<String> {
    let mut texts: Vec<String> = t.words.iter().map(|word| word.text.clone()).collect();
    texts.extend(edit.word_edits.values().cloned());
    texts.extend(t.numbers.iter().map(|n| n.quantity.display.clone()));
    texts.extend(
        plan.extras()
            .hook
            .iter()
            .map(|hook| hook.as_str().to_owned()),
    );
    for item in plan.items() {
        texts.extend(strings_of(&item.params));
    }
    texts
}

/// The strings of one item. Every kind is named: a new one does not compile
/// until it is answered here (D-1114).
fn strings_of(params: &EventParams) -> Vec<String> {
    let said = |value: &Quantity| value.display.clone();
    let list = |items: &[ListItem]| items.iter().map(|item| item.text.clone()).collect();
    match params {
        EventParams::NumberReveal { value, label }
        | EventParams::NumberMoment { value, label, .. } => {
            std::iter::once(said(value)).chain(label.clone()).collect()
        }
        EventParams::ListReveal { header, items, .. }
        | EventParams::ListBuilder { header, items } => {
            let mut texts: Vec<String> = list(items);
            texts.push(header.clone());
            texts
        }
        EventParams::FromTo { from, to, label } => [said(from), said(to)]
            .into_iter()
            .chain(label.clone())
            .collect(),
        EventParams::HookTitle { text, .. } | EventParams::QuoteCard { text } => {
            vec![text.clone()]
        }
        EventParams::Versus {
            left,
            right,
            left_value,
            right_value,
        } => [left.clone(), right.clone()]
            .into_iter()
            .chain(left_value.iter().chain(right_value).map(said))
            .collect(),
        EventParams::DefinitionCard { term, gloss } => vec![term.clone(), gloss.clone()],
        EventParams::StepTracker { steps: items }
        | EventParams::Timeline { points: items }
        | EventParams::Checklist { items } => list(items),
        EventParams::EndCard { cta } => vec![cta.clone()],
        EventParams::KineticMoment { words, .. } => words.clone(),
        // No text of their own: a word of the captions, a picture, a zoom, a shape.
        EventParams::KeywordPop { .. }
        | EventParams::Emphasis { .. }
        | EventParams::IconPop { .. }
        | EventParams::PunchIn { .. }
        | EventParams::Emoji { .. }
        | EventParams::ShapeFrame { .. }
        | EventParams::Transition { .. } => Vec::new(),
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use offcut_plan::{CATALOG_LOOK, PlanConfig, from_rules, validate};
    use offcut_render::scene::display_list::FontKey;
    use offcut_types::{EditPlan, PlanSource, StyleId, WordIdx};
    use serde_json::{Value, json};

    use super::*;

    fn kit(brand: Value, kind: &str) -> Option<Kit> {
        let input =
            json!({ "edit": { "style": "clean", "brand": brand }, "profile": { "kind": kind } });
        serde_json::from_value::<BrandGiven>(input)
            .ok()
            .and_then(BrandGiven::kit)
    }

    /// `text`, a word every 400 ms; no number is written out in `numbers`.
    fn transcript(text: &str) -> Transcript {
        let words: Vec<&str> = text.split(' ').collect();
        let count = u32::try_from(words.len()).unwrap();
        let rows: Vec<Value> = (0u32..)
            .zip(&words)
            .map(|(i, text)| json!({ "text": text, "start_ms": i * 400, "end_ms": i * 400 + 300, "confidence": 1.0 }))
            .collect();
        serde_json::from_value(json!({
            "words": rows,
            "sentences": [{ "words": { "start": 0, "end": count }, "start_ms": 0, "end_ms": count * 400 }],
            "numbers": [],
            "model_version": "test",
        }))
        .unwrap()
    }

    /// A model's plan of `items` over `t`, validated with `edits`.
    fn plan(
        t: &Transcript,
        edits: &BTreeMap<WordIdx, String>,
        hook: &str,
        items: Value,
    ) -> ValidPlan {
        let mut plan: EditPlan = from_rules(&[], t);
        plan.catalog = CATALOG_LOOK;
        plan.source = PlanSource::Model {
            provider: "deepseek".to_owned(),
            model: "test".to_owned(),
        };
        plan.extras.hook = Some(serde_json::from_value(json!(hook)).unwrap());
        plan.items = serde_json::from_value(items).unwrap();
        let asked: Vec<_> = plan.items.iter().map(|item| item.kind).collect();
        let (valid, dropped) = crate::look_api::validate_at(Some(CATALOG_LOOK), validate)(
            plan,
            t,
            edits,
            &PlanConfig::default(),
        )
        .unwrap();
        let kinds: Vec<_> = valid.items().iter().map(|item| item.kind).collect();
        assert!(asked.iter().all(|kind| kinds.contains(kind)), "{dropped:?}");
        valid
    }

    fn typed(at: u32, text: &str) -> EditState {
        EditState {
            word_edits: BTreeMap::from([(WordIdx::new(at), text.to_owned())]),
            ..EditState::default()
        }
    }

    /// "50" is word 16, 6.4 s in: clear of the opening title, where no card may stand.
    const PLAIN: &str = "It is a small thing and nobody ever talks about it at all but it costs 50 dollars a month and so on it goes.";

    /// The theme and whether the brand's font is taken, for `HEAVY`.
    fn dressed(edit: &EditState, plan: &ValidPlan, t: &Transcript) -> bool {
        let kit = kit(json!({ "main": "#6989d0", "font": "heavy" }), "creator");
        let (theme, fonts) = dress(&kit, edit, plan, t);
        // Whatever the letters are, the colours stay.
        assert_eq!(Some(theme.accent), brand::hex("#6989d0"));
        let own = FontSet::embedded();
        assert_eq!(fonts.get(FontKey(0)), own.get(FontKey(0)));
        if fonts == own {
            return false;
        }
        assert_eq!(fonts, brand::fonts(Some(BrandFont::Heavy)));
        true
    }

    #[test]
    fn a_free_scene_has_no_kit_and_a_creators_and_a_previews_have_it() {
        let brand = json!({ "main": "#3ddc84", "second": "#ffffff", "font": "slanted" });
        let read = Kit {
            main: Some("#3ddc84".to_owned()),
            second: Some("#ffffff".to_owned()),
            font: Some(BrandFont::Slanted),
            logo: None,
        };
        assert_eq!(kit(brand.clone(), "free"), None);
        assert_eq!(kit(brand.clone(), "creator"), Some(read.clone()));
        assert_eq!(kit(brand, "preview"), Some(read));
        // With a logo beside them, the colours are read as they are.
        let logo = json!({ "main": "#3ddc84", "logo": { "sha16": "0f", "w": 200, "h": 80, "corner": "top_left" } });
        assert_eq!(
            kit(logo, "creator").unwrap().main.as_deref(),
            Some("#3ddc84")
        );
    }

    #[test]
    fn a_kit_that_cannot_be_read_is_none() {
        for brand in [
            json!(null),
            json!("red"),
            json!({ "main": 5 }),
            json!({ "font": "gothic" }),
            json!(5),
        ] {
            assert_eq!(kit(brand.clone(), "creator"), None, "{brand}");
        }
        // No brand in the edit, and a profile that is not one.
        for input in [
            json!({ "edit": {}, "profile": { "kind": "creator" } }),
            json!({ "edit": { "brand": {} }, "profile": { "kind": "gold" } }),
            json!({ "edit": { "brand": {} } }),
        ] {
            let read = serde_json::from_value::<BrandGiven>(input.clone());
            assert_eq!(read.ok().and_then(BrandGiven::kit), None, "{input}");
        }
    }

    #[test]
    fn a_wrong_colour_counts_as_none_and_a_second_alone_changes_nothing() {
        let t = transcript(PLAIN);
        let (edit, plan) = (EditState::default(), from_plain(&t));
        let own = (Theme::default_for(StyleId::Clean), FontSet::embedded());
        assert_eq!(dress(&None, &edit, &plan, &t), own);
        for brand in [
            json!({}),
            json!({ "second": "#ff0000" }),
            json!({ "main": "red", "second": "#ff0000" }),
            json!({ "main": "#12345" }),
        ] {
            assert_eq!(
                dress(&kit(brand.clone(), "creator"), &edit, &plan, &t),
                own,
                "{brand}"
            );
        }
        let main = kit(json!({ "main": "#3ddc84", "second": "blue" }), "creator");
        let (theme, fonts) = dress(&main, &edit, &plan, &t);
        assert_eq!(
            [theme.accent, theme.accent_alt].map(Some),
            [brand::hex("#3ddc84"); 2]
        );
        assert_eq!(fonts, own.1);
    }

    /// The plan of the rules, without an item.
    fn from_plain(t: &Transcript) -> ValidPlan {
        let (valid, _) = validate(
            from_rules(&[], t),
            t,
            &BTreeMap::new(),
            &PlanConfig::default(),
        )
        .unwrap();
        valid
    }

    #[test]
    fn a_letter_outside_the_font_keeps_offcuts_font_wherever_it_is_drawn() {
        let (none, plain) = (EditState::default(), transcript(PLAIN));
        let bare = from_plain(&plain);
        assert!(dressed(&none, &bare, &plain));
        // A spoken word, and a word typed over.
        let polish = transcript("It costs 50 z\u{142}oty a month.");
        assert!(!dressed(&none, &from_plain(&polish), &polish));
        assert!(!dressed(
            &typed(17, "\u{440}\u{443}\u{431}\u{43B}\u{44C}"),
            &bare,
            &plain
        ));
        assert!(dressed(&typed(17, "caf\u{E9}s"), &bare, &plain));
        // The hook only, and a card's label only.
        let plan_of = |hook: &str, label: &str| {
            let item = json!([{
                "id": "1", "kind": "number_moment", "anchors": { "start": 16, "end": 18 },
                "params": { "kind": "number_moment", "params": {
                    "value": { "words": { "start": 16, "end": 18 } }, "form": "count", "label": label,
                } },
                "confidence": null,
            }]);
            plan(&plain, &BTreeMap::new(), hook, item)
        };
        assert!(dressed(&none, &plan_of("What it costs", "a month"), &plain));
        assert!(!dressed(
            &none,
            &plan_of("What it \u{15B}costs", "a month"),
            &plain
        ));
        assert!(!dressed(
            &none,
            &plan_of("What it costs", "a mo\u{144}th"),
            &plain
        ));
    }

    #[test]
    fn a_rupee_sign_that_only_a_number_written_out_has_is_found() {
        let none = EditState::default();
        // "50 thousand rupees": spoken in Latin letters, shown as a number.
        let mut spoken = transcript("It costs 50 thousand rupees a month.");
        assert!(dressed(&none, &from_plain(&spoken), &spoken));
        spoken.numbers = serde_json::from_value(json!([{
            "words": { "start": 2, "end": 5 },
            "quantity": { "value": 50_000.0, "unit": "inr", "display": "\u{20B9}50k" },
        }]))
        .unwrap();
        assert!(!dressed(&none, &from_plain(&spoken), &spoken));
        // "dollars" typed over with "rupees": only the plan, validated on the edit, has the sign.
        let (said, edit) = (transcript(PLAIN), typed(17, "rupees"));
        let item = json!([{
            "id": "1", "kind": "number_moment", "anchors": { "start": 16, "end": 18 },
            "params": { "kind": "number_moment", "params": {
                "value": { "words": { "start": 16, "end": 18 } }, "form": "count", "label": null,
            } },
            "confidence": null,
        }]);
        let before = plan(&said, &BTreeMap::new(), "What it costs", item.clone());
        assert!(dressed(&none, &before, &said));
        let after = plan(&said, &edit.word_edits, "What it costs", item);
        let texts = texts_of(&edit, &after, &said);
        assert!(
            texts.iter().any(|text| text.contains('\u{20B9}')),
            "{texts:?}"
        );
        assert!(!dressed(&edit, &after, &said));
    }

    #[test]
    fn every_string_of_every_kind_is_read() {
        let said = |n: u32| json!({ "value": n, "unit": "none", "display": format!("q{n}") });
        let point = |n: u32| json!({ "ordinal": n, "text": format!("i{n}"), "at": 0 });
        // Each kind that has a text, with a different one in each of its places.
        let rows = [
            (
                json!({ "kind": "number_reveal", "value": said(1), "label": "a" }),
                2,
            ),
            (
                json!({ "kind": "list_reveal", "count": 2, "header": "a", "items": [point(1), point(2)] }),
                3,
            ),
            (
                json!({ "kind": "from_to", "from": said(1), "to": said(2), "label": "a" }),
                3,
            ),
            (json!({ "kind": "hook_title", "text": "a", "accent": 0 }), 1),
            (
                json!({ "kind": "list_builder", "header": "a", "items": [point(1), point(2)] }),
                3,
            ),
            (
                json!({ "kind": "number_moment", "value": said(1), "form": "count", "label": "a" }),
                2,
            ),
            (json!({ "kind": "quote_card", "text": "a" }), 1),
            (
                json!({ "kind": "versus", "left": "a", "right": "b", "left_value": said(1), "right_value": said(2) }),
                4,
            ),
            (
                json!({ "kind": "definition_card", "term": "a", "gloss": "b" }),
                2,
            ),
            (
                json!({ "kind": "step_tracker", "steps": [point(1), point(2)] }),
                2,
            ),
            (
                json!({ "kind": "timeline", "points": [point(1), point(2)] }),
                2,
            ),
            (
                json!({ "kind": "checklist", "items": [point(1), point(2)] }),
                2,
            ),
            (json!({ "kind": "end_card", "cta": "a" }), 1),
            (
                json!({ "kind": "kinetic_moment", "words": ["a", "b"], "keys": [0] }),
                2,
            ),
            (json!({ "kind": "keyword_pop", "word": 1 }), 0),
            (
                json!({ "kind": "emphasis", "word": 1, "treatment": "colour", "size": "punch" }),
                0,
            ),
            (json!({ "kind": "shape_frame", "shape": "circle" }), 0),
        ];
        for (params, count) in rows {
            let read: EventParams = serde_json::from_value(params.clone()).unwrap();
            let texts = strings_of(&read);
            let apart: std::collections::BTreeSet<&String> = texts.iter().collect();
            assert_eq!(
                (texts.len(), apart.len()),
                (count, count),
                "{params} {texts:?}"
            );
        }
    }

    /// The scene of a transcript, with nothing over it.
    fn scene(t: &Transcript) -> Scene {
        use offcut_render::scene::{SceneInput, build_scene};
        use offcut_types::{BitsPerSec, ClipInfo, DurMs, ExportProfile, Px, TimeMap};
        let edit = EditState::default();
        let clip: ClipInfo = serde_json::from_value(json!({
            "duration": 6_000, "display_width": 1080, "display_height": 1920, "rotation": "r0",
            "orientation": "portrait", "is_vfr": false, "video_codec_string": "avc1.640028",
            "audio_codec_string": "mp4a.40.2", "audio_sample_rate": 48_000, "audio_channels": 2,
        }))
        .unwrap();
        build_scene(SceneInput {
            transcript: t,
            plan: &plan(t, &BTreeMap::new(), "", json!([])),
            edit: &edit,
            clip: &clip,
            profile: &ExportProfile {
                kind: ProfileKind::Creator,
                width: Px::new(1080),
                height: Px::new(1920),
                watermark: false,
                video_bitrate: BitsPerSec::new(8_000_000),
                audio_bitrate: BitsPerSec::new(160_000),
            },
            time_map: &TimeMap::identity(DurMs::new(6_000)),
            theme: &Theme::default_for(edit.style),
            fonts: &FontSet::embedded(),
        })
        .unwrap()
    }

    const SHA: &str = "00ff00ff00ff00ff";

    /// `set_scene`'s input, of `kind`, whose kit names the logo `sha` or none.
    fn asks(sha: Option<&str>, kind: &str) -> Option<BrandGiven> {
        let logo = sha.map(|sha| json!({ "sha16": sha, "w": 260, "h": 80, "corner": "top_right" }));
        let brand = json!({ "main": "#3ddc84", "logo": logo });
        let input = json!({ "edit": { "brand": brand }, "profile": { "kind": kind } });
        serde_json::from_value(input).unwrap()
    }

    /// How many commands `logo` adds to an empty list at 3 s.
    fn drawn(logo: &HeldLogo) -> usize {
        let empty = DisplayList { cmds: Vec::new() };
        logo.over(empty, OutMs::new(3_000)).cmds.len()
    }

    #[test]
    fn the_logo_is_drawn_while_its_file_is_the_one_the_scene_asks_for() {
        let scene = scene(&transcript("we made this in a week"));
        let mut logo = HeldLogo::default();
        // Asked for, not here: the frames are drawn without it, and it is said.
        assert!(logo.read(asks(Some(SHA), "creator")).is_some());
        logo.place(Some(&scene), false);
        assert_eq!((drawn(&logo), logo.missing()), (0, true));
        // Here before the next scene, handed over once.
        logo.hold(SHA.to_owned(), vec![1, 2, 3]);
        logo.read(asks(Some(SHA), "creator"));
        logo.place(Some(&scene), false);
        assert_eq!((drawn(&logo), logo.missing()), (1, false));
        let mut calls = 0;
        for _ in 0..3 {
            logo.hand_to(|key, png| {
                assert_eq!((key, png), (LOGO_KEY, [1, 2, 3].as_slice()));
                calls += 1;
                Ok(())
            });
        }
        assert_eq!(calls, 1);
        // A later scene with the same kit asks for no file again.
        logo.read(asks(Some(SHA), "creator"));
        logo.place(Some(&scene), false);
        assert_eq!((drawn(&logo), logo.missing()), (1, false));
        // Another file stands nowhere until a scene is set.
        logo.hold("aa".to_owned(), vec![4]);
        assert_eq!(drawn(&logo), 0);
        assert!(logo.missing());
        logo.read(asks(Some("aa"), "creator"));
        logo.place(Some(&scene), false);
        logo.hand_to(|_, png| {
            assert_eq!(png, [4]);
            calls += 1;
            Ok(())
        });
        assert_eq!((drawn(&logo), logo.missing(), calls), (1, false, 2));
    }

    #[test]
    fn a_kit_taken_away_free_and_a_poster_have_no_logo_and_miss_none() {
        let scene = scene(&transcript("we made this in a week"));
        let mut logo = HeldLogo::default();
        logo.hold(SHA.to_owned(), vec![1]);
        let mut after = |given: Option<BrandGiven>, poster: bool| {
            logo.read(given);
            logo.place(Some(&scene), poster);
            (drawn(&logo), logo.missing())
        };
        assert_eq!(after(asks(Some(SHA), "creator"), false), (1, false));
        assert_eq!(after(asks(Some(SHA), "free"), false), (0, false));
        assert_eq!(after(asks(Some(SHA), "preview"), false), (1, false));
        assert_eq!(after(asks(None, "creator"), false), (0, false));
        assert_eq!(after(asks(Some(SHA), "preview"), true), (0, false));
        assert_eq!(after(None, false), (0, false));
        // Held all along: the kit back is the logo back.
        assert_eq!(after(asks(Some(SHA), "creator"), false), (1, false));
    }

    #[test]
    fn a_file_that_cannot_be_read_draws_none_and_is_missing() {
        let scene = scene(&transcript("we made this in a week"));
        let mut logo = HeldLogo::default();
        logo.hold(SHA.to_owned(), b"not a png".to_vec());
        logo.read(asks(Some(SHA), "creator"));
        logo.place(Some(&scene), false);
        logo.hand_to(|_, _| Err(RenderError::Overlay));
        assert_eq!((drawn(&logo), logo.missing()), (0, true));
        // Nor in the scenes after it, and it is not decoded again.
        logo.read(asks(Some(SHA), "creator"));
        logo.place(Some(&scene), false);
        logo.hand_to(|_, _| panic!("handed over again"));
        assert_eq!((drawn(&logo), logo.missing()), (0, true));
    }

    #[test]
    fn a_style_card_asks_for_its_own_instant() {
        let mut logo = HeldLogo::default();
        let input = json!({ "edit": {}, "profile": { "kind": "preview" }, "stillAt": 4_200 });
        logo.read(serde_json::from_value(input).unwrap());
        assert_eq!(logo.still, Some(OutMs::new(4_200)));
        logo.read(asks(None, "preview"));
        assert_eq!(logo.still, None);
    }
}

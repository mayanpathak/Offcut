//! TE-59 (V6.8; docs/v6.8/experiments.md): how much room §8 leaves for the
//! AI's B-roll in real shorts. Run once by name, on the records the kit
//! keeps outside the repository (they hold real words, which are neither
//! printed nor written):
//!
//! `OFFCUT_TE59=<kit> cargo test -p offcut-scene --test layers_room -- --ignored --nocapture`
//!
//! Every range of 3 to 12 words inside one sentence is offered, alone, as an
//! AI B-roll; of the places found, the most that can stand together are taken
//! (always the next that ends first).

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::collections::BTreeMap;
use std::path::Path;

use offcut_plan::validate_look::{admit, quotes_as_edited, wipes_kept};
use offcut_plan::validate_moment::{anchors_mended, moments_kept};
use offcut_plan::validate_shape::frames_kept;
use offcut_plan::{CATALOG_LOOK, PlanConfig, validate};
use offcut_scene::layers::{Placed, SceneLayers, config};
use offcut_scene::{FontSet, SceneInput, Theme, build_scene_framed};
use offcut_types::{
    Assembly, AssetRef, BitsPerSec, Broll, BrollAt, BrollFit, ClipInfo, DurMs, EditPlan, EditState,
    ExportProfile, FrameKey, FramePath, PlacedBy, ProfileKind, Px, Rotation, TimeMap, Transcript,
    WordIdx,
};
use serde::de::DeserializeOwned;
use serde_json::Value;

fn json(path: &Path) -> Value {
    let text = std::fs::read_to_string(path).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
    serde_json::from_str(&text).unwrap()
}

fn member<T: DeserializeOwned>(of: &Value, pointer: &str) -> T {
    serde_json::from_value(of.pointer(pointer).expect(pointer).clone()).expect(pointer)
}

fn offered(n: u32, start: u32, end: u32) -> Broll {
    Broll {
        id: format!("{n:016x}"),
        at: BrollAt::Words {
            start: WordIdx::new(start),
            end: WordIdx::new(end),
        },
        asset: AssetRef {
            id: format!("{n:016x}"),
            picture: false,
            width: Px::new(1080),
            height: Px::new(1920),
            rotation: Rotation::R0,
            duration: DurMs::new(60_000),
            start: DurMs::new(0),
        },
        fit: BrollFit::Cover,
        by: PlacedBy::Ai,
        off: false,
    }
}

#[test]
#[ignore = "TE-59: reads the kit's records, outside the repository"]
fn the_room_on_the_recorded_shorts() {
    let kit = std::env::var("OFFCUT_TE59").expect("OFFCUT_TE59: the kit's folder");
    let kit = Path::new(&kit);
    let records = kit.join("te50/records");
    let mut names: Vec<String> = std::fs::read_dir(&records)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .collect();
    names.sort_by_key(|name| name.split('-').next().unwrap().parse::<u32>().unwrap());
    let mut rows = Vec::new();
    for name in names {
        let of = |file: &str| json(&records.join(&name).join(file));
        let transcript: Transcript = member(&of("transcript.json"), "/value/transcript");
        let plan: EditPlan = member(&of("plan.json"), "/value/plan");
        let edit: EditState = member(&of("edit.json"), "/value/editState");
        let clip: ClipInfo = member(&of("clip.json"), "/value/clipInfo");
        let assembly: Assembly = member(&of("clip.json"), "/value/short/assembly");
        let keys: Vec<FrameKey> = member(&of("path.json"), "/keys");
        // The map the product itself made for this short (the baselines of P385).
        let lists = json(&kit.join(format!("base/link/lists/{name}.json")));
        let map: TimeMap = member(&lists, "/map");

        // As the worker validates at catalog 4 (`look_api.rs`).
        let edits = &edit.word_edits;
        let admitted = admit(anchors_mended(plan, &transcript));
        let at_4 = PlanConfig::for_catalog(CATALOG_LOOK);
        let (valid, _) = validate(admitted, &transcript, edits, &at_4).unwrap();
        let (valid, _) = wipes_kept(quotes_as_edited(valid, &transcript, edits));
        let (valid, _) = moments_kept(frames_kept(valid).0, &transcript);
        let input = SceneInput {
            transcript: &transcript,
            plan: &valid,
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
            time_map: &map,
            theme: &Theme::default_for(edit.style),
            fonts: &FontSet::embedded(),
        };
        let path = FramePath::from_stored(keys);
        let scene = build_scene_framed(input, &path)
            .unwrap()
            .with_join_points(&assembly.joins())
            .with_look(edit.look)
            .with_reveal(edit.look, edit.enhance.motion);

        let words = &transcript.words;
        let (mut places, mut refused) = (Vec::<(Broll, Placed)>::new(), BTreeMap::new());
        let mut offers = 0u32;
        for sentence in &transcript.sentences {
            let (first, last) = (sentence.words.start.get(), sentence.words.end.get());
            for start in first..last {
                for end in start + 3..=last.min(start + 12) {
                    offers += 1;
                    let row = offered(offers, start, end);
                    let layers =
                        SceneLayers::of(&scene, words, std::slice::from_ref(&row), false, false);
                    for (_, why) in layers.refused() {
                        *refused.entry(format!("{why:?}")).or_insert(0u32) += 1;
                    }
                    places.extend(layers.placed().iter().map(|b| (row.clone(), b.clone())));
                }
            }
        }
        places.sort_by_key(|(_, b)| (b.span.end, b.span.start));
        let mut taken: Vec<Broll> = Vec::new();
        let mut free_from = 0u32;
        for (row, b) in &places {
            if b.span.start.get() >= free_from {
                taken.push(row.clone());
                free_from = b.span.end.get() + config::AI.between;
            }
        }
        let room = taken.len();
        let most = config::ai_most(scene.duration().get());
        taken.truncate(most);
        // Together they stand as they stood alone.
        let layers = SceneLayers::of(&scene, words, &taken, false, false);
        assert_eq!(layers.placed().len(), taken.len(), "{:?}", layers.refused());
        let lengths: Vec<u32> = layers
            .placed()
            .iter()
            .map(|b| b.span.end.get() - b.span.start.get())
            .collect();
        let short = name.split('-').next().unwrap().to_owned();
        println!(
            "short {short}: {} ms, {} items, {} joins, offers {offers}, places {}, stand together {room}, may hold {most}, shown {}, lengths {lengths:?}, refused {refused:?}",
            scene.duration().get(),
            valid.items().len(),
            scene.join_points().len(),
            places.len(),
            taken.len()
        );
        rows.push(serde_json::json!({
            "short": short, "ms": scene.duration().get(), "offers": offers,
            "items": valid.items().len(), "joins": scene.join_points().len(),
            "places": places.len(), "together": room, "most": most,
            "shown": taken.len(), "lengths": lengths, "refused": refused,
        }));
    }
    let enough = rows
        .iter()
        .filter(|r| r["shown"].as_u64() >= Some(2))
        .count();
    println!("at least 2 places on {enough} of {} shorts", rows.len());
    std::fs::write(
        kit.join("te59.json"),
        serde_json::to_string_pretty(&rows).unwrap(),
    )
    .unwrap();
}

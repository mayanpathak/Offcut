//! The image bundle equals its manifest and the closed sets (v6.2implementation
//! D-447, D-470, D-471, D-495): `assets/images/manifest.json`, written by
//! `scripts/gen-image-bundle.mjs`, names every `EmojiId` and every `IconId` in
//! code order; each file it lists is a 160 x 160 RGBA PNG with the SHA-256 it
//! records, and is the file `ImageSet::embedded()` gives for that name's key.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use offcut_scene::images::ICON_BASE;
use offcut_scene::{ImageKey, ImageSet};
use offcut_types::{EmojiId, IconId};
use serde_json::Value;
use sha2::{Digest, Sha256};

fn bundle_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("assets/images")
}

fn manifest() -> Value {
    let text = std::fs::read_to_string(bundle_dir().join("manifest.json")).unwrap();
    serde_json::from_str(&text).unwrap()
}

fn images() -> Vec<Value> {
    manifest()["images"].as_array().unwrap().clone()
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// The manifest's ids of one set, in its order.
fn ids_of(set: &str) -> Vec<String> {
    images()
        .iter()
        .filter(|i| i["set"] == set)
        .map(|i| i["id"].as_str().unwrap().to_owned())
        .collect()
}

#[test]
fn the_manifest_names_equal_the_closed_sets_in_code_order() {
    let all = images();
    assert_eq!(all.len(), 72);
    assert_eq!(ids_of("emoji"), EmojiId::NAMES.to_vec());
    assert_eq!(ids_of("icons"), IconId::NAMES.to_vec());
    // The emoji first, then the icons: no other set, nothing between.
    let sets: Vec<&str> = all.iter().map(|i| i["set"].as_str().unwrap()).collect();
    assert_eq!(sets[..48], ["emoji"; 48]);
    assert_eq!(sets[48..], ["icons"; 24]);
    // Each entry's code is its place in its set, and its key is ImageKey's.
    for (code, id) in EmojiId::ALL.iter().enumerate() {
        let entry = &all[code];
        assert_eq!(entry["code"], code);
        assert_eq!(entry["key"], ImageKey::of_emoji(*id).0);
    }
    for (code, id) in IconId::ALL.iter().enumerate() {
        let entry = &all[48 + code];
        assert_eq!(entry["code"], code);
        assert_eq!(entry["key"], ImageKey::of_icon(*id).0);
        assert_eq!(
            ImageKey::of_icon(*id).0,
            ICON_BASE + u16::try_from(code).unwrap()
        );
    }
    assert_eq!(manifest()["size"], ImageSet::SIZE);
}

#[test]
fn every_file_is_a_160_px_rgba_png_with_the_recorded_sha256() {
    for entry in images() {
        let file = entry["file"].as_str().unwrap();
        let bytes = std::fs::read(bundle_dir().join(file)).unwrap();
        assert_eq!(hex(&Sha256::digest(&bytes)), entry["sha256"], "{file}");
        assert_eq!(bytes.len(), entry["bytes"], "{file}");
        let mut reader = png::Decoder::new(std::io::Cursor::new(&bytes))
            .read_info()
            .unwrap();
        let mut data = vec![0; reader.output_buffer_size().unwrap()];
        let info = reader.next_frame(&mut data).unwrap();
        assert_eq!(
            (info.width, info.height, info.color_type, info.bit_depth),
            (
                ImageSet::SIZE,
                ImageSet::SIZE,
                png::ColorType::Rgba,
                png::BitDepth::Eight
            ),
            "{file}"
        );
        // Not blank: some pixel is opaque, and some is fully transparent
        // (every image is a shape on transparent, not a filled square).
        let alpha: Vec<u8> = data.iter().skip(3).step_by(4).copied().collect();
        assert!(alpha.contains(&255), "{file}: no opaque pixel");
        assert!(alpha.contains(&0), "{file}: no transparent pixel");
    }
}

#[test]
fn every_key_is_distinct_and_the_embedded_set_holds_the_manifest_files() {
    let all = images();
    let keys: BTreeSet<u64> = all.iter().map(|i| i["key"].as_u64().unwrap()).collect();
    assert_eq!(keys.len(), all.len(), "a key appears twice");
    let files: BTreeSet<&str> = all.iter().map(|i| i["file"].as_str().unwrap()).collect();
    assert_eq!(files.len(), all.len(), "a file appears twice");

    let set = ImageSet::embedded();
    assert_eq!(set.len(), all.len());
    for entry in &all {
        let key = ImageKey(u16::try_from(entry["key"].as_u64().unwrap()).unwrap());
        let png = set.get(key).unwrap();
        assert_eq!(
            hex(&Sha256::digest(png)),
            entry["sha256"],
            "{}",
            entry["id"]
        );
    }
}

#[test]
fn every_image_names_a_pinned_source_and_a_licence_file_that_exists() {
    for entry in images() {
        let source = entry["source"].as_str().unwrap();
        let pinned = source.starts_with(
            "https://raw.githubusercontent.com/microsoft/fluentui-emoji/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc/assets/",
        ) || source.starts_with("https://unpkg.com/lucide-static@1.61.0/icons/");
        assert!(pinned, "{source}");
        assert_eq!(entry["upstream_sha256"].as_str().unwrap().len(), 64);
        let (licence, file) = match entry["set"].as_str().unwrap() {
            "emoji" => ("MIT", "LICENSES/fluent-emoji-MIT.txt"),
            _ => ("ISC", "LICENSES/lucide-ISC.txt"),
        };
        assert_eq!(entry["licence"], licence);
        assert_eq!(entry["licence_file"], file);
    }
    let fluent =
        std::fs::read_to_string(bundle_dir().join("LICENSES/fluent-emoji-MIT.txt")).unwrap();
    assert!(
        fluent.contains("MIT License") && fluent.contains("Copyright (c) Microsoft Corporation.")
    );
    let lucide = std::fs::read_to_string(bundle_dir().join("LICENSES/lucide-ISC.txt")).unwrap();
    assert!(lucide.contains("ISC License") && lucide.contains("Lucide Icons and Contributors"));
    assert!(lucide.contains("Cole Bemis"), "Feather's MIT notice");
}

/// V6.6b (v6.6bimplementation D-679, TE-43): the big emoji. The manifest's
/// `big` names every `EmojiId` in code order; each file it lists is a PNG of
/// `EMOJI_BIG_PX` a side with the SHA-256 it records, made from the very
/// upstream file the 160 px image of that emoji was made from, and is the
/// file `ImageSet::embedded_big()` gives for that emoji's big key.
#[test]
fn the_big_emoji_equal_their_manifest_and_come_from_the_same_pinned_files() {
    use offcut_scene::images::{BIG_BASE, EMOJI_BIG_PX};

    let big = &manifest()["big"];
    assert_eq!(big["size"], EMOJI_BIG_PX);
    assert_eq!(big["format"], manifest()["format"]);
    let entries = big["images"].as_array().unwrap();
    assert_eq!(entries.len(), 48);
    let ids: Vec<&str> = entries.iter().map(|e| e["id"].as_str().unwrap()).collect();
    assert_eq!(ids, EmojiId::NAMES.to_vec());

    let small = images();
    let set = ImageSet::embedded_big();
    assert_eq!(set.len(), entries.len());
    for (code, (id, entry)) in EmojiId::ALL.iter().zip(entries).enumerate() {
        let name = entry["id"].as_str().unwrap();
        assert_eq!(entry["set"], "emoji_big", "{name}");
        assert_eq!(entry["code"], code, "{name}");
        assert_eq!(entry["key"], ImageKey::of_big_emoji(*id).0, "{name}");
        assert_eq!(
            ImageKey::of_big_emoji(*id).0,
            BIG_BASE + u16::try_from(code).unwrap()
        );
        let file = entry["file"].as_str().unwrap();
        assert_eq!(file, format!("emoji_big/{name}.png"));

        // The file on disk is the one recorded, and the one embedded.
        let bytes = std::fs::read(bundle_dir().join(file)).unwrap();
        assert_eq!(hex(&Sha256::digest(&bytes)), entry["sha256"], "{file}");
        assert_eq!(bytes.len(), entry["bytes"], "{file}");
        let embedded = set.get(ImageKey::of_big_emoji(*id)).unwrap();
        assert_eq!(embedded, bytes.as_slice(), "{file}");

        // 256 x 256, 8-bit RGBA, a shape on transparent.
        let mut reader = png::Decoder::new(std::io::Cursor::new(&bytes))
            .read_info()
            .unwrap();
        let mut data = vec![0; reader.output_buffer_size().unwrap()];
        let info = reader.next_frame(&mut data).unwrap();
        assert_eq!(
            (info.width, info.height, info.color_type, info.bit_depth),
            (
                EMOJI_BIG_PX,
                EMOJI_BIG_PX,
                png::ColorType::Rgba,
                png::BitDepth::Eight
            ),
            "{file}"
        );
        let alpha: Vec<u8> = data.iter().skip(3).step_by(4).copied().collect();
        assert!(alpha.contains(&255), "{file}: no opaque pixel");
        assert!(alpha.contains(&0), "{file}: no transparent pixel");
        // A fully transparent pixel holds no colour.
        let (pixels, _) = data.as_chunks::<4>();
        let mut clear = pixels.iter().filter(|p| p[3] == 0);
        assert!(clear.all(|p| p[..3] == [0, 0, 0]), "{file}");

        // The same pinned source as the 160 px image, byte for byte, and
        // the same licence.
        let before = &small[code];
        assert_eq!(before["id"], entry["id"]);
        assert_eq!(entry["source"], before["source"], "{name}");
        assert_eq!(entry["upstream_sha256"], before["upstream_sha256"]);
        assert_eq!(entry["licence"], "MIT");
        assert_eq!(entry["licence_file"], "LICENSES/fluent-emoji-MIT.txt");
        // Larger than the 160 px file of the same emoji.
        assert!(entry["bytes"].as_u64() > before["bytes"].as_u64(), "{name}");
    }
    // No key of the big set is a key of the 72 images of before.
    let keys: BTreeSet<u64> = small.iter().map(|i| i["key"].as_u64().unwrap()).collect();
    for entry in entries {
        assert!(!keys.contains(&entry["key"].as_u64().unwrap()));
    }
}

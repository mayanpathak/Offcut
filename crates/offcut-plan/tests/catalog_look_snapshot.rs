//! V6.6b (v6.6bimplementation D-663, D-665, DC-28): prompt 4, pinned. Four
//! snapshots, named by `CATALOG_LOOK`: `system_prompt@v4`, `output_schema@v4`
//! and their `-cuts` forms. `catalog_snapshot.rs` and its eight files
//! (`@v1` to `@v3`) are not touched: a change to prompt 4 fails here only.
//! A changed snapshot is read before it is accepted, and named in the
//! changelog.

#![cfg(feature = "prompt")]
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use offcut_plan::prompt::{
    output_schema, output_schema_v3, output_schema_v4, system_prompt, system_prompt_v3,
    system_prompt_v4,
};
use offcut_plan::{CATALOG_LOOK, CATALOG_VERSION, catalog, catalog_look};
use serde_json::json;

fn name(output: &str, cuts: bool) -> String {
    let cuts = if cuts { "-cuts" } else { "" };
    format!("{output}@v{CATALOG_LOOK}{cuts}")
}

#[test]
fn the_system_prompt() {
    insta::assert_snapshot!(name("system_prompt", false), system_prompt_v4(false));
}

#[test]
fn the_system_prompt_with_cuts() {
    insta::assert_snapshot!(name("system_prompt", true), system_prompt_v4(true));
}

#[test]
fn the_output_schema() {
    insta::assert_json_snapshot!(name("output_schema", false), output_schema_v4(false));
}

#[test]
fn the_output_schema_with_cuts() {
    insta::assert_json_snapshot!(name("output_schema", true), output_schema_v4(true));
}

#[test]
fn the_snapshots_are_named_by_catalog_4() {
    assert_eq!(name("system_prompt", false), "system_prompt@v4");
    assert_eq!(name("output_schema", true), "output_schema@v4-cuts");
}

/// P298 (replaces P293's "with no row of its own, prompt 4 is prompt 2 but
/// for the catalog number"): prompt 4 is prompt 2 with catalog 4's own rows
/// after catalog 2's and the look's paragraphs after the finished short's;
/// nothing of prompt 2 is taken out or reordered (prompt 3 likewise, with
/// cuts). The schema is prompt 2's but for the catalog number and the items
/// of catalog 4's own rows, after catalog 2's.
///
/// P310 (D-679): one row of catalog 2 is read differently at catalog 4, the
/// `emoji`'s, whose line and whose `place` in the schema are catalog 4's
/// own (`big` is offered). That is the one line and the one value excepted
/// below; everything else of the older prompt and schema is still required.
#[test]
fn prompt_4_is_prompt_2_with_catalog_4_s_rows_and_the_look_s_text_added() {
    let own = &catalog_look()[catalog().len()..];
    assert!(!own.is_empty(), "catalog 4 has rows of its own");
    for (v4, old) in [
        (system_prompt_v4(false), system_prompt()),
        (system_prompt_v4(true), system_prompt_v3()),
    ] {
        // Every line of the older prompt is in prompt 4, in its order.
        let mut lines = v4.lines();
        for line in old.lines() {
            if line.starts_with("emoji: ") {
                // In its place, as catalog 4 reads it: the three places, big among them.
                let new = lines.find(|new| new.starts_with("emoji: ")).unwrap();
                assert!(new.contains("one of beside, under, big"), "{new}");
                assert!(line.contains("one of beside, under"), "{line}");
                let ends = |row: &str| row.split_once("Anchors:").unwrap().1.to_owned();
                assert_eq!(
                    ends(new).replace("beside, under, big", "beside, under"),
                    ends(line)
                );
                continue;
            }
            assert!(
                lines.any(|new| new == line),
                "a line of the older prompt is missing or moved: {line:?}"
            );
        }
        // What is added: one paragraph a row of its own, and the look's text.
        let added: Vec<&str> = {
            let mut old_lines = old.lines().peekable();
            v4.lines()
                .filter(|line| {
                    let emoji = line.starts_with("emoji: ");
                    if old_lines.peek() == Some(line)
                        || (emoji && old_lines.peek().is_some_and(|l| l.starts_with("emoji: ")))
                    {
                        old_lines.next();
                        false
                    } else {
                        !line.is_empty()
                    }
                })
                .collect()
        };
        assert!(added.iter().any(|line| line.starts_with("Big emoji:")));
        for row in own {
            let starts = format!("{}: ", row.name);
            assert_eq!(
                added
                    .iter()
                    .filter(|line| line.starts_with(&starts))
                    .count(),
                1,
                "{}",
                row.name
            );
        }
        assert!(added.iter().any(|line| line.starts_with("Cards:")));
        // P324: with the transition's row the look's own paragraphs are six: the cards, the
        // big emoji, the end card, the shape frame, the transitions and the text moment.
        assert!(
            added
                .iter()
                .any(|line| line.starts_with("The shape frame:"))
        );
        assert!(added.iter().any(|line| line.starts_with("Transitions:")));
        // QT1 (2026-12-11): and two more, the numbers and the emphasis: eight.
        assert!(added.iter().any(|line| line.starts_with("Numbers:")));
        assert!(
            added
                .iter()
                .any(|line| line.starts_with("Emphasis in a finished short:"))
        );
        assert!(added.len() <= own.len() + 8, "{added:?}");
    }
    for (v4, old) in [
        (output_schema_v4(false), output_schema()),
        (output_schema_v4(true), output_schema_v3()),
    ] {
        assert_eq!(
            v4["properties"]["catalog"],
            json!({ "const": CATALOG_LOOK })
        );
        assert_eq!(
            old["properties"]["catalog"],
            json!({ "const": CATALOG_VERSION })
        );
        let (new_items, old_items) = (
            v4["properties"]["items"]["items"]["oneOf"]
                .as_array()
                .unwrap(),
            old["properties"]["items"]["items"]["oneOf"]
                .as_array()
                .unwrap(),
        );
        for (new, old) in new_items.iter().zip(old_items) {
            if old["properties"]["kind"]["const"] == json!("emoji") {
                const PLACE: &str = "/properties/params/properties/params/properties/place/enum";
                let place = |item: &serde_json::Value| item.pointer(PLACE).cloned().unwrap();
                assert_eq!(place(old), json!(["beside", "under"]));
                assert_eq!(place(new), json!(["beside", "under", "big"]));
                let mut same = new.clone();
                *same.pointer_mut(PLACE).unwrap() = place(old);
                assert_eq!(&same, old);
            } else {
                assert_eq!(new, old);
            }
        }
        let names: Vec<&str> = new_items[old_items.len()..]
            .iter()
            .map(|item| item["properties"]["kind"]["const"].as_str().unwrap())
            .collect();
        let own_names: Vec<&str> = own.iter().map(|row| row.name).collect();
        assert_eq!(names, own_names);
        // Everything else is the older schema's.
        let mut same = v4.clone();
        same["properties"]["catalog"] = old["properties"]["catalog"].clone();
        same["properties"]["items"] = old["properties"]["items"].clone();
        assert_eq!(same, old);
    }
}

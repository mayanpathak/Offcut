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

/// P293's acceptance: with no row of its own yet, prompt 4 differs from
/// prompt 2 only in the catalog number it states (the schema's `catalog`),
/// and with cuts from prompt 3 likewise. This test is for the time before
/// catalog 4's first row: the prompt that adds that row replaces it with what
/// then holds (the first assertion says so when it fails).
#[test]
fn with_no_row_of_its_own_prompt_4_is_prompt_2_but_for_the_catalog_number() {
    assert_eq!(
        catalog_look(),
        catalog(),
        "catalog 4 has a row of its own: replace this test with what now holds"
    );
    // The instructions do not state a catalog number: they are the same text.
    assert_eq!(system_prompt_v4(false), system_prompt());
    assert_eq!(system_prompt_v4(true), system_prompt_v3());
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
        let mut same = v4.clone();
        same["properties"]["catalog"] = old["properties"]["catalog"].clone();
        assert_eq!(same, old);
        // The same bytes too, once the number is put back.
        let (v4, old) = (v4.to_string(), old.to_string());
        assert_eq!(v4.replace("\"const\":4", "\"const\":2"), old);
    }
}

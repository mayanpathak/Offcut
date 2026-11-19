#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
//! TS §44.3, plan §12.6 (P234): the `Assembly` is read in exactly four
//! places. Recording time reaches source time only through `to_source`
//! (INV-27), and a source time reaches a file only through `SourceMedia`.
//!
//! - In Rust, the calls of the door (`.to_source(`, `.file_at(`,
//!   `SourceMedia::whole` / `from_files`) outside `offcut-types`, which
//!   defines them, are in `cuts_api.rs` alone: the render session's
//!   `source_position`, `use_whole` and `use_short`, and `join_points`'
//!   joins.
//! - On the page, `source_position` is asked only by `source-position.ts`
//!   (`video-source.ts`' door), and `load-render.ts` declares it.
//! - The four readers say so: `source-position.ts`, `export-loop.ts` and
//!   `prepare-short.ts` name `to_source` or `SourceMedia`; `cuts_api.rs` and
//!   `scene_api.rs` hand the scene its `join_points`.
//! - No other source of the page names `to_source` or `SourceMedia`, apart
//!   from the two files that declare the session's calls and the worker
//!   protocol's types.

use std::path::{Path, PathBuf};

fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

/// Every file under `dir` with one of `exts`, its path relative to the repository.
fn files(dir: &Path, exts: &[&str], out: &mut Vec<(String, String)>) {
    for entry in std::fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            files(&path, exts, out);
        } else if exts
            .iter()
            .any(|e| path.extension().is_some_and(|x| x == *e))
        {
            let rel = path
                .strip_prefix(root())
                .unwrap()
                .to_string_lossy()
                .replace('\\', "/");
            out.push((rel, std::fs::read_to_string(&path).unwrap()));
        }
    }
}

/// The lines that are code: not a `//` comment, and in Rust above the inline tests.
fn code(text: &str) -> Vec<&str> {
    let end = text.find("#[cfg(test)]").unwrap_or(text.len());
    text.get(..end)
        .unwrap_or(text)
        .lines()
        .filter(|l| {
            let t = l.trim_start();
            !(t.starts_with("//") || t.starts_with('*') || t.starts_with("/*"))
        })
        .collect()
}

/// `word` in `text`, not as part of a longer name (`SourceMediaReader` is not `SourceMedia`).
fn whole_word(text: &str, word: &str) -> bool {
    let ident = |c: char| c.is_ascii_alphanumeric() || c == '_';
    text.match_indices(word).any(|(at, _)| {
        let before = text.get(..at).and_then(|t| t.chars().next_back());
        let after = text.get(at + word.len()..).and_then(|t| t.chars().next());
        !before.is_some_and(ident) && !after.is_some_and(ident)
    })
}

fn is_test(path: &str) -> bool {
    path.contains("/tests/") || path.ends_with(".test.ts") || path.ends_with(".test.tsx")
}

#[test]
fn rust_reaches_the_door_only_in_cuts_api() {
    let mut all = Vec::new();
    files(&root().join("crates"), &["rs"], &mut all);
    let door = [
        ".to_source(",
        ".file_at(",
        "SourceMedia::whole",
        "SourceMedia::from_files",
    ];
    let mut found: Vec<String> = all
        .iter()
        .filter(|(path, _)| !is_test(path) && !path.starts_with("crates/offcut-types/"))
        .filter(|(_, text)| {
            code(text)
                .iter()
                .any(|l| door.iter().any(|d| l.contains(d)))
        })
        .map(|(path, _)| path.clone())
        .collect();
    found.sort();
    assert_eq!(found, ["crates/offcut-wasm-render/src/cuts_api.rs"]);
}

#[test]
fn the_page_asks_the_position_in_one_place() {
    let mut all = Vec::new();
    files(&root().join("web/src"), &["ts", "tsx"], &mut all);
    let mut asking: Vec<String> = all
        .iter()
        .filter(|(path, _)| {
            !is_test(path) && !path.starts_with("web/src/gen/") && !path.contains("/wasm/pkg/")
        })
        .filter(|(_, text)| code(text).iter().any(|l| l.contains("source_position(")))
        .map(|(path, _)| path.clone())
        .collect();
    asking.sort();
    assert_eq!(
        asking,
        [
            "web/src/wasm/load-render.ts",
            "web/src/workers/render/source-position.ts"
        ]
    );
}

#[test]
fn exactly_the_four_readers_name_the_door() {
    let mut all = Vec::new();
    files(&root().join("web/src"), &["ts", "tsx"], &mut all);
    let named = |text: &str| whole_word(text, "to_source") || whole_word(text, "SourceMedia");
    let mut naming: Vec<String> = all
        .iter()
        .filter(|(path, _)| {
            !is_test(path) && !path.starts_with("web/src/gen/") && !path.contains("/wasm/pkg/")
        })
        .filter(|(_, text)| named(text))
        .map(|(path, _)| path.clone())
        .collect();
    naming.sort();
    // Sorted: the readers (prepare-short.ts, export-loop.ts, source-position.ts)
    // and the two declarations (load-render.ts, the session's calls;
    // protocol.ts, the worker protocol's types).
    assert_eq!(
        naming,
        [
            "web/src/usecases/prepare-short.ts",
            "web/src/wasm/load-render.ts",
            "web/src/workers/protocol.ts",
            "web/src/workers/render/export-loop.ts",
            "web/src/workers/render/source-position.ts",
        ]
    );
    let read = |p: &str| std::fs::read_to_string(root().join(p)).unwrap();
    for rust in [
        "crates/offcut-wasm-render/src/cuts_api.rs",
        "crates/offcut-wasm-render/src/scene_api.rs",
    ] {
        assert!(
            read(rust).contains("join_points"),
            "{rust} hands the scene no join_points"
        );
    }
}

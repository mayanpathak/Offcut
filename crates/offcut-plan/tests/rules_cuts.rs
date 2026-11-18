//! D-518's rules cuts and F-11's backfill (v6.3 plan §7.3, §7.4, D-535,
//! DC-21): over the 31 labelled transcripts `validate_clip` drops none of the
//! rules' cuts; the pause fixture's 5 s pause keeps 400 ms; never `Words`;
//! density and share are applied by the producer; a model plan gains the
//! rules' cuts it left alone, and the stored plan reproduces them.

use std::collections::BTreeMap;
use std::path::PathBuf;

use offcut_detect::{DetectorConfig, detect};
use offcut_plan::{
    CATALOG_VERSION, DropReason, PlanConfig, ValidPlan, backfill_rules_cuts, from_rules,
    from_rules_cuts, validate_clip,
};
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{Cut, DurMs, EditPlan, PlanSource, Prosody, Transcript, WordIdx, WordProsody};
use serde_json::Value;

fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

struct Labelled {
    name: String,
    t: Transcript,
    p: Prosody,
    edits: BTreeMap<WordIdx, String>,
}

/// A written file timed as the labelled tests time it (v3implementation
/// §17.5): words of 150-700 ms by letters, 80 ms apart, 400 ms after a stop.
fn written(sentences: &[Value]) -> Option<(Vec<RawWord>, Prosody)> {
    let (mut raw, mut per_word, mut at) = (Vec::new(), Vec::new(), 500u32);
    for text in sentences {
        for piece in text.as_str()?.split_whitespace() {
            let stressed = piece.starts_with('*')
                && piece.trim_end_matches(['.', ',', '?', '!']).ends_with('*');
            let word = piece.replace('*', "");
            let letters =
                u32::try_from(word.chars().filter(|c| c.is_alphanumeric()).count()).ok()?;
            let length = (120 + 45 * letters).clamp(150, 700);
            let z = if stressed { 2.0 } else { 0.0 };
            per_word.push(WordProsody {
                energy_z: z,
                pitch_z: z,
            });
            at += length;
            let pause = if word.ends_with(['.', '?', '!']) {
                400
            } else {
                80
            };
            raw.push(RawWord {
                text: word,
                start_ms: at - length,
                end_ms: at,
                confidence: 1.0,
            });
            at += pause;
        }
    }
    Some((raw, Prosody { per_word }))
}

fn recognized(json: &Value) -> Option<(Vec<RawWord>, Prosody)> {
    let raw = json
        .get("words")?
        .as_array()?
        .iter()
        .map(|w| {
            Some(RawWord {
                text: w.get("text")?.as_str()?.to_owned(),
                start_ms: u32::try_from(w.get("startMs")?.as_u64()?).ok()?,
                end_ms: u32::try_from(w.get("endMs")?.as_u64()?).ok()?,
                confidence: w.get("confidence")?.as_f64()? as f32,
            })
        })
        .collect::<Option<Vec<_>>>()?;
    Some((
        raw,
        serde_json::from_value(json.get("prosody")?.clone()).ok()?,
    ))
}

fn labelled_file(path: &PathBuf) -> Option<Labelled> {
    let json: Value = serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()?;
    let (raw, p) = match json.get("source")?.as_str()? {
        "written" => written(json.get("sentences")?.as_array()?)?,
        "asr" => recognized(&json)?,
        _ => return None,
    };
    let mut edits = BTreeMap::new();
    if let Some(map) = json.get("edits").and_then(Value::as_object) {
        for (word, text) in map {
            edits.insert(WordIdx::new(word.parse().ok()?), text.as_str()?.to_owned());
        }
    }
    Some(Labelled {
        name: path.file_stem()?.to_string_lossy().into_owned(),
        t: normalize_transcript(raw, "labelled"),
        p,
        edits,
    })
}

fn labelled() -> Option<Vec<Labelled>> {
    let mut paths: Vec<PathBuf> = std::fs::read_dir(root().join("fixtures/labeled"))
        .ok()?
        .filter_map(|entry| entry.ok().map(|e| e.path()))
        .filter(|path| path.extension().is_some_and(|ext| ext == "json"))
        .collect();
    paths.sort();
    paths.iter().map(labelled_file).collect()
}

/// `speech_20s_long_pause.mp4` as `fixtures/speech/README.md` derives it from
/// the reference clip: its 9.160-14.160 s, 5 s of room tone, then its
/// 18.100-28.100 s. The words are the reference clip's as recognized in the
/// committed cloud fixture (`speech_60s_portrait.json`, which starts at the
/// reference clip's 0.960 s); a word belongs to a piece when its middle does.
fn pause_fixture() -> Option<Transcript> {
    let path = root().join("web/tests-e2e/fixtures/cloud/speech_60s_portrait.json");
    let json: Value = serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()?;
    let pieces: [(u32, u32, u32); 2] = [(9_160, 14_160, 0), (18_100, 28_100, 10_000)];
    let mut raw = Vec::new();
    for w in json.get("words")?.as_array()? {
        let start = u32::try_from(w.get("start_ms")?.as_u64()?).ok()? + 960;
        let end = u32::try_from(w.get("end_ms")?.as_u64()?).ok()? + 960;
        let middle = (start + end) / 2;
        for (from, to, at) in pieces {
            if (from..to).contains(&middle) {
                raw.push(RawWord {
                    text: w.get("text")?.as_str()?.to_owned(),
                    start_ms: start.max(from) - from + at,
                    end_ms: end.min(to) - from + at,
                    confidence: 1.0,
                });
            }
        }
    }
    Some(normalize_transcript(raw, "cloud"))
}
const PAUSE_D: u32 = 20_000;

/// `n` words of `len` ms with `pause` ms between them, from 1 s.
fn even(n: u32, len: u32, pause: u32) -> Transcript {
    let raw = (0..n)
        .map(|i| RawWord {
            text: format!("word{i}"),
            start_ms: 1_000 + i * (len + pause),
            end_ms: 1_000 + i * (len + pause) + len,
            confidence: 1.0,
        })
        .collect();
    normalize_transcript(raw, "test")
}

fn end_of(t: &Transcript) -> u32 {
    t.words.last().map_or(0, |w| w.end_ms.get())
}

fn check(plan: EditPlan, t: &Transcript, d: u32) -> Option<(ValidPlan, Vec<DropReason>)> {
    let (valid, dropped) = validate_clip(
        plan,
        t,
        &BTreeMap::new(),
        &PlanConfig::default(),
        DurMs::new(d),
    )
    .ok()?;
    Some((valid, dropped.iter().map(|x| x.reason).collect()))
}

fn removed(valid: &ValidPlan) -> u32 {
    valid
        .cuts()
        .iter()
        .map(|c| c.removes.end.get() - c.removes.start.get())
        .sum()
}

fn gap(after: u32, keep: u32) -> Cut {
    Cut::Gap {
        after: WordIdx::new(after),
        keep: DurMs::new(keep),
    }
}

fn model(cuts: Vec<Cut>) -> EditPlan {
    EditPlan {
        source: PlanSource::Model {
            provider: "test".to_owned(),
            model: "test".to_owned(),
        },
        cuts,
        ..EditPlan::empty_rules(CATALOG_VERSION)
    }
}

#[test]
fn validation_drops_no_rules_cut_of_the_labelled_set() {
    let files = labelled().unwrap();
    assert_eq!(files.len(), 31, "the labelled set");
    let mut cuts = 0;
    for file in &files {
        let events = detect(&file.t, &file.p, &file.edits, &DetectorConfig::default());
        let d = end_of(&file.t) + 1_000;
        let plan = from_rules_cuts(&events, &file.t, DurMs::new(d));
        assert_eq!(
            plan.items,
            from_rules(&events, &file.t).items,
            "{}",
            file.name
        );
        assert!(
            !plan.cuts.iter().any(|c| matches!(c, Cut::Words { .. })),
            "{}: a Words cut",
            file.name
        );
        let count = plan.cuts.len();
        let (valid, dropped) = validate_clip(
            plan,
            &file.t,
            &file.edits,
            &PlanConfig::default(),
            DurMs::new(d),
        )
        .unwrap();
        assert_eq!(dropped, [], "{}", file.name);
        assert_eq!(valid.cuts().len(), count, "{}", file.name);
        // Every file starts after 250 ms and has 1 s after its last word.
        assert!(count >= 2, "{}: {count} cuts", file.name);
        cuts += count;
    }
    assert!(cuts >= 62);
}

#[test]
fn the_pause_fixture_keeps_400_ms_of_its_5_s_pause() {
    let t = pause_fixture().unwrap();
    // "…editing by hand." then 5 s of room tone, then "slow part was always…".
    let hand = t.words.iter().position(|w| w.text == "hand.").unwrap();
    assert_eq!(t.words.get(hand + 1).map(|w| w.text.as_str()), Some("slow"));
    let pause = t.words[hand + 1].start_ms.get() - t.words[hand].end_ms.get();
    assert!((5_000..6_000).contains(&pause), "{pause}");

    let plan = from_rules_cuts(&[], &t, DurMs::new(PAUSE_D));
    assert!(
        plan.cuts.contains(&gap(hand as u32, 400)),
        "{:?}",
        plan.cuts
    );
    let (valid, dropped) = check(plan, &t, PAUSE_D).unwrap();
    assert_eq!(dropped, []);
    let cut = valid
        .cuts()
        .iter()
        .find(|c| c.key.as_str() == format!("gap:{hand}"))
        .unwrap();
    // What stays of the pause: 400 ms, 200 on each side.
    let len = cut.removes.end.get() - cut.removes.start.get();
    assert_eq!(pause - len, 400);
    assert_eq!(cut.removes.start.get(), t.words[hand].end_ms.get() + 200);
    assert!(
        !valid
            .cuts()
            .iter()
            .any(|c| matches!(c.cut, Cut::Words { .. }))
    );
}

#[test]
fn pauses_under_1_2_s_are_left_and_the_keeps_are_the_minimums() {
    let t = even(6, 400, 1_199);
    let plan = from_rules_cuts(&[], &t, DurMs::new(end_of(&t) + 400));
    // The first word at 1 s: a lead; 400 ms after the last word: no trail.
    assert_eq!(
        plan.cuts,
        [Cut::Lead {
            keep: DurMs::new(250)
        }]
    );
    // Pauses of exactly 1,200 ms are shortened; a trail of 401 ms is cut.
    let t = even(8, 1_500, 1_200);
    let plan = from_rules_cuts(&[], &t, DurMs::new(end_of(&t) + 401));
    let mut want = vec![Cut::Lead {
        keep: DurMs::new(250),
    }];
    want.extend((0..7).map(|k| gap(k, 400)));
    want.push(Cut::Trail {
        keep: DurMs::new(400),
    });
    assert_eq!(plan.cuts, want);
    // No words, no cuts.
    let empty = even(0, 400, 1_200);
    assert_eq!(from_rules_cuts(&[], &empty, DurMs::new(5_000)).cuts, []);
}

#[test]
fn pauses_every_1_3_s_keep_only_cuts_1_5_s_apart() {
    // Words of 300 ms, pauses of 1,300 ms: neighbouring cuts would be 700 ms
    // apart (200 + 300 + 200); every other one is kept.
    let t = even(20, 300, 1_300);
    let d = end_of(&t) + 1_000;
    let plan = from_rules_cuts(&[], &t, DurMs::new(d));
    let (valid, dropped) = check(plan, &t, d).unwrap();
    assert_eq!(dropped, []);
    let gaps: Vec<_> = valid
        .cuts()
        .iter()
        .filter(|c| matches!(c.cut, Cut::Gap { .. }))
        .map(|c| c.removes)
        .collect();
    assert_eq!(gaps.len(), 10, "19 pauses, every other one");
    for pair in gaps.windows(2) {
        assert!(pair[1].start.get() - pair[0].end.get() >= 1_500, "{pair:?}");
    }
}

#[test]
fn a_clip_over_the_share_keeps_cuts_up_to_it() {
    // Words of 1,200 ms, pauses of 3,000 ms: each cut removes 2,600 of every
    // 4,200 ms (62%); the producer keeps cuts in order while the total stays
    // within 40%, and validation keeps every one of them.
    let t = even(10, 1_200, 3_000);
    let d = end_of(&t) + 300;
    let plan = from_rules_cuts(&[], &t, DurMs::new(d));
    let count = plan.cuts.len();
    assert!((1..10).contains(&count), "{count}");
    let (valid, dropped) = check(plan, &t, d).unwrap();
    assert_eq!(dropped, []);
    assert_eq!(valid.cuts().len(), count);
    assert!(u64::from(removed(&valid)) * 1_000 <= 400 * u64::from(d));
    // One more 2,600 ms cut would take it over.
    assert!(u64::from(removed(&valid) + 2_600) * 1_000 > 400 * u64::from(d));
}

#[test]
fn a_clip_near_the_share_stays_under_it_with_every_cut() {
    // Words of 1,100 ms, pauses of 1,300: each cut removes 900 of every
    // 2,400 ms; with the lead (750) and the trail (100), 10,750 of 29,000 ms
    // (37%): every candidate kept, under the 40%.
    let t = even(12, 1_100, 1_300);
    let d = end_of(&t) + 500;
    let plan = from_rules_cuts(&[], &t, DurMs::new(d));
    assert_eq!(plan.cuts.len(), 13);
    let (valid, dropped) = check(plan, &t, d).unwrap();
    assert_eq!(dropped, []);
    assert_eq!(removed(&valid), 10_750);
    assert!(u64::from(removed(&valid)) * 1_000 <= 400 * u64::from(d));
    assert!(u64::from(removed(&valid)) * 1_000 >= 350 * u64::from(d));
}

// F-11 (D-535).

fn rules_of(t: &Transcript, d: u32) -> EditPlan {
    from_rules_cuts(&[], t, DurMs::new(d))
}

#[test]
fn backfill_adds_the_rules_cuts_the_model_left_alone() {
    let t = even(6, 1_500, 2_000);
    let d = end_of(&t) + 1_000;
    let rules = rules_of(&t, d);
    let merged = backfill_rules_cuts(model(vec![gap(2, 600)]), &rules);
    // The model's cut first, then the rules' in their order, gap:2 skipped.
    let mut want = vec![gap(2, 600)];
    want.extend(rules.cuts.iter().filter(|c| **c != gap(2, 400)).cloned());
    assert_eq!(merged.cuts, want);
    assert!(matches!(merged.source, PlanSource::Model { .. }));
}

#[test]
fn backfill_a_keep_gap_vetoes_the_rules_gap() {
    let t = even(6, 1_500, 2_000);
    let d = end_of(&t) + 1_000;
    let rules = rules_of(&t, d);
    let merged = backfill_rules_cuts(
        model(vec![Cut::KeepGap {
            after: WordIdx::new(3),
        }]),
        &rules,
    );
    assert!(!merged.cuts.contains(&gap(3, 400)));
    assert!(merged.cuts.contains(&gap(1, 400)));
    let (valid, dropped) = check(merged, &t, d).unwrap();
    assert_eq!(dropped, []);
    assert!(!valid.cuts().iter().any(|c| c.key.as_str() == "gap:3"));
}

#[test]
fn backfill_the_models_own_cut_wins_at_a_key() {
    let t = even(6, 1_500, 2_000);
    let d = end_of(&t) + 1_000;
    let own = Cut::Trail {
        keep: DurMs::new(700),
    };
    let merged = backfill_rules_cuts(model(vec![own.clone()]), &rules_of(&t, d));
    let trails: Vec<&Cut> = merged
        .cuts
        .iter()
        .filter(|c| matches!(c, Cut::Trail { .. }))
        .collect();
    assert_eq!(trails, [&own]);
}

#[test]
fn backfill_the_stored_plan_reproduces_its_cuts() {
    let t = even(8, 1_500, 2_000);
    let d = end_of(&t) + 1_000;
    let merged = backfill_rules_cuts(model(vec![gap(4, 300)]), &rules_of(&t, d));
    let stored = serde_json::to_string(&merged).unwrap();
    let read: EditPlan = serde_json::from_str(&stored).unwrap();
    assert_eq!(read, merged);
    let (now, now_dropped) = check(merged, &t, d).unwrap();
    let (later, later_dropped) = check(read, &t, d).unwrap();
    assert_eq!(now.cuts(), later.cuts());
    assert_eq!(now_dropped, later_dropped);
    assert!(now.cuts().len() >= 8);
}

#[test]
fn backfill_density_and_share_run_over_the_union() {
    // Pauses of 2,000 ms between words of 500: neighbouring cuts are 900 ms
    // apart, so the rules keep gap:0, gap:2, gap:4, gap:6. The model cuts
    // pause 1 and comes first in the plan; density reads time, not plan
    // order: the rules' gap:0 is earlier, and the model's gap:1 is too close.
    let t = even(8, 500, 2_000);
    let d = end_of(&t) + 1_000;
    let rules = rules_of(&t, d);
    assert!(rules.cuts.contains(&gap(0, 400)) && !rules.cuts.contains(&gap(1, 400)));
    let merged = backfill_rules_cuts(model(vec![gap(1, 400)]), &rules);
    assert_eq!(merged.cuts.first(), Some(&gap(1, 400)), "model cuts first");
    let (valid, dropped) = check(merged, &t, d).unwrap();
    assert_eq!(dropped, [DropReason::TooClose]);
    assert!(!valid.cuts().iter().any(|c| c.key.as_str() == "gap:1"));
    // Whatever survives obeys the density over the union.
    let gaps: Vec<_> = valid
        .cuts()
        .iter()
        .filter(|c| matches!(c.cut, Cut::Gap { .. }))
        .map(|c| c.removes)
        .collect();
    for pair in gaps.windows(2) {
        assert!(pair[1].start.get() - pair[0].end.get() >= 1_500);
    }
    // And the share: a model asking for every pause of a 62% clip loses all.
    let t = even(10, 1_200, 3_000);
    let d = end_of(&t) + 300;
    let greedy = model((0..9).map(|k| gap(k, 400)).collect());
    let merged = backfill_rules_cuts(greedy, &rules_of(&t, d));
    let (valid, dropped) = check(merged, &t, d).unwrap();
    assert!(valid.cuts().is_empty());
    assert!(dropped.iter().all(|r| *r == DropReason::OverLimit));
}

#[test]
fn backfill_with_no_rules_cuts_changes_nothing() {
    let plan = model(vec![gap(1, 400)]);
    let rules = EditPlan::empty_rules(CATALOG_VERSION);
    assert_eq!(backfill_rules_cuts(plan.clone(), &rules), plan);
}

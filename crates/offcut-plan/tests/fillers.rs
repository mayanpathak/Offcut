//! App (D-1257): which filler words leave a clip, and how gently.

#[cfg(test)]
mod fillers {
    use std::collections::{BTreeMap, BTreeSet};

    use offcut_plan::fillers::{with_fillers, written_fillers};
    use offcut_plan::{CATALOG_VERSION, PlanConfig, ValidCut, validate_clip};
    use offcut_types::{
        Cut, CutKey, CutWhy, DurMs, EditPlan, PlanSource, Transcript, WordIdx, WordRange,
    };
    use serde_json::json;

    /// Words of 300 ms; a number is the pause before the next word (else 50 ms).
    fn said(parts: &[(&str, u32)]) -> Transcript {
        let mut at = 500;
        let words: Vec<_> = parts
            .iter()
            .map(|(text, pause)| {
                let start = at;
                at += 300 + pause;
                json!({ "text": text, "start_ms": start, "end_ms": start + 300, "confidence": 1.0 })
            })
            .collect();
        let n = words.len();
        serde_json::from_value(json!({
            "words": words,
            "sentences": [{ "words": { "start": 0, "end": n }, "start_ms": 500, "end_ms": at }],
            "numbers": [], "model_version": "test",
        }))
        .unwrap()
    }

    /// `text` as words, 50 ms apart.
    fn talk(text: &str) -> Transcript {
        said(&text.split(' ').map(|w| (w, 50)).collect::<Vec<_>>())
    }

    fn found(text: &str) -> Vec<(u32, u32)> {
        written_fillers(&talk(text))
            .iter()
            .map(|r| (r.start.get(), r.end.get()))
            .collect()
    }

    fn gap(after: u32, keep: u32) -> Cut {
        Cut::Gap {
            after: WordIdx::new(after),
            keep: DurMs::new(keep),
        }
    }

    fn words(start: u32, end: u32) -> Cut {
        Cut::Words {
            range: WordRange {
                start: WordIdx::new(start),
                end: WordIdx::new(end),
            },
            why: CutWhy::FalseStart,
        }
    }

    const CLIP: DurMs = DurMs::new(30_000);

    fn cuts_of(t: &Transcript, given: &[Cut], without: &[&str]) -> Vec<ValidCut> {
        let plan = EditPlan {
            cuts: given.to_vec(),
            ..EditPlan::empty_rules(CATALOG_VERSION)
        };
        let (valid, _) =
            validate_clip(plan, t, &BTreeMap::new(), &PlanConfig::default(), CLIP).unwrap();
        let without: BTreeSet<CutKey> = without
            .iter()
            .map(|k| serde_json::from_value(json!(k)).unwrap())
            .collect();
        with_fillers(&valid, given, t, CLIP, &without)
    }

    fn keys(cuts: &[ValidCut]) -> Vec<&str> {
        cuts.iter().map(|c| c.key.as_str()).collect()
    }

    #[test]
    fn the_sounds_of_thinking_are_fillers_and_side_by_side_they_are_one() {
        assert_eq!(found("So um I think uh, erm it works"), [(1, 2), (4, 6)]);
        assert_eq!(found("Um, hello there. Hmm, right."), [(0, 1), (3, 4)]);
    }

    #[test]
    fn what_only_looks_like_one_stays() {
        for text in [
            "He went to the ER last night",
            "It is 5 um thick",
            "Hmm? What did you say",
            "An umbrella and a hum",
        ] {
            assert_eq!(found(text), [], "{text}");
        }
    }

    #[test]
    fn you_know_and_i_mean_go_only_where_they_stand_apart() {
        assert_eq!(found("It was, you know, a hard year"), [(2, 4)]);
        assert_eq!(found("It is over. I mean, it was close"), [(3, 5)]);
        for text in [
            "As you know, it was hard",
            "Do you know the answer",
            "What I mean, is this",
            "If you know, you know. Right",
            "You know what I did",
        ] {
            assert_eq!(found(text), [], "{text}");
        }
    }

    #[test]
    fn a_breath_stays_where_the_filler_was() {
        // 600 ms, "um", 500 ms: of the 1,100 ms of pause 350 stay, half on each side.
        let t = said(&[
            ("It", 50),
            ("is", 600),
            ("um", 500),
            ("hard", 50),
            ("work", 50),
        ]);
        let cuts = cuts_of(&t, &[], &[]);
        assert_eq!(keys(&cuts), ["words:2"]);
        // "is" ends at 1,150; "hard" starts at 2,550.
        let removes = cuts.first().unwrap().removes;
        assert_eq!((removes.start.get(), removes.end.get()), (1_325, 2_375));
        // Short pauses are left as they are: only the word goes.
        let t = said(&[("It", 50), ("is", 100), ("um", 100), ("hard", 50)]);
        let removes = cuts_of(&t, &[], &[]).first().unwrap().removes;
        assert_eq!((removes.start.get(), removes.end.get()), (1_250, 1_550));
    }

    #[test]
    fn a_pause_that_is_meant_keeps_its_length() {
        let t = said(&[("It", 50), ("is", 600), ("um", 500), ("hard", 50)]);
        let kept = Cut::KeepGap {
            after: WordIdx::new(1),
        };
        let removes = cuts_of(&t, &[kept], &[]).first().unwrap().removes;
        assert_eq!((removes.start.get(), removes.end.get()), (1_750, 2_050));
    }

    #[test]
    fn a_pause_cut_beside_a_filler_gives_way_and_comes_back_with_it() {
        let t = said(&[
            ("It", 50),
            ("is", 800),
            ("um", 700),
            ("hard", 50),
            ("work", 50),
        ]);
        let given = [gap(1, 200)];
        assert_eq!(keys(&cuts_of(&t, &given, &[])), ["words:2"]);
        assert_eq!(keys(&cuts_of(&t, &given, &["words:2"])), ["gap:1"]);
    }

    #[test]
    fn two_joins_are_never_near_each_other() {
        // Fillers 700 ms apart: the first goes, the second stays.
        let t = talk("So um well uh this is a long enough thing to say and uh that is it");
        assert_eq!(keys(&cuts_of(&t, &[], &[])), ["words:1", "words:13"]);
    }

    #[test]
    fn the_plans_own_words_go_by_the_same_rules_and_never_twice() {
        let t = talk("we we did um it all in one go and then we we left the place at last");
        let given = [words(0, 1), words(3, 4), words(11, 12)];
        let cuts = cuts_of(&t, &given, &[]);
        assert_eq!(keys(&cuts), ["words:0", "words:11"]);
    }

    #[test]
    fn a_clip_full_of_them_keeps_most_and_one_of_nothing_else_keeps_all() {
        let every: Vec<(&str, u32)> = (0..14).flat_map(|_| [("um", 900), ("word", 900)]).collect();
        let t = said(&every);
        let cuts = cuts_of(&t, &[], &[]);
        let taken: u32 = cuts
            .iter()
            .map(|c| c.removes.end.get() - c.removes.start.get())
            .sum();
        assert!(!cuts.is_empty() && taken <= CLIP.get() / 10, "{taken} ms");
        assert_eq!(keys(&cuts_of(&talk("Um uh"), &[], &[])), [] as [&str; 0]);
    }

    /// (P514) The title and the end card belong to the whole clip: they cover every word and hold none.
    #[test]
    fn an_end_card_does_not_keep_the_fillers_in() {
        let t = said(&[
            ("I", 50),
            ("tried", 400),
            ("um", 400),
            ("everything", 50),
            ("so", 50),
            ("follow", 50),
            ("me", 50),
            ("today", 50),
        ]);
        let of = |items: serde_json::Value| {
            let mut plan = EditPlan {
                source: PlanSource::Model {
                    provider: "test".into(),
                    model: "test".into(),
                },
                items: serde_json::from_value(items).unwrap(),
                ..EditPlan::empty_rules(CATALOG_VERSION)
            };
            plan.extras.hook = Some(serde_json::from_value(json!("I tried everything")).unwrap());
            let config = PlanConfig::for_catalog(4);
            let (valid, dropped) =
                validate_clip(plan, &t, &BTreeMap::new(), &config, CLIP).unwrap();
            assert!(dropped.is_empty(), "{dropped:?}");
            let cuts = with_fillers(&valid, &[], &t, CLIP, &BTreeSet::new());
            (valid.items().len(), keys(&cuts).join(" "))
        };
        let item = |id: &str, kind: &str, end: u32, params: serde_json::Value| {
            json!({ "id": id, "kind": kind, "anchors": { "start": 0, "end": end },
                "params": { "kind": kind, "params": params }, "confidence": null })
        };
        let title = item("1", "hook_title", 8, json!({ "accent": 1 }));
        let card = item("2", "end_card", 8, json!({ "cta": "follow me today" }));
        assert_eq!(of(json!([])).1, "words:2");
        assert_eq!(of(json!([title, card])), (2, "words:2".to_owned()));
    }
}

//! (App; docs/app D-1015, D-1017, §6.8b) One video: the spec of a recording
//! that is not cut into shorts. It is one part over the whole source, so its
//! recording time is the source's own time, and the silence at its start and
//! end is taken off by today's `Lead` and `Trail` cuts, which the person can
//! take back. No request leaves the device for it. Deterministic.

use offcut_types::{
    Assembly, DurMs, Part, PartRole, SentenceIdx, SentenceRange, ShortId, ShortSpec, SourceMs,
    SourceSpan, Transcript, Word,
};

use crate::shorts::spec_from_pick;
use crate::shorts_pick::PickRefused;

/// The one spec of a source of `source_duration`, whose master transcript is
/// `t`, under the id `id`; its title is its first words, as an untitled
/// pick's is. Refused: a source longer than `limit`, one in which nothing
/// was said, and one of no length.
pub fn pick_one_video(
    t: &Transcript,
    source_duration: DurMs,
    id: ShortId,
    limit: DurMs,
) -> Result<ShortSpec, PickRefused> {
    if source_duration > limit {
        return Err(PickRefused::TooLong);
    }
    if t.words.is_empty() || t.sentences.is_empty() {
        return Err(PickRefused::TooFewWords);
    }
    let whole = Part {
        src: SourceSpan {
            start: SourceMs::new(0),
            end: SourceMs::new(source_duration.get()),
        },
        role: PartRole::Body,
    };
    let assembly = Assembly::with_limit(vec![whole], source_duration, limit)
        .map_err(|_| PickRefused::Outside)?;
    let count = u32::try_from(t.sentences.len()).map_err(|_| PickRefused::Outside)?;
    let all = SentenceRange {
        start: SentenceIdx::new(0),
        end: SentenceIdx::new(count),
    };
    let said: Vec<&Word> = t.words.iter().collect();
    Ok(spec_from_pick(id, None, &said, assembly, all))
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::indexing_slicing)]
mod tests {
    use offcut_text::{RawWord, normalize_transcript, rebase_transcript};
    use offcut_types::{MAX_SHORT_DURATION, ONE_VIDEO_MAX, PlanSource};

    use super::*;

    /// Words of 300 ms, one a second, from `first` ms on; every eighth ends its sentence.
    fn talk(count: u32, first: u32) -> Transcript {
        let words = (0..count)
            .map(|i| RawWord {
                text: if i % 8 == 7 { "done." } else { "talk" }.to_owned(),
                start_ms: first + i * 1_000,
                end_ms: first + i * 1_000 + 300,
                confidence: 1.0,
            })
            .collect();
        normalize_transcript(words, "test")
    }

    fn one(t: &Transcript, duration: u32) -> Result<ShortSpec, PickRefused> {
        pick_one_video(t, DurMs::new(duration), ShortId::new(0), ONE_VIDEO_MAX)
    }

    #[test]
    fn the_whole_recording_is_one_part_with_its_silent_start_and_end() {
        // Said from 6 s to 126.3 s, in a recording of 140 s.
        let t = talk(121, 6_000);
        let spec = one(&t, 140_000).unwrap();
        let parts = spec.assembly().parts();
        assert_eq!(parts.len(), 1);
        assert_eq!(parts[0].src.start, SourceMs::new(0));
        assert_eq!(parts[0].src.end, SourceMs::new(140_000));
        assert_eq!(spec.assembly().duration(), DurMs::new(140_000));
        assert_eq!(spec.assembly().source_duration(), DurMs::new(140_000));
        // Every word stays, at its own time.
        assert_eq!(rebase_transcript(&t, spec.assembly()), t);
        // Every sentence, by the rules, with the words' own start as its title.
        assert_eq!(spec.ranges().len(), 1);
        assert_eq!(spec.ranges()[0].end.get() as usize, t.sentences.len());
        assert_eq!(spec.source(), &PlanSource::Rules);
        assert!(
            spec.title()
                .as_str()
                .to_lowercase()
                .starts_with("talk talk")
        );
    }

    #[test]
    fn its_assembly_is_read_back_from_a_row_of_the_page() {
        for duration in [90_001, 180_000, 300_000] {
            let spec = one(&talk(80, 0), duration).unwrap();
            let json = serde_json::to_string(spec.assembly()).unwrap();
            assert_eq!(
                &serde_json::from_str::<Assembly>(&json).unwrap(),
                spec.assembly()
            );
        }
    }

    #[test]
    fn above_the_limit_without_words_or_without_length_there_is_none() {
        let t = talk(80, 0);
        assert_eq!(one(&t, 300_001).unwrap_err(), PickRefused::TooLong);
        let at_90 = |duration| {
            pick_one_video(
                &t,
                DurMs::new(duration),
                ShortId::new(0),
                MAX_SHORT_DURATION,
            )
        };
        assert!(at_90(90_000).is_ok());
        assert_eq!(at_90(90_001).unwrap_err(), PickRefused::TooLong);
        assert_eq!(
            one(&talk(0, 0), 120_000).unwrap_err(),
            PickRefused::TooFewWords
        );
        assert_eq!(one(&t, 0).unwrap_err(), PickRefused::Outside);
    }
}

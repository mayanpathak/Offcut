//! V6.6b (F-1, D-685, D-688; Prompt 316): the frame an end card's hold
//! shows. From the hold's first instant to the program's end the scene
//! draws one picture, the last played instant's as it was drawn (a stage's
//! pictures, or the one video, at the zoom it had then: no step of the jump
//! zoom at the hold's boundary, no drift of the camera through it), dimmed,
//! the end card over it, the progress bar (full by then) and the watermark.
//! No caption and no other item is drawn: the speaker has finished. A scene
//! without an end card, or a time before its hold, takes `frame_at`'s lines
//! as before.

use offcut_types::OutMs;

use crate::events::{EventTrack, end_card};
use crate::{DisplayList, Scene, watermark};

impl Scene {
    /// The scene's end card, if the plan kept one and the map ends in its hold.
    fn end_card(&self) -> Option<&end_card::Track> {
        self.tracks.iter().find_map(|track| {
            if let EventTrack::EndCard(card) = track {
                Some(card)
            } else {
                None
            }
        })
    }

    /// Whether `t` is in the end card's hold.
    pub(crate) fn in_end_hold(&self, t: OutMs) -> bool {
        self.end_card().is_some_and(|card| t >= card.from())
    }

    /// The frame of the hold at `t`; `None` before it and without an end card.
    pub(crate) fn end_frame(&self, t: OutMs) -> Option<DisplayList> {
        let card = self.end_card()?;
        if t < card.from() {
            return None;
        }
        // The last played instant: the hold shows its recording frame.
        let last = OutMs::new(card.from().get().saturating_sub(1));
        let stage = self.video.stage_at(last);
        let mut cmds = match &stage {
            Some(stage) => self.pictures(last, stage),
            None => vec![self.video.cmd(last, self.canvas)],
        };
        end_card::dim(card, t, &mut cmds);
        // A stage's card is on its solid panel (D-681): no frost under it.
        if stage.is_some() {
            end_card::draw_as(card, t, false, &mut cmds);
        } else {
            end_card::draw(card, t, &mut cmds);
        }
        self.progress_bar(t, &mut cmds);
        if let Some(mark) = &self.watermark {
            watermark::draw(mark, &mut cmds);
        }
        // The pictures are placed in output pixels already; the rest is scaled.
        for cmd in &mut cmds {
            cmd.scale(self.scale);
        }
        Some(DisplayList { cmds })
    }
}

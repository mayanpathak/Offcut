//! V6.7 part T (P361, F3; the founder's B6-Q5: "crop above it"): a source
//! with its own subtitles burnt into its lower band shows them twice under
//! Offcut's captions, cut at the short's bottom edge (the 14 December
//! report: every PhonePe short). The look's vision pass measures the line
//! once per clip (`web/src/workers/vision/text-line.ts`) and keeps the
//! share of the source's height above it (`text-store.ts`); the render
//! worker gives it to `set_scene` as `textTop`, and every frame the session
//! draws then shows nothing of the source at or below it. Under a look only:
//! without one, or without the member, every list is the one of before.
//!
//! A video that fills the canvas (a close-up, a source no wider than 9:16,
//! a shape frame's masked video) is enlarged about its top centre, so its
//! rectangle on the canvas is the same; a video of a shot shown whole or
//! split (a list with its fill, `Backdrop`) loses its bottom instead, its
//! rectangle shortened with it, so no side of the shot is lost.

use offcut_render::scene::{CropRect, DisplayList, DrawCmd};
use serde::Deserialize;

/// The highest cut taken, a share of the source's height: the picture is
/// never enlarged by more than 1 / 0.87 (`text-line.ts` `TEXT_CUT_MIN`).
pub(crate) const CUT_MIN: f32 = 0.87;

/// `set_scene`'s `textTop`, read on its own: absent, or not a number, is
/// no cut.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TextInput {
    #[serde(default)]
    text_top: Option<f32>,
}

impl TextInput {
    /// The cut, when the edit names a look and the value is one a pass gives.
    pub(crate) fn cut(self, looked: bool) -> Option<f32> {
        self.text_top
            .filter(|top| looked && top.is_finite() && (CUT_MIN..1.0).contains(top))
    }
}

/// `list` with nothing of the source at or below `cut`, in source display
/// pixels from its top.
pub(crate) fn above(mut list: DisplayList, cut: f32) -> DisplayList {
    let staged = list
        .cmds
        .iter()
        .any(|cmd| matches!(cmd, DrawCmd::Backdrop { .. }));
    for cmd in &mut list.cmds {
        let DrawCmd::Video { src, dst, mask, .. } = cmd else {
            continue;
        };
        if src.h <= 0.0 || src.y >= cut || src.y + src.h <= cut {
            continue;
        }
        let k = (cut - src.y) / src.h;
        if staged && mask.is_none() {
            src.h *= k;
            dst.h *= k;
        } else {
            let w = src.w * k;
            *src = CropRect {
                x: src.x + (src.w - w) / 2.0,
                y: src.y,
                w,
                h: src.h * k,
            };
        }
    }
    list
}

#[cfg(test)]
mod tests {
    use super::*;
    use offcut_render::scene::{PathEl, Rect, Rgba, VideoSlot};

    const CANVAS: Rect = Rect {
        x: 0.0,
        y: 0.0,
        w: 1080.0,
        h: 1920.0,
    };

    fn video(src: CropRect, dst: Rect, mask: Option<Vec<PathEl>>) -> DrawCmd {
        DrawCmd::Video {
            slot: VideoSlot::Main,
            src,
            dst,
            opacity: 1.0,
            mask,
        }
    }

    fn fill(src: CropRect) -> DrawCmd {
        DrawCmd::Backdrop {
            src,
            blur: true,
            plain: Rgba {
                r: 0,
                g: 0,
                b: 0,
                a: 255,
            },
        }
    }

    fn srcs(list: &DisplayList) -> Vec<(CropRect, Rect)> {
        list.cmds
            .iter()
            .filter_map(|cmd| {
                if let DrawCmd::Video { src, dst, .. } = cmd {
                    Some((*src, *dst))
                } else {
                    None
                }
            })
            .collect()
    }

    // The PhonePe source (1920 x 1080): the cut the pass gave its subtitled shorts, 0.9476.
    const CUT: f32 = 0.9476 * 1080.0;

    #[test]
    fn a_close_up_is_enlarged_about_its_top_centre_and_keeps_its_rectangle() {
        let crop = CropRect {
            x: 600.0,
            y: 0.0,
            w: 607.5,
            h: 1080.0,
        };
        let list = above(
            DisplayList {
                cmds: vec![video(crop, CANVAS, None)],
            },
            CUT,
        );
        let [(src, dst)] = srcs(&list)[..] else {
            panic!("one video");
        };
        assert_eq!(dst, CANVAS);
        assert!((src.y + src.h - CUT).abs() < 1e-3, "{src:?}");
        assert!((src.h - 1023.4).abs() < 0.1, "{src:?}");
        // The shape stays 9:16 and its centre stays where it was.
        assert!((src.w / src.h - crop.w / crop.h).abs() < 1e-4);
        assert!((src.x + src.w / 2.0 - (crop.x + crop.w / 2.0)).abs() < 1e-3);
        // 5.5% larger.
        assert!((crop.h / src.h - 1.0553).abs() < 1e-3);
    }

    #[test]
    fn a_shot_shown_whole_loses_its_bottom_and_no_side() {
        let whole = CropRect {
            x: 0.0,
            y: 0.0,
            w: 1920.0,
            h: 1080.0,
        };
        let fitted = Rect {
            x: 60.0,
            y: 700.0,
            w: 960.0,
            h: 540.0,
        };
        let behind = fill(whole);
        let list = above(
            DisplayList {
                cmds: vec![behind.clone(), video(whole, fitted, None)],
            },
            CUT,
        );
        let [(src, dst)] = srcs(&list)[..] else {
            panic!("one video");
        };
        assert_eq!((src.x, src.y, src.w), (0.0, 0.0, 1920.0));
        assert!((src.h - CUT).abs() < 1e-3);
        assert_eq!((dst.x, dst.y, dst.w), (60.0, 700.0, 960.0));
        assert!((dst.h - 540.0 * 0.9476).abs() < 1e-2);
        // The fill is as it was.
        assert_eq!(list.cmds.first(), Some(&behind));
    }

    #[test]
    fn a_masked_video_keeps_its_rectangle_and_a_part_above_the_cut_is_untouched() {
        let crop = CropRect {
            x: 600.0,
            y: 0.0,
            w: 607.5,
            h: 1080.0,
        };
        let high = CropRect {
            x: 0.0,
            y: 0.0,
            w: 1920.0,
            h: 600.0,
        };
        let shape = Rect {
            x: 100.0,
            y: 300.0,
            w: 880.0,
            h: 1100.0,
        };
        let mask = Some(Vec::new());
        let list = above(
            DisplayList {
                cmds: vec![
                    fill(crop),
                    video(crop, shape, mask),
                    video(high, CANVAS, None),
                ],
            },
            CUT,
        );
        let got = srcs(&list);
        assert_eq!(got.len(), 2);
        assert_eq!(got[0].1, shape);
        assert!((got[0].0.y + got[0].0.h - CUT).abs() < 1e-3);
        assert_eq!(got[1], (high, CANVAS));
    }

    #[test]
    fn the_cut_is_taken_under_a_look_only_and_only_in_its_range() {
        let given = |top: Option<f32>| TextInput { text_top: top };
        assert_eq!(given(Some(0.9476)).cut(true), Some(0.9476));
        assert_eq!(given(Some(0.9476)).cut(false), None);
        assert_eq!(given(None).cut(true), None);
        for bad in [0.5, 0.869, 1.0, 1.2, f32::NAN, f32::INFINITY] {
            assert_eq!(given(Some(bad)).cut(true), None, "{bad}");
        }
    }

    #[test]
    fn a_list_without_video_or_without_anything_below_the_cut_is_unchanged() {
        let crop = CropRect {
            x: 0.0,
            y: 0.0,
            w: 607.5,
            h: 900.0,
        };
        let list = DisplayList {
            cmds: vec![video(crop, CANVAS, None)],
        };
        assert_eq!(above(list.clone(), CUT), list);
        let empty = DisplayList { cmds: Vec::new() };
        assert_eq!(above(empty.clone(), CUT), empty);
    }
}

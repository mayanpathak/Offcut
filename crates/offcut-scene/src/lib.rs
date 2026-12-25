//! From a transcript, a valid plan and the user's choices to what each
//! output frame draws (TS §19, §40.5). A scene is built once; `frame_at` is
//! then a pure function of the scene and a program time. Nothing here
//! touches a GPU, a pixel or a decoder, reads a clock, parses an item's
//! number (D-121; a caption word is read only to know whether it shows one,
//! D-169), or moves a timestamp except through the time map (D-126).

pub mod anim;
pub mod brand;
pub mod camera;
pub mod captions;
mod captions_draw;
pub mod card;
pub mod display_list;
pub mod easing;
// V6.6b (D-688, P316): the frame an end card's hold shows.
mod end_hold;
pub mod events;
pub mod face_zones;
pub mod fonts;
pub mod frame_layout;
pub mod framing;
pub mod hit;
pub mod images;
pub mod layers;
pub mod layout;
pub mod lockup;
mod look;
pub mod motion;
pub mod mouth_first;
pub mod pair;
pub mod placement;
pub mod poster_title;
pub mod progress_bar;
pub mod readability;
pub mod reveal;
pub mod safe_area;
pub mod sound_cues;
mod staged;
pub mod styles;
pub mod summary;
pub mod theme;
mod video;
pub mod watermark;
pub mod zone_panel;

use offcut_plan::timemap::{AppliedCut, CutKind};
use offcut_plan::{ValidItem, ValidPlan};
use offcut_types::{
    ChangeSummary, ClipInfo, DurMs, EditState, EmphasisSize, EventId, EventParams, ExportProfile,
    OUTPUT_FPS, OutMs, OutSpan, Span, SrcPos, TimeMap, TimeMs, Transcript, VoiceMode, WordIdx,
    WordRange,
};
// V6.5 (D-633): the framed entry's own names.
use offcut_types::{CropOffset, FramePath};
// V6.6b (D-679, P310): the place of a big emoji.
use offcut_types::EmojiPlace;
use thiserror::Error;

use crate::captions::Chunk;
pub use crate::captions::paging;
pub use crate::display_list::{
    Affine, CropRect, DisplayList, DrawCmd, FontKey, ImageKey, PathEl, PositionedGlyph, Rect, Rgba,
    Stroke, VideoSlot,
};
use crate::events::EventTrack;
pub use crate::fonts::{FontFace, FontSet};
pub use crate::hit::Hit;
pub use crate::images::ImageSet;
use crate::styles::Paging;
use crate::styles::StyleSpec;
pub use crate::theme::{FontRole, Role, Theme};
// V6.3 (D-552): the jump-cut zoom, for the tests of the joins.
pub use crate::video::JUMP_ZOOM;

/// Why a scene cannot be built. All are `E_INTERNAL` to the caller: the fonts
/// are part of the program, and the time map is the program's own.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Error)]
pub enum SceneError {
    #[error("an embedded font could not be read")]
    Font,
    #[error("text could not be laid out")]
    Layout,
    #[error("an item's span has no program time")]
    TimeMap,
}

pub struct SceneInput<'a> {
    pub transcript: &'a Transcript,
    pub plan: &'a ValidPlan,
    pub edit: &'a EditState,
    pub clip: &'a ClipInfo,
    pub profile: &'a ExportProfile,
    pub time_map: &'a TimeMap,
    pub theme: &'a Theme,
    pub fonts: &'a FontSet,
}

/// Everything that is drawn over one clip, laid out in logical pixels, on
/// program time.
#[derive(Clone, Debug, PartialEq)]
pub struct Scene {
    time_map: TimeMap,
    video: video::Track,
    /// The output canvas, in output pixels.
    canvas: (f32, f32),
    /// Output pixels per logical pixel.
    scale: f32,
    style: StyleSpec,
    theme: Theme,
    fonts: FontSet,
    /// The caption block of the clip's placement, in logical pixels.
    caption_block: Rect,
    chunks: Vec<Chunk>,
    emphasis: captions_draw::Emphasis,
    /// The plan's emphases (V6.2, D-481), drawn by the captions.
    marks: Vec<captions_draw::Mark>,
    /// The plan's emoji, placed by their chunks (V6.2, D-483), drawn after
    /// the captions.
    emojis: Vec<events::emoji::Placed>,
    /// While the hook is shown (V6.2, D-484), from the program's start: no
    /// caption is drawn or hit.
    hook_until: Option<OutMs>,
    tracks: Vec<EventTrack>,
    /// Drawn over everything when the export profile asks (INV-9).
    watermark: Option<watermark::Track>,
    /// V6.6b (D-673, P313): the progress bar, when the scene's look has one.
    progress_bar: Option<progress_bar::Track>,
    /// V6.2 (P211a, D-505): whether the program's voice is the clean chain's;
    /// with Voice cleanup off it is only levelled (D-487).
    voice_cleaned: bool,
    /// V6.3 (D-542): the recording's length, for `time_removed`.
    clip_duration: DurMs,
    /// V6.3 (D-542): the applied `Gap` cuts (`with_applied_cuts`).
    pauses_shortened: u32,
    /// V6.3 (D-552, TS §44.3): a short's join points, on program time.
    join_points: Vec<OutMs>,
    /// V6.5 (D-642): where each shot's texts go to stay off the face; none
    /// without a path that has zones.
    face: Option<face_zones::FaceText>,
    /// V6.6b (QT25): under a look, captions under the lips stay (`mouth_first`).
    mouth_first: bool,
}

pub fn build_scene(input: SceneInput<'_>) -> Result<Scene, SceneError> {
    let crop = framing::crop_rect(input.clip, input.edit.crop_offset);
    let style = styles::spec(input.edit.style);
    let (theme, fonts, map) = (input.theme, input.fonts, input.time_map);

    // Where the captions sit, and the visuals on their free side (D-171).
    let block = placement::caption_block(input.edit.caption_position, &style);
    let event_zone = placement::event_zone(block);

    let words = captions::words(input.transcript, &input.edit.word_edits, map);
    let sentences = &input.transcript.sentences;
    // The user's choice for an item, when there is one; every V4 item is
    // shown by default (TS §10.8, D-145).
    let shown = |id: &EventId| input.edit.event_overrides.get(id).copied().unwrap_or(true);
    // A punch word (V6.2, D-482): the word of each Emphasis of size `Punch`
    // that is shown, when the captions show the word. Without one, the
    // chunks are `captions::chunk`'s.
    let punches: Vec<WordIdx> = input
        .plan
        .items()
        .iter()
        .filter(|item| shown(&item.id))
        .filter_map(|item| {
            if let EventParams::Emphasis {
                word,
                size: EmphasisSize::Punch,
                ..
            } = item.params
            {
                Some(word)
            } else {
                None
            }
        })
        .filter(|word| words.iter().any(|caption| caption.word == *word))
        .collect();
    let look = (&style, theme, fonts);
    // V6.3 (P223): a join is a hard break, and no page is shown across one.
    let joins = map.joins();
    // V6.6b (D-675): a style of word pages is chunked by `paging`; every
    // style of before is `Lines`, and takes the call that was here.
    let mut chunks = match style.paging {
        Paging::Lines => {
            captions::chunk_at_joins(&words, sentences, look, block, (&punches, &joins))?
        }
        Paging::Words { max } => {
            paging::chunk_words(&words, sentences, look, block, (&punches, &joins), max)?
        }
        // V6.6b (D-702): a style of stack pages, one word a line, a key word last.
        Paging::Stack { max } => {
            let (keys, cuts) = (
                pair::keywords(input.plan.items(), &shown),
                (&punches[..], &joins[..]),
            );
            paging::stack::chunk_stack(&words, sentences, look, block, cuts, &keys, max)?
        }
    };
    readability::hold_for_reading(&mut chunks, OutMs::new(map.out_duration().get()));
    captions::keep_within_joins(&mut chunks, &joins);
    // V6.6b (D-678): a style with a keyword face (Editorial) sets its shown
    // keywords in it. No style of before has one: nothing is read or moved.
    pair::set_keywords(&mut chunks, (input.plan.items(), &shown), look, block)?;

    let mut tracks = Vec::new();
    let mut emphasis = captions_draw::Emphasis {
        pops: Vec::new(),
        numbers: input.edit.highlight_numbers,
    };
    let mut marks = Vec::new();
    let (mut emojis, mut cap) = (Vec::new(), None);
    // V6.6b (P310): each track's item's program start, for `big_emoji::settle`.
    let mut starts: Vec<OutMs> = Vec::new();
    for item in input.plan.items() {
        if !shown(&item.id) {
            continue;
        }
        // V6.3 (P223): an item whose words a cut removed is not drawn.
        let Some(span) = program_span(item, input.transcript, map)? else {
            continue;
        };
        // V6.6b (D-679, P310): an emoji at the place `big` is the event zone's, for its
        // sentence; a word the captions do not show has none. Every other emoji goes on.
        if let EventParams::Emoji {
            word,
            emoji,
            place: EmojiPlace::Big,
        } = item.params
        {
            let ground = (&words[..], &sentences[..], event_zone);
            let big = events::big_emoji::place((word, emoji), span.start, ground, look)?;
            tracks.extend(big.map(EventTrack::BigEmoji));
            starts.resize(tracks.len(), span.start);
            continue;
        }
        let (when, t) = ((span, event_zone), input.transcript);
        let Some(mut track) = events::layout(item, when, t, map, &style, theme, fonts)? else {
            continue;
        };
        // A KeywordPop is drawn by the captions: its word, from its program
        // start (TS §19.5, D-169). A word the captions do not show cannot
        // be popped.
        if let EventTrack::KeywordPop(pop) = &track {
            if !words.iter().any(|shown| shown.word == pop.word) {
                continue;
            }
            emphasis.pops.push((pop.word, pop.start));
        }
        // An Emphasis too (V6.2, D-481): its word, treatment and program
        // start. A word the captions do not show (an edit hid it after the
        // plan was made) is not marked, and has no track, so is not counted.
        if let EventTrack::Emphasis(mark) = &track {
            if !words.iter().any(|shown| shown.word == mark.word) {
                continue;
            }
            marks.push(captions_draw::Mark {
                word: mark.word,
                treatment: mark.treatment,
                start: mark.start,
            });
        }
        // An emoji and an icon (V6.2, D-483) belong to the chunk that shows
        // their word, and leave with it: a word not shown has neither, nor
        // has an emoji with no room in the safe area. Neither is counted then.
        if let EventTrack::Emoji(emoji) = &track {
            let Some((chunk, _)) = chunk_holding(&chunks, emoji.word) else {
                continue;
            };
            let cap = match cap {
                Some(cap) => cap,
                None => *cap.insert(layout::cap_height(
                    theme.font(style.font),
                    style.size,
                    fonts,
                )?),
            };
            let Some(placed) = events::emoji::place(emoji, chunk, &style, cap) else {
                continue;
            };
            emojis.push(placed);
        }
        if let EventTrack::IconPop(icon) = track {
            let Some((chunk, word)) = chunk_holding(&chunks, icon.word) else {
                continue;
            };
            let zones = (event_zone, block);
            track =
                EventTrack::IconPop(events::icon_pop::attach(icon, word, zones, chunk.show.end));
        }
        tracks.push(track);
        starts.resize(tracks.len(), span.start);
    }
    // V6.6b (P310): each big emoji off the hook and out before the zone's next visual.
    let tracks = events::big_emoji::settle(tracks, &starts);

    let watermark = if input.profile.watermark {
        Some(watermark::layout(theme, fonts)?)
    } else {
        None
    };
    let (width, height) = (input.profile.width.get(), input.profile.height.get());
    let scale = width as f32 / safe_area::CANVAS_WIDTH;
    Ok(Scene {
        time_map: map.clone(),
        // V6.3 (D-552): the jump-cut zoom at the map's joins (none on the identity map).
        video: video_track(crop, &input, map, &tracks).with_jumps(map.joins()),
        canvas: (width as f32, height as f32),
        scale,
        style,
        theme: theme.clone(),
        fonts: fonts.clone(),
        caption_block: block,
        chunks,
        emphasis,
        marks,
        emojis,
        hook_until: tracks.iter().find_map(|track| {
            if let EventTrack::HookTitle(hook) = track {
                Some(hook.until)
            } else {
                None
            }
        }),
        tracks,
        watermark,
        progress_bar: None,
        voice_cleaned: input.edit.enhance.voice == VoiceMode::Clean,
        clip_duration: input.clip.duration,
        pauses_shortened: 0,
        join_points: Vec::new(),
        face: None,
        mouth_first: false,
    })
}

/// V6.3 (P223, plan §10): `item`'s span in program time, mapped once. When
/// both ends are played, the span as mapped. On a cut map, an end that is not
/// played is replaced by the nearest end of a played anchor word; an item
/// with no played anchor word is not drawn (`None`). On the identity map an
/// unplayed span is the error it always was (D-164). V6.3 (P236a, CP2b-7):
/// on a cut map the span keeps its recorded length from where it starts.
fn program_span(
    item: &ValidItem,
    t: &Transcript,
    map: &TimeMap,
) -> Result<Option<OutSpan>, SceneError> {
    if map.is_identity() {
        return map.out_span(item.span).map(Some).ok_or(SceneError::TimeMap);
    }
    // V6.3 (P236a, the founder's CP 2b answer CP2b-7): on a cut map an item
    // keeps its full time: it lasts as long as it does in the recording from
    // where it starts, carried over any join, never past the program's end.
    let full_time = |start: OutMs| {
        let length = item.span.end.get().saturating_sub(item.span.start.get());
        let end = start
            .get()
            .saturating_add(length)
            .min(map.out_duration().get());
        OutSpan::new(start, OutMs::new(end))
    };
    if let Some(span) = map.out_span(item.span) {
        return Ok(full_time(span.start).or(Some(span)));
    }
    let anchors = item.anchors.start.get()..item.anchors.end.get();
    let played: Vec<OutSpan> = anchors
        .filter_map(|i| t.words.get(i as usize))
        .filter_map(|word| {
            map.out_span(Span {
                start: word.start_ms,
                end: word.end_ms.max(word.start_ms),
            })
        })
        .collect();
    let (Some(first), Some(last)) = (played.first(), played.last()) else {
        return Ok(None);
    };
    let start = map.to_out(item.span.start).unwrap_or(first.start);
    Ok(full_time(start).or(OutSpan::new(first.start, last.end)))
}

/// The chunk that shows `word`, and the word's glyph box in it.
fn chunk_holding(chunks: &[Chunk], word: WordIdx) -> Option<(&Chunk, Rect)> {
    chunks.iter().find_map(|chunk| {
        let mut boxes = hit::word_boxes(chunk).into_iter();
        boxes.find(|(at, _)| *at == word).map(|(_, r)| (chunk, r))
    })
}

/// V6.5 (v6.5implementation D-633, DC-9): `build_scene`'s scene with its
/// crop following `frame`. `build_scene` is the frozen entry: this one builds
/// through it, so with `FramePath::none()` the two are the same scene, value
/// for value.
pub fn build_scene_framed(input: SceneInput<'_>, frame: &FramePath) -> Result<Scene, SceneError> {
    let (clip, offset) = (input.clip, input.edit.crop_offset);
    Ok(build_scene(input)?.with_frame_path(frame, clip, offset))
}

/// The video of the scene (V6.2, D-476 to D-478): today's fixed crop, unless
/// `Enhance.motion` drifts it or a `PunchIn` of the plan zooms it. The plan's
/// zooms stay with motion off (§12: "the plan's zooms stay").
fn video_track(
    crop: CropRect,
    input: &SceneInput<'_>,
    map: &TimeMap,
    tracks: &[EventTrack],
) -> video::Track {
    let punches: Vec<events::punch_in::Track> = tracks
        .iter()
        .filter_map(|track| {
            if let EventTrack::PunchIn(punch) = track {
                Some(*punch)
            } else {
                None
            }
        })
        .collect();
    let motion = input.edit.enhance.motion;
    if !motion && punches.is_empty() {
        return video::Track::fixed(crop);
    }
    let drift = if motion {
        camera::for_clip(input.transcript, map)
    } else {
        camera::CameraTrack::none()
    };
    let frame = (
        input.clip.display_width.get() as f32,
        input.clip.display_height.get() as f32,
    );
    video::Track::with_camera(crop, drift, frame).with_punches(punches)
}

impl Scene {
    /// The length of the program: the time map's.
    pub fn duration(&self) -> DurMs {
        self.time_map.out_duration()
    }

    /// `ceil(duration_ms * OUTPUT_FPS / 1000)`: 2,700 for 90 s.
    pub fn frame_count(&self) -> u32 {
        let frames = (u64::from(self.duration().get()) * u64::from(OUTPUT_FPS)).div_ceil(1_000);
        u32::try_from(frames).unwrap_or(u32::MAX)
    }

    /// The clip's crop, which every frame's main video shows with motion off;
    /// with motion on a frame shows it zoomed about its centre (V6.2, D-477).
    /// For the page's development mirror (DC-16, P209).
    pub fn video_crop(&self) -> CropRect {
        self.video.crop()
    }

    /// Whether the plan's hook is shown at `t` (V6.2, D-484).
    fn hooked(&self, t: OutMs) -> bool {
        self.hook_until.is_some_and(|until| t < until)
    }

    /// The chunk shown at `t`: none while the hook is (D-484).
    fn shown_chunk(&self, t: OutMs) -> Option<&Chunk> {
        if self.hooked(t) {
            return None;
        }
        // V6.6b (D-688, P316): no caption over an end card's hold.
        if self.in_end_hold(t) {
            return None;
        }
        // V6.6b (D-712, P321e): none over a text moment's frame.
        let moment =
            |track: &EventTrack| matches!(track, EventTrack::KineticMoment(m) if m.holds(t));
        if self.tracks.iter().any(moment) {
            return None;
        }
        self.chunks.iter().find(|chunk| chunk.visible_at(t))
    }

    /// What is drawn at `t`, in pixels of the output canvas: the video, the
    /// caption chunk that is shown (none under the plan's hook), every item
    /// that is shown, and the watermark when the profile asks.
    pub fn frame_at(&self, t: OutMs) -> DisplayList {
        // V6.6b (D-688, P316): an end card's hold has its own frame.
        if let Some(held) = self.end_frame(t) {
            return held;
        }
        // V6.5 (D-637): a shot shown whole or split has its own list.
        if let Some(stage) = self.video.stage_at(t) {
            return self.staged_frame(t, &stage);
        }
        // V6.5 (D-642): so has a shot whose texts are moved off the face.
        if let Some(moves) = self.face_moves(t) {
            return self.frame_with(t, Some(moves), staged::Place::Kept);
        }
        let mut cmds = vec![self.video.cmd(t, self.canvas)];
        if let Some(chunk) = self.shown_chunk(t) {
            let look = (&self.style, &self.theme);
            captions_draw::draw_marked(chunk, t, look, &self.emphasis, &self.marks, &mut cmds);
        }
        if !self.hooked(t) {
            for emoji in &self.emojis {
                events::emoji::draw_placed(emoji, t, &mut cmds);
            }
        }
        for track in &self.tracks {
            events::draw(track, t, &mut cmds);
        }
        // V6.6b (D-673, P313): the progress bar, over the items, under the watermark.
        self.progress_bar(t, &mut cmds);
        // V6.6b (D-684, P324): a wipe, over everything but the watermark.
        self.wipes(t, &mut cmds);
        if let Some(mark) = &self.watermark {
            watermark::draw(mark, &mut cmds);
        }
        // The video is placed in output pixels already; the rest is scaled.
        for cmd in &mut cmds {
            cmd.scale(self.scale);
        }
        // V6.6b (D-682, P312): the opening reveal, over the first `REVEAL_MS`.
        self.reveal(t, &mut cmds);
        // V6.6b (D-684, P323): then the shape the video is held in, when one holds `t`.
        self.shape_frame(t, &mut cmds);
        DisplayList { cmds }
    }

    /// What the point `(x, y)` of the canvas, in logical pixels, is on at
    /// `t` (D-174): a word of the chunk shown then, the caption block, or
    /// the video. `None` outside the canvas.
    pub fn hit(&self, t: OutMs, x: f32, y: f32) -> Option<Hit> {
        let shown = self.shown_chunk(t);
        // V6.6b (D-702): a stack page's lines are where they stand at `t`.
        let stood = shown.and_then(|page| paging::stack::stood_at(page, t, self.style.paging));
        let shown = stood.as_ref().or(shown);
        // V6.5 (D-637): in a Split frame the captions are in another block.
        let dy = self.caption_shift(t);
        if dy != 0.0 {
            return staged::hit_moved(shown, self.caption_block, (x, y), dy);
        }
        hit::hit(shown, self.caption_block, x, y)
    }

    /// The glyph box of `word` in the chunk shown at `t`, in logical pixels:
    /// the box `hit` finds it by, which the page outlines (D-183). `None`
    /// when no chunk shown then holds it.
    pub fn word_box(&self, t: OutMs, word: WordIdx) -> Option<Rect> {
        let shown = self.shown_chunk(t)?;
        let stood = paging::stack::stood_at(shown, t, self.style.paging);
        let shown = stood.as_ref().unwrap_or(shown);
        let dy = self.caption_shift(t);
        let mut boxes = hit::word_boxes(shown).into_iter();
        let moved = |r: Rect| Rect { y: r.y + dy, ..r };
        boxes.find(|(at, _)| *at == word).map(|(_, r)| moved(r))
    }

    /// The chunks as the transcript editor shows them (D-182, "Gaps settled"
    /// item 6), in time order: the transcript words from the first of each
    /// chunk to after the first word of its last caption word (a number's
    /// other words follow it), and the program time it is shown from. A read
    /// of what `build_scene` computed: the page never chunks a second time.
    pub fn chunk_ranges(&self) -> Vec<(WordRange, OutMs)> {
        let range = |chunk: &Chunk| {
            let first = chunk.words.first()?.word;
            let last = chunk.words.last()?.word;
            Some((
                WordRange {
                    start: first,
                    end: WordIdx::new(last.get() + 1),
                },
                chunk.show.start,
            ))
        };
        self.chunks.iter().filter_map(range).collect()
    }

    /// Each word of the chunk shown at `t` as it is drawn, with its fill:
    /// what development builds of the page mirror for the tests (D-155).
    pub fn caption_words(&self, t: OutMs) -> Vec<(String, Rgba)> {
        let Some(chunk) = self.shown_chunk(t) else {
            return Vec::new();
        };
        let look = (&self.style, &self.theme);
        let drawn = captions_draw::lay_out(chunk, t, look, &self.emphasis, &self.marks);
        let text = |word: &captions_draw::Drawn<'_>| {
            word.runs.iter().map(|(run, _)| run.text.as_str()).collect()
        };
        drawn.iter().map(|word| (text(word), word.fill)).collect()
    }

    /// Where the main video's source is at `t`.
    pub fn source_at(&self, t: OutMs) -> SrcPos {
        self.time_map.to_src(t)
    }

    /// The box the caption lines are centred in, for the clip's placement,
    /// in logical pixels (D-171).
    pub fn caption_block(&self) -> Rect {
        self.caption_block
    }

    /// The faces the glyph runs of every frame are drawn with (D-132).
    pub fn fonts(&self) -> &FontSet {
        &self.fonts
    }

    /// What was changed (D-144): the items drawn, by kind. V6.2 (P211a,
    /// D-505): the voice counts as cleaned only with Voice cleanup on.
    pub fn summary(&self) -> ChangeSummary {
        ChangeSummary {
            voice_cleaned: self.voice_cleaned,
            // V6.3 (D-542): what the cuts did; zero on the identity map.
            pauses_shortened: self.pauses_shortened,
            time_removed: self.time_removed(),
            ..summary::change_summary(&self.tracks)
        }
    }

    /// V6.3 (D-542, P223): the scene with the cuts the map applied, as
    /// `offcut-plan::timemap::build` reported them: `summary()` counts the
    /// applied `Gap` cuts as pauses shortened. Nothing drawn changes.
    #[must_use]
    pub fn with_applied_cuts(mut self, applied: &[AppliedCut]) -> Scene {
        let gaps = applied
            .iter()
            .filter(|cut| cut.kind == CutKind::Gap)
            .count();
        self.pauses_shortened = u32::try_from(gaps).unwrap_or(u32::MAX);
        self
    }

    /// V6.3 (D-552, TS §44.3, P224): the scene with an `Assembly`'s joins
    /// (`Assembly::joins`, on the virtual clip's recording clock): each one
    /// the map plays is a join point at its program time, and the jump-cut
    /// zoom alternates at the map's joins and these together. None for
    /// `Assembly::whole`, and the scene is unchanged.
    #[must_use]
    pub fn with_join_points(mut self, joins: &[TimeMs]) -> Scene {
        let mut points: Vec<OutMs> = joins
            .iter()
            .filter_map(|join| self.time_map.to_out(*join))
            .collect();
        points.sort_unstable();
        points.dedup();
        let mut jumps = self.time_map.joins();
        jumps.extend(points.iter().copied());
        self.video = self.video.with_jumps(jumps);
        self.join_points = points;
        self.place_texts();
        self
    }

    /// V6.5 (v6.5implementation D-633, DC-9): the scene with its crop
    /// following `frame`, a path on the clip's recording clock, for the clip
    /// and the person's offset the scene was built with. Only the main
    /// video's `src` changes; with `FramePath::none()`, or a clip that is not
    /// wider than 9:16, nothing does.
    #[must_use]
    pub fn with_frame_path(
        mut self,
        frame: &FramePath,
        clip: &ClipInfo,
        offset: CropOffset,
    ) -> Scene {
        self.video = self
            .video
            .with_frame_path(frame, &self.time_map, clip, offset);
        // V6.6b (P311a, CP 2): a big emoji ends where the picture cuts to another shot.
        self.end_big_emojis_at_cuts(frame);
        // V6.6b (D-684, P323): a shape frame stays only inside one Single shot.
        self.keep_shape_frames_in_single_shots();
        self.place_texts();
        self
    }

    /// V6.3 (P224): the program times where the map joins two kept parts.
    pub fn joins(&self) -> Vec<OutMs> {
        self.time_map.joins()
    }

    /// V6.3 (P224): a short's join points, on program time; empty for a
    /// dropped clip.
    pub fn join_points(&self) -> &[OutMs] {
        &self.join_points
    }

    /// V6.3 (D-552): the jump-cut zoom at `t` (1.0 or `JUMP_ZOOM`), before
    /// the camera and the plan's zooms.
    pub fn jump_at(&self, t: OutMs) -> f32 {
        self.video.jump_at(t)
    }

    /// V6.3 (D-542): the recording's length less the program's; zero on the
    /// identity map, whatever its length.
    fn time_removed(&self) -> DurMs {
        if self.time_map.is_identity() {
            return DurMs::new(0);
        }
        let program = self.time_map.out_duration().get();
        DurMs::new(self.clip_duration.get().saturating_sub(program))
    }
}

#[cfg(test)]
pub(crate) mod testing {
    use std::collections::BTreeMap;

    use offcut_plan::{PlanConfig, from_rules, validate};
    use offcut_text::{RawWord, normalize_transcript};
    use offcut_types::{
        BitsPerSec, Confidence, DetectedEvent, EventId, EventKind, EventParams, Orientation,
        ProfileKind, Px, Quantity, Rotation, Span, StyleId, TimeMs, WordIdx, WordRange,
    };

    use super::*;
    use crate::layout::shape;

    pub(crate) fn word(text: &str, start_ms: u32, end_ms: u32) -> RawWord {
        RawWord {
            text: text.to_owned(),
            start_ms,
            end_ms,
            confidence: 1.0,
        }
    }

    /// A transcript as the pipeline builds it, sentences and numbers included.
    pub(crate) fn transcript(words: &[RawWord]) -> Transcript {
        normalize_transcript(words.to_vec(), "test")
    }

    pub(crate) fn clip(width: u32, height: u32, duration_ms: u32) -> ClipInfo {
        ClipInfo {
            duration: DurMs::new(duration_ms),
            display_width: Px::new(width),
            display_height: Px::new(height),
            rotation: Rotation::R0,
            orientation: if width > height {
                Orientation::Landscape
            } else {
                Orientation::Portrait
            },
            is_vfr: false,
            video_codec_string: "avc1.640028".to_owned(),
            audio_codec_string: "mp4a.40.2".to_owned(),
            audio_sample_rate: offcut_types::Hz::new(48_000),
            audio_channels: 2,
        }
    }

    pub(crate) fn profile(width: u32) -> ExportProfile {
        ExportProfile {
            kind: ProfileKind::Creator,
            width: Px::new(width),
            height: Px::new(width * 16 / 9),
            watermark: false,
            video_bitrate: BitsPerSec::new(8_000_000),
            audio_bitrate: BitsPerSec::new(160_000),
        }
    }

    /// A NumberReveal on the word `word`. `validate` takes its span from
    /// that word's times (D-121); `start` and `end` are V3's own span.
    pub(crate) fn number_event(value: Quantity, word: u32, start: u32, end: u32) -> DetectedEvent {
        DetectedEvent {
            id: EventId::new(u64::from(start)),
            kind: EventKind::NumberReveal,
            span: Span::new(TimeMs::new(start), TimeMs::new(end)).unwrap(),
            anchors: WordRange {
                start: WordIdx::new(word),
                end: WordIdx::new(word + 1),
            },
            params: EventParams::NumberReveal { value, label: None },
            confidence: Confidence::new(1.0).unwrap(),
            enabled: true,
        }
    }

    /// The rules plan of `events`, validated: what the pipeline draws.
    /// Every event is kept.
    pub(crate) fn plan(transcript: &Transcript, events: &[DetectedEvent]) -> ValidPlan {
        let rules = from_rules(events, transcript);
        let edits = BTreeMap::new();
        let (plan, dropped) = validate(rules, transcript, &edits, &PlanConfig::default()).unwrap();
        assert_eq!(dropped, [], "the test's events are all drawable");
        plan
    }

    /// A scene of a 10 s portrait clip, with no edits.
    pub(crate) fn build(transcript: &Transcript, events: &[DetectedEvent], width: u32) -> Scene {
        build_scene(SceneInput {
            transcript,
            plan: &plan(transcript, events),
            edit: &EditState::default(),
            clip: &clip(1080, 1920, 10_000),
            profile: &profile(width),
            time_map: &TimeMap::identity(DurMs::new(10_000)),
            theme: &Theme::default_for(StyleId::Clean),
            fonts: &FontSet::embedded(),
        })
        .unwrap()
    }

    /// The box a command draws in, on the canvas. For a glyph run it is the
    /// box of its line (ascent to descent, start to end) and its stroke. The
    /// video is under everything, on the whole canvas: no box.
    pub(crate) fn bounds(cmd: &DrawCmd) -> Option<Rect> {
        let corners: Vec<(f32, f32)> = match cmd {
            DrawCmd::GlyphRun {
                font,
                size,
                stroke,
                transform,
                text,
                ..
            } => {
                let runs = shape(text, *font, *size, &FontSet::embedded()).unwrap();
                assert_eq!(runs.len(), 1, "{text:?}");
                let pad = stroke.map_or(0.0, |stroke| stroke.width / 2.0);
                let (left, right) = (-pad, runs[0].width + pad);
                let (top, bottom) = (-runs[0].ascent - pad, runs[0].descent + pad);
                [(left, top), (right, top), (left, bottom), (right, bottom)]
                    .map(|(x, y)| transform.apply(x, y))
                    .to_vec()
            }
            DrawCmd::FillRect { rect, .. } => {
                vec![(rect.x, rect.y), (rect.x + rect.w, rect.y + rect.h)]
            }
            DrawCmd::FillPath { .. } => panic!("V2 draws no path"),
            // V6.2 (P204, D-440 (4)): an emoji or an icon, its rectangle.
            DrawCmd::Image { rect, .. } => {
                vec![(rect.x, rect.y), (rect.x + rect.w, rect.y + rect.h)]
            }
            DrawCmd::PushLayer { .. }
            | DrawCmd::PopLayer
            | DrawCmd::Video { .. }
            | DrawCmd::Frost { .. }
            | DrawCmd::Backdrop { .. } => return None,
        };
        let fold = |pick: fn(&(f32, f32)) -> f32, by: fn(f32, f32) -> f32, from: f32| {
            corners.iter().map(pick).fold(from, by)
        };
        let (x, y) = (
            fold(|c| c.0, f32::min, f32::MAX),
            fold(|c| c.1, f32::min, f32::MAX),
        );
        let (right, bottom) = (
            fold(|c| c.0, f32::max, f32::MIN),
            fold(|c| c.1, f32::max, f32::MIN),
        );
        Some(Rect {
            x,
            y,
            w: right - x,
            h: bottom - y,
        })
    }
}

#[cfg(test)]
mod tests {
    use offcut_types::{
        Confidence, DetectedEvent, EventId, EventKind, EventParams, FrameIdx, Quantity, Span,
        StyleId, TimeMs, Unit, WordIdx, WordRange,
    };

    use super::testing::*;
    use super::*;
    use crate::safe_area::SAFE_AREA;
    use crate::styles::spec;

    /// Captions with a long and a wide word, a pause, a number that counts
    /// up through texts wider than its end, and one that scales in.
    fn busy() -> (Transcript, Vec<DetectedEvent>) {
        let texts = [
            "we",
            "spent",
            "three",
            "long",
            "months",
            "building",
            "something",
            "WWWWWWWWWWWWWWWWWW",
            "internationalization",
            "nobody",
            "wanted.",
        ];
        let mut words: Vec<_> = (0u32..)
            .zip(texts)
            .map(|(i, text)| word(text, 500 + i * 300, 750 + i * 300))
            .collect();
        words.push(word("It", 6_000, 6_200));
        words.push(word("made", 6_250, 6_500));
        words.push(word("$250,000", 6_550, 7_000));
        words.push(word("here.", 7_050, 7_300));
        let quantity = |value: f64, unit: Unit, display: &str| Quantity {
            value,
            unit,
            display: display.to_owned(),
        };
        // Each on a word of its own: `validate` takes an item's span from its
        // words ("three" 1,100-1,350, "wanted." 3,500-3,750, "$250,000"
        // 6,550-7,000), and two items on one word would be too close (V-6).
        let events = vec![
            number_event(quantity(40.0, Unit::Percent, "40%"), 2, 1_000, 1_400),
            number_event(quantity(3.0, Unit::None, "3"), 10, 3_500, 3_800),
            number_event(quantity(250_000.0, Unit::Usd, "$250k"), 13, 6_550, 7_000),
        ];
        (transcript(&words), events)
    }

    fn frames(scene: &Scene) -> Vec<DisplayList> {
        // A frame index is a program time (D-125).
        (0..scene.frame_count())
            .map(|frame| scene.frame_at(FrameIdx::new(frame).to_out_ms()))
            .collect()
    }

    #[test]
    fn a_60_000_ms_clip_has_1_800_frames_and_a_20_033_ms_clip_601() {
        let empty = transcript(&[]);
        let no_items = plan(&empty, &[]);
        let (theme, fonts) = (Theme::default_for(StyleId::Clean), FontSet::embedded());
        let count = |duration_ms: u32| {
            let scene = build_scene(SceneInput {
                transcript: &empty,
                plan: &no_items,
                edit: &EditState::default(),
                clip: &clip(1080, 1920, duration_ms),
                profile: &profile(1080),
                time_map: &TimeMap::identity(DurMs::new(duration_ms)),
                theme: &theme,
                fonts: &fonts,
            })
            .unwrap();
            assert_eq!(scene.duration(), DurMs::new(duration_ms));
            scene.frame_count()
        };
        assert_eq!(count(60_000), 1_800);
        assert_eq!(count(20_033), 601);
        assert_eq!(count(90_000), 2_700);
        assert_eq!(count(74_705), 2_242);
        assert_eq!(count(0), 0);
        assert_eq!(count(1), 1);
    }

    #[test]
    fn every_command_of_every_frame_is_inside_the_safe_area() {
        let (transcript, events) = busy();
        let scene = build(&transcript, &events, 1080);
        assert_eq!(scene.summary().visual_moments, 3);
        let (right, bottom) = (SAFE_AREA.x + SAFE_AREA.w, SAFE_AREA.y + SAFE_AREA.h);
        let mut drawn = 0;
        for (frame, list) in frames(&scene).iter().enumerate() {
            for cmd in &list.cmds {
                let Some(b) = bounds(cmd) else { continue };
                drawn += 1;
                let inside = b.x >= SAFE_AREA.x - 0.01
                    && b.y >= SAFE_AREA.y - 0.01
                    && b.x + b.w <= right + 0.01
                    && b.y + b.h <= bottom + 0.01;
                assert!(inside, "frame {frame}: {b:?} of {cmd:?}");
            }
        }
        assert!(drawn > 500, "{drawn}");
    }

    #[test]
    fn two_builds_of_one_input_draw_the_same_frames() {
        let (transcript, events) = busy();
        let (first, second) = (
            build(&transcript, &events, 1080),
            build(&transcript, &events, 1080),
        );
        assert_eq!(first, second);
        assert_eq!(frames(&first), frames(&second));
        // A frame is a function of the scene and the time: asked again, and
        // asked out of order, it is the same.
        let t = OutMs::new(6_700);
        let before = first.frame_at(t);
        first.frame_at(OutMs::new(100));
        assert_eq!(first.frame_at(t), before);
        assert!(!before.cmds.is_empty());
    }

    #[test]
    fn at_a_profile_width_of_540_every_coordinate_is_half() {
        let (transcript, events) = busy();
        let full = frames(&build(&transcript, &events, 1080));
        let half = frames(&build(&transcript, &events, 540));
        assert_eq!(full.len(), half.len());
        let mut runs = 0;
        for (full, half) in full.iter().zip(&half) {
            assert_eq!(full.cmds.len(), half.cmds.len());
            for pair in full.cmds.iter().zip(&half.cmds) {
                match pair {
                    (
                        DrawCmd::GlyphRun {
                            font,
                            size,
                            glyphs,
                            fill,
                            stroke,
                            transform,
                            text,
                        },
                        DrawCmd::GlyphRun {
                            font: font_h,
                            size: size_h,
                            glyphs: glyphs_h,
                            fill: fill_h,
                            stroke: stroke_h,
                            transform: transform_h,
                            text: text_h,
                        },
                    ) => {
                        runs += 1;
                        assert_eq!((font, fill, text), (font_h, fill_h, text_h));
                        assert_eq!(*size_h, size / 2.0);
                        assert_eq!(stroke_h.map(|s| s.width), stroke.map(|s| s.width / 2.0));
                        assert_eq!(glyphs.len(), glyphs_h.len());
                        for (glyph, glyph_h) in glyphs.iter().zip(glyphs_h) {
                            assert_eq!(glyph_h.id, glyph.id);
                            // Where the glyph lands on the canvas.
                            let at = transform.apply(glyph.x, glyph.y);
                            let at_h = transform_h.apply(glyph_h.x, glyph_h.y);
                            assert!((at_h.0 - at.0 / 2.0).abs() < 0.001, "{at:?} {at_h:?}");
                            assert!((at_h.1 - at.1 / 2.0).abs() < 0.001, "{at:?} {at_h:?}");
                        }
                    }
                    (
                        DrawCmd::PushLayer { opacity, clip },
                        DrawCmd::PushLayer {
                            opacity: opacity_h,
                            clip: clip_h,
                        },
                    ) => {
                        assert_eq!(opacity, opacity_h);
                        // The sliding pill's clip (D-170): half the box.
                        let half = clip.map(|r| [r.x / 2.0, r.y / 2.0, r.w / 2.0, r.h / 2.0]);
                        let got = clip_h.map(|r| [r.x, r.y, r.w, r.h]);
                        assert_eq!(half.is_some(), got.is_some());
                        for (a, b) in half.iter().flatten().zip(got.iter().flatten()) {
                            assert!((a - b).abs() < 0.001, "{clip:?} {clip_h:?}");
                        }
                    }
                    (DrawCmd::PopLayer, DrawCmd::PopLayer) => {}
                    // Clean's pill (D-170): half the box and the radius.
                    (
                        DrawCmd::FillRect {
                            rect,
                            radius,
                            color,
                        },
                        DrawCmd::FillRect {
                            rect: rect_h,
                            radius: radius_h,
                            color: color_h,
                        },
                    ) => {
                        assert_eq!(color, color_h);
                        let (full, half) = (
                            [rect.x, rect.y, rect.w, rect.h, *radius],
                            [rect_h.x, rect_h.y, rect_h.w, rect_h.h, *radius_h],
                        );
                        for (a, b) in full.iter().zip(half) {
                            assert!((b - a / 2.0).abs() < 0.001, "{full:?} {half:?}");
                        }
                    }
                    // The video is placed on the output canvas: the whole of
                    // it at either width, from the same part of the source.
                    (
                        DrawCmd::Video {
                            slot,
                            src,
                            dst,
                            opacity,
                            mask,
                        },
                        DrawCmd::Video {
                            slot: slot_h,
                            src: src_h,
                            dst: dst_h,
                            opacity: opacity_h,
                            mask: mask_h,
                        },
                    ) => {
                        assert_eq!(
                            (slot, src, opacity, mask),
                            (slot_h, src_h, opacity_h, mask_h)
                        );
                        assert_eq!((dst.w, dst.h), (1080.0, 1920.0));
                        assert_eq!((dst_h.w, dst_h.h), (540.0, 960.0));
                    }
                    other => panic!("{other:?}"),
                }
            }
        }
        assert!(runs > 500, "{runs}");
    }

    #[test]
    fn a_number_is_in_accent_when_highlighted_and_a_keyword_pop_from_its_start() {
        let spoken = [
            word("It", 1_000, 1_200),
            word("made", 1_250, 1_500),
            word("$5", 1_550, 1_800),
            word("now.", 1_850, 2_200),
        ];
        let t = transcript(&spoken);
        let pop = DetectedEvent {
            id: EventId::new(1),
            kind: EventKind::KeywordPop,
            span: Span::new(TimeMs::new(1_250), TimeMs::new(1_500)).unwrap(),
            anchors: WordRange {
                start: WordIdx::new(1),
                end: WordIdx::new(2),
            },
            params: EventParams::KeywordPop {
                word: WordIdx::new(1),
            },
            confidence: Confidence::new(1.0).unwrap(),
            enabled: true,
        };
        let plan = plan(&t, &[pop]);
        let theme = Theme::default_for(StyleId::Clean);
        let scene = |highlight_numbers| {
            build_scene(SceneInput {
                transcript: &t,
                plan: &plan,
                edit: &EditState {
                    highlight_numbers,
                    ..EditState::default()
                },
                clip: &clip(1080, 1920, 10_000),
                profile: &profile(1080),
                time_map: &TimeMap::identity(DurMs::new(10_000)),
                theme: &theme,
                fonts: &FontSet::embedded(),
            })
            .unwrap()
        };
        let fill = |scene: &Scene, at: u32, text: &str| {
            let list = scene.frame_at(OutMs::new(at));
            let fills: Vec<Rgba> = list
                .cmds
                .iter()
                .filter_map(|cmd| match cmd {
                    // The run over its shadow (D-170).
                    DrawCmd::GlyphRun {
                        fill, text: run, ..
                    } if run == text && *fill != theme.shadow => Some(*fill),
                    DrawCmd::GlyphRun { .. }
                    | DrawCmd::FillRect { .. }
                    | DrawCmd::FillPath { .. }
                    | DrawCmd::PushLayer { .. }
                    | DrawCmd::PopLayer
                    | DrawCmd::Video { .. }
                    | DrawCmd::Backdrop { .. }
                    | DrawCmd::Frost { .. }
                    | DrawCmd::Image { .. } => None,
                })
                .collect();
            assert_eq!(fills.len(), 1, "{text:?} at {at}");
            fills[0]
        };
        let (on, off) = (scene(true), scene(false));
        // One chunk: "It made $5 now." fits one line.
        // "It" is spoken: "made" is not popped yet; "$5" is a number.
        assert_eq!(fill(&on, 1_100, "made"), theme.text);
        assert_eq!(fill(&on, 1_100, "$5"), theme.accent);
        assert_eq!(fill(&off, 1_100, "$5"), theme.text);
        // "now." is spoken: "made" has popped and stays in `pop`.
        let pop = theme.color(spec(StyleId::Clean).pop);
        assert_eq!(fill(&on, 2_000, "made"), pop);
        assert_eq!(fill(&off, 2_000, "made"), pop);
        // The spoken word is in ink on Clean's pill (D-170).
        assert_eq!(fill(&on, 2_000, "now."), theme.on_accent);
        assert_eq!(fill(&on, 2_000, "It"), theme.text);
        assert_eq!(fill(&off, 2_000, "$5"), theme.text);
    }

    /// The busy scene with `edit` and the time map `map`.
    fn busy_with(edit: &EditState, map: &TimeMap) -> Result<Scene, SceneError> {
        let (transcript, events) = busy();
        build_scene(SceneInput {
            transcript: &transcript,
            plan: &plan(&transcript, &events),
            edit,
            clip: &clip(1080, 1920, 10_000),
            profile: &profile(1080),
            time_map: map,
            theme: &Theme::default_for(StyleId::Clean),
            fonts: &FontSet::embedded(),
        })
    }

    #[test]
    fn the_summary_counts_the_voice_cleaned_only_with_voice_cleanup_on() {
        // V6.2 (P211a, D-505): Level is the voice only levelled (D-487), not cleaned.
        let identity = TimeMap::identity(DurMs::new(10_000));
        let cleaned = |voice: VoiceMode| {
            let mut edit = EditState::default();
            edit.enhance.voice = voice;
            busy_with(&edit, &identity).unwrap().summary()
        };
        let clean = cleaned(VoiceMode::Clean);
        let level = cleaned(VoiceMode::Level);
        assert!(clean.voice_cleaned);
        assert!(!level.voice_cleaned);
        // The items are counted the same either way.
        assert_eq!(
            (clean.captions_emphasized, clean.visual_moments),
            (level.captions_emphasized, level.visual_moments)
        );
        // V5's settings: cleaned, as every summary before V6.2.
        let mut v5 = EditState::default();
        v5.enhance = offcut_types::Enhance::v5();
        assert!(busy_with(&v5, &identity).unwrap().summary().voice_cleaned);
    }

    #[test]
    fn the_summary_counts_the_items_drawn_and_not_a_disabled_one() {
        let identity = TimeMap::identity(DurMs::new(10_000));
        let counts = |edit: &EditState| {
            let s = busy_with(edit, &identity).unwrap().summary();
            (s.voice_cleaned, s.captions_emphasized, s.visual_moments)
        };
        assert_eq!(counts(&EditState::default()), (true, 0, 3));
        let (transcript, events) = busy();
        let first = plan(&transcript, &events).items()[0].id;
        let overrides = |pairs: &[(EventId, bool)]| EditState {
            event_overrides: pairs.iter().copied().collect(),
            ..EditState::default()
        };
        assert_eq!(counts(&overrides(&[(first, false)])), (true, 0, 2));
        // Turned back on it is drawn; an override of an id the plan no
        // longer has is ignored (D-145).
        let gone = EventId::new(999_999);
        assert_eq!(
            counts(&overrides(&[(first, true), (gone, false)])),
            (true, 0, 3)
        );
    }

    #[test]
    fn an_item_the_program_does_not_play_is_not_drawn() {
        // A map made by hand (D-164: in tests only) that leaves out 1,000 to
        // 1,500 ms of the recording, where the first number is said.
        // V6.3 (P223, plan §10; founder B3-Q12): an item whose anchors are
        // all removed is not drawn, and its word is not captioned.
        let cut: TimeMap = serde_json::from_str(
            r#"{"segments":[{"kind":"source","src":{"start":0,"end":1000}},{"kind":"source","src":{"start":1500,"end":10000}}]}"#,
        )
        .unwrap();
        let scene = busy_with(&EditState::default(), &cut).unwrap();
        let identity = busy_with(
            &EditState::default(),
            &TimeMap::identity(DurMs::new(10_000)),
        )
        .unwrap();
        let numbers = |scene: &Scene| {
            let reveals = scene.tracks.iter();
            reveals
                .filter(|track| matches!(track, EventTrack::NumberReveal(_)))
                .count()
        };
        assert_eq!(numbers(&scene) + 1, numbers(&identity));
        let three = WordIdx::new(2);
        let captioned = |scene: &Scene| {
            let mut words = scene.chunks.iter().flat_map(|chunk| chunk.words.iter());
            words.any(|word| word.word == three)
        };
        assert!(captioned(&identity) && !captioned(&scene));
        assert_eq!(
            identity.tracks.len(),
            scene.tracks.len() + 1,
            "only the removed number is not drawn"
        );
    }

    #[test]
    fn the_chunk_ranges_are_the_chunks_in_order_and_a_hidden_word_starts_none() {
        let identity = TimeMap::identity(DurMs::new(10_000));
        let ranges = busy_with(&EditState::default(), &identity)
            .unwrap()
            .chunk_ranges();
        assert!(ranges.len() >= 3, "{ranges:?}");
        assert_eq!(ranges[0].0.start, WordIdx::new(0));
        for pair in ranges.windows(2) {
            let ((a, at_a), (b, at_b)) = (pair[0], pair[1]);
            // In time order, one after another, never overlapping.
            assert!(
                a.start < a.end && a.end <= b.start && at_a < at_b,
                "{pair:?}"
            );
        }
        // Each chunk is shown from its time, starting with its first word (a
        // number shows its display, "$250k" for "$250,000").
        let scene = busy_with(&EditState::default(), &identity).unwrap();
        let (transcript, _) = busy();
        for (range, at) in &ranges {
            let shown = scene.caption_words(*at);
            let first = &transcript.words[range.start.get() as usize].text;
            let same = shown[0].0.eq_ignore_ascii_case(first) || first.starts_with('$');
            assert!(same, "{shown:?} {first}");
        }
        // Hidden, the first word starts no chunk: the next one does.
        let hidden = EditState {
            word_edits: [(WordIdx::new(0), String::new())].into_iter().collect(),
            ..EditState::default()
        };
        let ranges = busy_with(&hidden, &identity).unwrap().chunk_ranges();
        assert_eq!(ranges[0].0.start, WordIdx::new(1));
    }

    /// V6.3 (P236a, the founder's CP 2b answer CP2b-7): an item over two
    /// words with a pause between them, the pause cut, keeps its full time.
    #[test]
    fn on_a_cut_map_an_item_keeps_its_full_time_across_a_join() {
        let t = transcript(&[
            word("three", 1_000, 1_300),
            word("thousand", 2_600, 3_000),
            word("hours.", 3_050, 3_400),
        ]);
        let mut event = number_event(
            Quantity {
                value: 3_000.0,
                unit: Unit::None,
                display: "3,000".to_owned(),
            },
            0,
            1_000,
            3_000,
        );
        event.anchors.end = WordIdx::new(2);
        let plan = plan(&t, &[event]);
        let item = &plan.items()[0];
        assert_eq!((item.span.start.get(), item.span.end.get()), (1_000, 3_000));
        let identity = TimeMap::identity(DurMs::new(5_000));
        let on = |map: &TimeMap| {
            program_span(item, &t, map)
                .unwrap()
                .map(|s| (s.start.get(), s.end.get()))
        };
        assert_eq!(on(&identity), Some((1_000, 3_000)));
        // The pause's middle (1,500-2,400) removed: the item still lasts 2 s,
        // over the join, where it would have lasted 1.1 s.
        // Maps as the page sends them (read through `TimeMap`'s checks); only
        // `timemap::build` makes one in the product.
        let map_of = |spans: &[(u32, u32)]| -> TimeMap {
            let segments: Vec<serde_json::Value> = spans
                .iter()
                .map(|(s, e)| serde_json::json!({ "kind": "source", "src": { "start": s, "end": e } }))
                .collect();
            serde_json::from_value(serde_json::json!({ "segments": segments })).unwrap()
        };
        let cut = map_of(&[(0, 1_500), (2_400, 5_000)]);
        assert_eq!(on(&cut), Some((1_000, 3_000)));
        // Never past the program's end (1,900 ms here).
        let late = map_of(&[(0, 1_200), (2_500, 3_200)]);
        assert_eq!(on(&late), Some((1_000, 1_900)));
    }

    #[test]
    fn the_test_bounds_of_an_image_are_its_rectangle() {
        // V6.2 (P204, D-440 (4)): the helper measured no image before.
        let rect = Rect {
            x: 10.0,
            y: 20.0,
            w: 30.0,
            h: 40.0,
        };
        let image = DrawCmd::Image {
            image: ImageKey(7),
            rect,
            opacity: 0.5,
        };
        assert_eq!(crate::testing::bounds(&image), Some(rect));
    }
}

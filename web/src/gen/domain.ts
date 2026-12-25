// Generated from crates/offcut-types by `sh scripts/gen-types.sh`. Do not edit.
// To change anything here, change the Rust source and run the script again.

/**
 * A position on the recording's timeline, in ms: what was said, when.
 */
export type TimeMs = number & { readonly __unit: "TimeMs" };
/**
 * A position on the program's timeline, in ms: the export's time, which the
 * scene, the clock and the frame index run on (D-125). In V4 the time map is
 * always the identity, so the two numbers are equal.
 */
export type OutMs = number & { readonly __unit: "OutMs" };
/**
 * A length in ms.
 */
export type DurMs = number & { readonly __unit: "DurMs" };
/**
 * WebCodecs timestamps only.
 */
export type Micros = number & { readonly __unit: "Micros" };
/**
 * Output frame number at `OUTPUT_FPS`.
 */
export type FrameIdx = number & { readonly __unit: "FrameIdx" };
/**
 * PCM samples at a stated rate.
 */
export type SampleCount = number & { readonly __unit: "SampleCount" };
export type Hz = number & { readonly __unit: "Hz" };
/**
 * Frames per second x 1000 (59_940 = 59.94 fps).
 */
export type FpsMilli = number & { readonly __unit: "FpsMilli" };
export type Px = number & { readonly __unit: "Px" };
export type Bytes = number & { readonly __unit: "Bytes" };
export type BitsPerSec = number & { readonly __unit: "BitsPerSec" };
/**
 * Invariant `0.0..=1.0`, checked in `new` and when deserializing.
 */
export type Confidence = number & { readonly __unit: "Confidence" };
/**
 * Invariant: finite, checked in `new` and when deserializing.
 */
export type Lufs = number & { readonly __unit: "Lufs" };
/**
 * Invariant: finite, checked in `new` and when deserializing.
 */
export type Dbfs = number & { readonly __unit: "Dbfs" };
export type UnixSecs = number & { readonly __unit: "UnixSecs" };
export type ExportCount = number & { readonly __unit: "ExportCount" };
export type UsdCents = number & { readonly __unit: "UsdCents" };
/**
 * v4, created on import (in the browser).
 */
export type ClipId = string & { readonly __unit: "ClipId" };
/**
 * v7, created per export; the usage-receipt idempotency key.
 */
export type ExportId = string & { readonly __unit: "ExportId" };
export type UserId = string & { readonly __unit: "UserId" };
/**
 * Per-browser analytics id.
 */
export type AnonId = string & { readonly __unit: "AnonId" };
/**
 * Stable hash, TS §17.6. Serialized as a decimal string, because a JavaScript
 * number cannot hold 64 bits.
 */
export type EventId = string & { readonly __unit: "EventId" };
export type WordIdx = number & { readonly __unit: "WordIdx" };
export type SentenceIdx = number & { readonly __unit: "SentenceIdx" };
export type JobId = number & { readonly __unit: "JobId" };
/**
 * A position in a long source file, in ms (TS §44.1, V6.3). Only an
 * `Assembly` relates it to a `TimeMs`: there is no `From` between the two,
 * nor to or from `OutMs`. For a dropped clip (`Assembly::whole`) the two
 * numbers are equal, as `TimeMs` and `OutMs` are under the identity map.
 */
export type SourceMs = number & { readonly __unit: "SourceMs" };

/**
 * A stretch of the timeline. Invariant `start <= end`; build it with [`Span::new`].
 */
export type Span = { start: TimeMs, end: TimeMs, };

/**
 * A stretch of the program's timeline. Invariant `start <= end`; build it
 * with [`OutSpan::new`].
 */
export type OutSpan = { start: OutMs, end: OutMs, };

/**
 * Half-open: `start` is included, `end` is not.
 */
export type WordRange = { start: WordIdx, end: WordIdx, };

export type Rotation = "r0" | "r90" | "r180" | "r270";

/**
 * From the display size after rotation; square = `Landscape`.
 */
export type Orientation = "portrait" | "landscape";

export type ContainerKind = "mp4" | "mov" | "other";

export type VideoCodec = "h264" | "hevc" | "av1" | "vp9" | "pro_res" | "other";

export type AudioCodec = "aac" | "mp3" | "opus" | "pcm" | "other";

export type ProbeInfo = { container: ContainerKind, file_size: Bytes, duration: DurMs, video_tracks: number, audio_tracks: number, video: VideoTrackInfo | null, audio: AudioTrackInfo | null, };

export type VideoTrackInfo = { codec: VideoCodec,
/**
 * WebCodecs codec string, e.g. "avc1.640028".
 */
codec_string: string, coded_width: Px, coded_height: Px, rotation: Rotation, avg_fps: FpsMilli, max_fps: FpsMilli, is_vfr: boolean, frame_count: number, };

export type AudioTrackInfo = { codec: AudioCodec, codec_string: string, sample_rate: Hz, channels: number, };

/**
 * A validated clip; constructed only by `validate_probe()`.
 */
export type ClipInfo = { duration: DurMs,
/**
 * After rotation.
 */
display_width: Px,
/**
 * After rotation.
 */
display_height: Px, rotation: Rotation, orientation: Orientation, is_vfr: boolean, video_codec_string: string, audio_codec_string: string, audio_sample_rate: Hz, audio_channels: number, };

/**
 * Serialized as its `REJECT_*` code; also an analytics enum.
 */
export type RejectReason = "REJECT_CONTAINER" | "REJECT_CORRUPT" | "REJECT_NO_VIDEO" | "REJECT_NO_AUDIO" | "REJECT_MULTI_AUDIO_TRACK" | "REJECT_VIDEO_CODEC" | "REJECT_HEVC" | "REJECT_AUDIO_CODEC" | "REJECT_DURATION" | "REJECT_FILE_SIZE" | "REJECT_RESOLUTION" | "REJECT_FRAME_RATE" | "REJECT_DECODE_UNSUPPORTED" | "REJECT_NO_SPEECH";

export type Word = { text: string, start_ms: TimeMs, end_ms: TimeMs, confidence: Confidence, };

/**
 * `words` is a range, because sentences never overlap.
 */
export type Sentence = { words: WordRange, start_ms: TimeMs, end_ms: TimeMs, };

export type Unit = "none" | "usd" | "eur" | "gbp" | "inr" | "percent" | "milliseconds" | "seconds" | "minutes" | "hours" | "days" | "weeks" | "months" | "years" | "times" | "bytes" | "kilobytes" | "megabytes" | "gigabytes" | { "count": { noun: string, } };

/**
 * `display` is the caption form: "$10k", "800 ms", "10,000".
 */
export type Quantity = { value: number, unit: Unit, display: string, };

/**
 * A run of spoken words that is one quantity: "ten thousand" → 10,000.
 */
export type NormalizedSpan = { words: WordRange, quantity: Quantity, };

export type Transcript = { words: Array<Word>, sentences: Array<Sentence>, numbers: Array<NormalizedSpan>, model_version: string, };

/**
 * The kind of a detected event, and from V4 the kind of a plan item
 * (`PlanItem.kind`, v4implementation D-118): there is no second kind enum.
 * The four variants have the codes 0-3 of the event-id hash (D-47), fixed
 * forever. A release that draws a new kind appends a variant with the next
 * code; none is moved or removed. The order is the code order (a key of the
 * plan crate's per-kind limits).
 */
export type EventKind = "number_reveal" | "list_reveal" | "from_to" | "keyword_pop" | "emphasis" | "icon_pop" | "punch_in" | "emoji" | "hook_title" | "list_builder" | "number_moment" | "quote_card" | "versus" | "definition_card" | "step_tracker" | "timeline" | "checklist" | "shape_frame" | "transition" | "end_card" | "kinetic_moment";

/**
 * `at` is the time at which the item was spoken.
 */
export type ListItem = { ordinal: number, text: string, at: TimeMs, };

export type EventParams = { "kind": "number_reveal", value: Quantity, label: string | null, } | { "kind": "list_reveal", count: number, header: string, items: Array<ListItem>, } | { "kind": "from_to", from: Quantity, to: Quantity, label: string | null, } | { "kind": "keyword_pop", word: WordIdx, } | { "kind": "emphasis", word: WordIdx, treatment: Treatment, size: EmphasisSize, } | { "kind": "icon_pop", word: WordIdx, icon: IconId, } | { "kind": "punch_in", scale: ZoomScale, motion: ZoomMotion, } | { "kind": "emoji", word: WordIdx, emoji: EmojiId, place: EmojiPlace, } | { "kind": "hook_title", text: string, accent: number, } | { "kind": "list_builder", header: string, items: Array<ListItem>, } | { "kind": "number_moment", value: Quantity, form: NumberForm, label: string | null, } | { "kind": "quote_card", text: string, } | { "kind": "versus", left: string, right: string, left_value: Quantity | null, right_value: Quantity | null, } | { "kind": "definition_card", term: string, gloss: string, } | { "kind": "step_tracker", steps: Array<ListItem>, } | { "kind": "timeline", points: Array<ListItem>, } | { "kind": "checklist", items: Array<ListItem>, } | { "kind": "shape_frame", shape: ShapeId, } | { "kind": "transition", at: TimeMs, wipe: TransitionId, } | { "kind": "end_card", cta: string, } | { "kind": "kinetic_moment", words: Array<string>, keys: Array<number>, };

export type DetectedEvent = { id: EventId, kind: EventKind, span: Span, anchors: WordRange, params: EventParams,
/**
 * Always at least the kind's threshold; lower ones are never constructed.
 */
confidence: Confidence, enabled: boolean, };

export type EditPlan = {
/**
 * `PLAN_FORMAT`.
 */
format: number,
/**
 * The `CATALOG_VERSION` the plan was produced against.
 */
catalog: number, source: PlanSource,
/**
 * Empty until V6.3.
 */
cuts: Array<Cut>, items: Array<PlanItem>,
/**
 * Empty until V6.2.
 */
chapters: Array<Chapter>,
/**
 * Empty until V6.2.
 */
extras: TextExtras,
/**
 * `None` until V6.7.
 */
music: MusicCue | null, };

/**
 * Who wrote the plan: set by the producer, never by a model.
 */
export type PlanSource = { "kind": "rules" } | { "kind": "model", provider: string, model: string, };

export type Cut = { "kind": "lead", keep: DurMs, } | { "kind": "trail", keep: DurMs, } | { "kind": "gap", after: WordIdx, keep: DurMs, } | { "kind": "keep_gap", after: WordIdx, } | { "kind": "words", range: WordRange, why: CutWhy, };

export type CutWhy = "filler" | "false_start";

/**
 * One visual of the plan. `kind` is the event kind (D-118); `params` repeat
 * it as their tag, and validation checks that the two agree.
 */
export type PlanItem = { id: EventId, kind: EventKind, anchors: WordRange, params: ItemParams,
/**
 * `Some` for an item of the rules (INV-6), `None` for one of a model.
 */
confidence: Confidence | null, };

/**
 * What an item shows. The four kinds point at words; `Detected` carries the
 * detector's own reading and is written by the rules producer only (D-120).
 */
export type ItemParams = { "kind": "number_reveal", "params": { value: QuantityRef, label: Label | null, } } | { "kind": "list_reveal", "params": { header: Label | null, items: Array<ListPoint>, } } | { "kind": "from_to", "params": { from: QuantityRef, to: QuantityRef, label: Label | null, } } | { "kind": "keyword_pop", "params": { word: WordIdx, } } | { "kind": "detected", "params": EventParams } | { "kind": "emphasis", "params": { word: WordIdx, treatment: Treatment, size: EmphasisSize, } } | { "kind": "icon_pop", "params": { word: WordIdx, icon: IconId, } } | { "kind": "punch_in", "params": { scale: ZoomScale, motion: ZoomMotion, } } | { "kind": "emoji", "params": { word: WordIdx, emoji: EmojiId, place: EmojiPlace, } } | { "kind": "hook_title", "params": { accent: number, } } | { "kind": "list_builder", "params": { header: Label | null, items: Array<ListPoint>, } } | { "kind": "number_moment", "params": { value: QuantityRef, form: NumberForm, label: Label | null, } } | { "kind": "quote_card", "params": { quote: WordRange, } } | { "kind": "versus", "params": { left: Label, right: Label, left_value: QuantityRef | null, right_value: QuantityRef | null, } } | { "kind": "definition_card", "params": { term: Label, gloss: Label, } } | { "kind": "step_tracker", "params": { steps: Array<ListPoint>, } } | { "kind": "timeline", "params": { points: Array<ListPoint>, } } | { "kind": "checklist", "params": { items: Array<ListPoint>, } } | { "kind": "shape_frame", "params": { shape: ShapeId, } } | { "kind": "transition", "params": { at: WordIdx, kind: TransitionId, } } | { "kind": "end_card", "params": { cta: Label, } } | { "kind": "kinetic_moment", "params": { key: WordIdx, also: WordIdx | null, } };

export type ListPoint = { at: WordIdx, label: Label, };

/**
 * A number as a pointer to the words that say it; `validate` reads the
 * number from them (D-121). One field, so that a later form can be added
 * beside `words` without breaking format 1.
 */
export type QuantityRef = { words: WordRange, };

/**
 * Text a plan shows. Its length and digit rules are `validate`'s (TS §40.4 V-4).
 */
export type Label = string;

export type Chapter = { starts_at: WordIdx, title: Label, };

/**
 * Text around the video. Every field may be left out (empty until V6.2).
 */
export type TextExtras = { hook: Label | null, post_caption: string | null, hashtags: Array<Label>, };

export type MusicEnergy = "calm" | "steady" | "upbeat";

export type MusicCue = { fits: boolean, energy: MusicEnergy, };

/**
 * What `offcut-plan`'s `validate` left out of a plan, and why (TS §40.4).
 * `kind` is `None` for a cut, a chapter, a text extra or a music cue. No
 * content: it may become an analytics event (V6.2).
 */
export type Dropped = { kind: EventKind | null, reason: DropReason, };

export type DropReason = "unknown_kind" | "wrong_producer" | "params_mismatch" | "anchors_out_of_range" | "anchor_rule" | "label_too_long" | "label_digits" | "number_unresolved" | "over_limit" | "too_close" | "zone_taken" | "not_in_this_build" | "density" | "hook_missing" | "cut_duplicate" | "cut_keep" | "cut_at_keep_gap" | "cut_over_item";

/**
 * Both values are z-scores against the word's sentence.
 */
export type WordProsody = { energy_z: number, pitch_z: number, };

/**
 * `per_word.len()` equals `transcript.words.len()`.
 */
export type Prosody = { per_word: Array<WordProsody>, };

/**
 * Caption style (PS §12.2).
 */
export type StyleId = "clean" | "bold" | "tech" | "glow" | "punch" | "solo" | "comic" | "editorial" | "neon" | "type" | "silk";

/**
 * Horizontal crop position: -1.0 (left) ..= 1.0 (right); 0.0 is the centre.
 * Checked in `new` and when deserializing.
 */
export type CropOffset = number;

/**
 * Where the caption block's centre sits: 0.0 at the top of the band captions
 * may use, 1.0 at its bottom (v4implementation D-171). Checked in `new` and
 * when deserializing.
 */
export type CaptionPlacement = number;

/**
 * REOPENED in V4 (D-169, D-171): the last two fields. Their serde defaults
 * make a record V3 wrote read as V4's default.
 */
export type EditState = {
/**
 * Replacement text; "" hides the word; timing never changes.
 */
word_edits: { [key in WordIdx]: string },
/**
 * The enabled flag chosen by the user.
 */
event_overrides: { [key in EventId]: boolean }, style: StyleId, crop_offset: CropOffset, caption_position: CaptionPlacement,
/**
 * Numbers in the captions in the accent colour (D-169).
 */
highlight_numbers: boolean,
/**
 * REOPENED in V6.2 (v6.2implementation D-485, DC-16): the Enhance
 * settings. Left out of the JSON when it is `Enhance::v5()`, so a state
 * without a choice serializes as V6.1 wrote it, and a record without the
 * field reads as `v5()`.
 */
enhance?: Enhance,
/**
 * V6.3 (D-541, DC-21): the cuts the user put back, by key. Left out of
 * the JSON while empty, so a V5 state serializes, hashes and caches as
 * it did; a record without it reads as empty.
 */
cut_restores?: Array<CutKey>,
/**
 * V6.3 (D-541): filler-word cuts switched on. Left out while `false`.
 */
filler_cuts?: boolean,
/**
 * V6.4 (D-587, F-10; DECLARED CHANGE): the parts of a short the user
 * removed, by their index in the short's fixed assembly (play order).
 * Each becomes a forced removal through `timemap::build_with_removals`,
 * so no word index moves. Left out of the JSON while empty, so a V5 and
 * a V6.3 state serialize, hash and cache as they did; a record without
 * it reads as empty.
 */
part_removals?: Array<number>,
/**
 * V6.6b (v6.6bimplementation D-673, DC-29): the finished look's
 * switches. Left out of the JSON while it is `Look::none()`, so a state
 * of before V6.6b serializes, hashes and caches as it did; a record
 * without the field reads as `none()`.
 */
look?: Look,
/**
 * V6.7 (v6.7implementation D-748, DC-35): the clip's music and sound
 * effects switches and its track. Left out of the JSON while it is
 * `Sound::none()`, so a state of before V6.7 serializes, hashes and
 * caches as it did; a record without the field reads as `none()`.
 */
sound?: Sound,
/**
 * V6.8 (v6.8implementation D-845, D-854, DC-46): the clip's B-rolls, the
 * AI's and the person's. Left out of the JSON while empty, as are the two
 * members below, so a state of before V6.8 serializes, hashes and caches
 * as it did; a record without them reads as none.
 */
broll?: Array<Broll>,
/**
 * V6.8 (D-880, DC-46): the AI's suggestions, words and a search. Kept
 * with the edit, never drawn.
 */
broll_ideas?: Array<BrollIdea>,
/**
 * V6.8 (D-855, DC-46): the short zoom at a short's joins.
 */
join_zoom?: boolean,
/**
 * V6.10 (D-1125): this short is drawn without the person's brand. Left out while false.
 */
brand_off?: boolean, };

/**
 * One stretch of the program, in program order.
 */
export type Segment = { "kind": "source", src: Span, } | { "kind": "hold", at: TimeMs, dur: DurMs, };

/**
 * The program as a list of segments. The field is private: `identity` is the
 * one constructor in V4, and deserialization checks what it reads.
 */
export type TimeMap = { segments: Array<Segment>, };

export type Plan = "free" | "creator";

export type ProfileKind = "preview" | "free" | "creator";

export type ExportProfile = { kind: ProfileKind, width: Px, height: Px, watermark: boolean, video_bitrate: BitsPerSec, audio_bitrate: BitsPerSec, };

export type ChangeSummary = {
/**
 * The enhancement chain ran (TS §18).
 */
voice_cleaned: boolean,
/**
 * Enabled KeywordPop events.
 */
captions_emphasized: number,
/**
 * Enabled NumberReveal + ListReveal + FromTo events.
 */
visual_moments: number,
/**
 * V6.3 (D-542): the `Gap` cuts applied. Left out while 0.
 */
pauses_shortened?: number,
/**
 * V6.3 (D-542): everything the time map removed. Left out while 0.
 */
time_removed?: DurMs,
/**
 * V6.7 (v6.7implementation D-759): the music under the voice: the
 * library track's id (the words are the page's, `copy/sound.ts`).
 * Left out while none.
 */
music_label?: string,
/**
 * V6.7 (D-759): the sound effects placed. Left out while none.
 */
effects_count?: number,
/**
 * V6.7 (D-759, D-772): why a short with sound went out with the voice
 * alone (the page's `SoundFallback`: `no_track`, `own_track`,
 * `download`, `decode`, `cues` or `mix`). Left out when it did not.
 */
sound_fallback?: string, };

export type PipelineStage = "probe_audio" | "asr" | "audio_chain" | "detect_scene" | "render_encode" | "mux";

/**
 * Every `E_*` code, in the order of TS §11.2.
 */
export type ErrorCode = "E_MODEL_DOWNLOAD" | "E_MODEL_HASH" | "E_MODEL_STORAGE" | "E_STORAGE_QUOTA" | "E_STORAGE_IO" | "E_DECODE_AUDIO" | "E_DECODE_VIDEO" | "E_ASR_RUNTIME" | "E_ASR_OOM" | "E_DSP" | "E_GPU_INIT" | "E_GPU_LOST" | "E_ENCODE_VIDEO" | "E_ENCODE_AUDIO" | "E_MUX" | "E_WORKER_CRASH" | "E_NET_OFFLINE" | "E_NET_TIMEOUT" | "E_API_5XX" | "E_API_RATE_LIMITED" | "E_AUTH_LINK_INVALID" | "E_AUTH_LINK_EXPIRED" | "E_AUTH_SESSION_EXPIRED" | "E_AUTH_EMAIL_UNAVAILABLE" | "E_BILLING_UNAVAILABLE" | "E_BILLING_PENDING" | "E_ENTITLEMENT_INVALID" | "E_ENTITLEMENT_EXPIRED" | "E_INTERNAL";

/**
 * Why the browser cannot run Offcut, in the check order of TS §13.2.
 * The first failing check in this order is the reported reason.
 */
export type UnsupportedReason = "UNSUPPORTED_MOBILE" | "UNSUPPORTED_WEBCODECS" | "UNSUPPORTED_THREADS" | "UNSUPPORTED_WASM_SIMD" | "UNSUPPORTED_STORAGE" | "UNSUPPORTED_LOW_MEMORY" | "UNSUPPORTED_WEBGPU" | "UNSUPPORTED_H264_DECODE" | "UNSUPPORTED_H264_ENCODE" | "UNSUPPORTED_AAC_DECODE" | "UNSUPPORTED_AAC_ENCODE";

/**
 * Where a failure happened: the six pipeline stages, then five places outside the pipeline.
 */
export type FailureStage = "probe_audio" | "asr" | "audio_chain" | "detect_scene" | "render_encode" | "mux" | "import" | "model" | "preview" | "storage" | "api";

/**
 * The page a file was dropped on (v1.4).
 */
export type Entry = "clip" | "long";

/**
 * The build's flags that change routing (`features.ts`); `hdr_ok` stays false in V6.1.
 */
export type RouteFlags = { long_video: boolean, high_res: boolean, hdr_ok: boolean, };

/**
 * What the video's sample entry says beyond `ProbeInfo` (D-396, D-397).
 */
export type VideoDetail = {
/**
 * From `colr`: `nclx` with transfer characteristics 16 (PQ) or 18 (HLG).
 */
is_hdr: boolean,
/**
 * The WebCodecs string built from `hvcC` (e.g. "hvc1.1.6.L150.90"); none for other codecs.
 */
hevc_codec_string: string | null, };

/**
 * A long source; constructed only by `route_probe`.
 */
export type SourceInfo = { duration: DurMs,
/**
 * After rotation.
 */
display_width: Px,
/**
 * After rotation.
 */
display_height: Px, rotation: Rotation, orientation: Orientation, is_vfr: boolean, is_hdr: boolean, avg_fps: FpsMilli, video_codec: VideoCodec, video_codec_string: string, audio_codec_string: string, audio_sample_rate: Hz, audio_channels: number,
/**
 * The track the long path reads: the first audio track in file order (P171).
 */
audio_track: number,
/**
 * Every audio track; the long path accepts more than one.
 */
audio_tracks: number, };

/**
 * Which path a file takes.
 */
export type Route = { "clip": ClipInfo } | { "long": SourceInfo };

/**
 * The reasons V6.1 adds to the V5 list, serialized as their `REJECT_*` codes.
 */
export type SourceReject = "REJECT_HDR";

/**
 * Why `route_probe` refuses a file: one V5 reason, or one V6.1 adds. It
 * serializes as the bare code, so the two sets read as one list.
 */
export type RouteReject = RejectReason | SourceReject;

/**
 * The error codes the long path adds (TS §43.9), serialized as their `E_*` codes.
 */
export type SourceErrorCode = "E_SOURCE_READ" | "E_SOURCE_AUDIO" | "E_SHORTS_QUOTA" | "E_SOURCE_PART_COPY";

/**
 * How an `Emphasis` marks its word in the caption (TS §47.3).
 */
export type Treatment = "colour" | "underline" | "highlight";

/**
 * `Punch` shows the word alone, large (TS §47.3; at most one per 6 s, D-452).
 */
export type EmphasisSize = "normal" | "punch";

export type ZoomScale = "mild" | "strong";

/**
 * `Snap` jumps in on one strong word; `Push` eases in across a sentence (TS §47.2).
 */
export type ZoomMotion = "snap" | "push";

/**
 * Where an `Emoji` sits against its word.
 */
export type EmojiPlace = "beside" | "under" | "big";

/**
 * An icon of the bundle (24; D-495).
 */
export type IconId = "trending_up" | "trending_down" | "bar_chart" | "dollar" | "wallet" | "shopping_cart" | "briefcase" | "clock" | "calendar" | "lightbulb" | "target" | "check" | "cross" | "alert" | "arrow_right" | "heart" | "star" | "book" | "lock" | "shield" | "users" | "smartphone" | "laptop" | "mail";

/**
 * An emoji of the bundle (48; D-495).
 */
export type EmojiId = "laughing" | "heart_eyes" | "star_struck" | "mind_blown" | "thinking" | "shocked" | "crying" | "cool" | "partying" | "skeptical" | "eyes" | "angry" | "nervous" | "thumbs_up" | "thumbs_down" | "clap" | "raised_hands" | "muscle" | "folded_hands" | "handshake" | "money_bag" | "banknote" | "money_wings" | "gem" | "chart_up" | "chart_down" | "trophy" | "light_bulb" | "brain" | "target" | "crown" | "rocket" | "fire" | "hundred" | "sparkles" | "lightning" | "star" | "collision" | "party_popper" | "check" | "cross" | "warning" | "question" | "exclamation" | "alarm_clock" | "hourglass" | "heart" | "broken_heart";

/**
 * What the voice stage does.
 */
export type VoiceMode = "clean" | "level";

export type Enhance = { voice: VoiceMode,
/**
 * The camera drift and the rules' zooms (TS §47.2).
 */
motion: boolean, };

/**
 * A stretch of the source, `start` inclusive, `end` exclusive. An
 * `Assembly` holds only non-empty spans (`from_parts` refuses an empty one).
 */
export type SourceSpan = { start: SourceMs, end: SourceMs, };

/**
 * What a part does in the short: for the review list and the model's
 * reasons. `Whole` is the one part of `Assembly::whole`.
 */
export type PartRole = "whole" | "hook" | "setup" | "body" | "payoff" | "cta";

/**
 * One part of a short: a stretch of the source and why it is there.
 */
export type Part = { src: SourceSpan, role: PartRole, };

/**
 * The parts of a short in play order, and the duration of the source they
 * come from (D-536). Both fields are private: `whole` and `from_parts` are
 * the constructors, and deserialization runs `from_parts`.
 */
export type Assembly = { source_duration: DurMs, parts: Array<Part>, };

/**
 * Where a recording time of the virtual clip is in the source: the source
 * time and the index of the part that plays it (D-537; TS §44.2 called it
 * `SourcePos`).
 */
export type AssemblyPos = { at: SourceMs, part: number, };

/**
 * A path inside the origin-private file system, relative to its root: `/`
 * separated segments of `[A-Za-z0-9._-]`, none empty, `.` or `..` (D-538).
 * Rust only checks the shape; the web builds the path (`opfs.ts`' `paths`).
 * Generated as `string`.
 */
export type OpfsPath = string;

/**
 * One file a short reads its media from (TS §44.8): a copy of a stretch of
 * the source. `covers` is the source range the file holds; `starts_at` is
 * the source time of its first sample, at or before `covers.start`, so a
 * source time `s` is `s − starts_at` into the file.
 */
export type PartFile = { covers: SourceSpan, starts_at: SourceMs, path: OpfsPath, };

/**
 * The files a short's media comes from, in ascending source order, never
 * empty (TS §44.8). Read and checked into a `SourceMedia`.
 */
export type SourceMedia = { files: Array<PartFile>, };

/**
 * The stable name of a cut (V6.3, v6.3 plan D-540): what it removes, not
 * where it sits in the plan, so a restore survives a regenerated plan that
 * proposes the same cut, and a key the new plan lacks is ignored. One of
 * `lead`, `trail`, `gap:<after>`, `words:<range.start>`, the number in
 * decimal without leading zeros. Built only by `CutKey::of`; checked on
 * read; ordered as strings, so Rust's `BTreeSet` and the web's `a < b` sort
 * agree. Generated as `string`.
 * V6.4 (D-587): also `part:<index>`, a short's removed part (`CutKey::part`).
 */
export type CutKey = string;

/**
 * A short's place in the validated list. Generated as a plain `number`
 * (no brand), so the brands' count stays as it is (D-569).
 */
export type ShortId = number;

/**
 * Sentences `start..end`: half-open and never empty. Reading refuses an
 * empty or reversed range.
 */
export type SentenceRange = { start: SentenceIdx, end: SentenceIdx, };

export type ShortStyle = "hook" | "story" | "listicle" | "explainer" | "quote" | "reaction" | "trivia";

/**
 * One part of a drafted short: whole sentences and what they do.
 */
export type PartDraft = { sentences: SentenceRange, role: PartRole, };

/**
 * A short as the model or the rules draft it; nothing reads one before `validate_shorts`.
 */
export type ShortDraft = { title: Label, style: ShortStyle, parts: Array<PartDraft>, why: Label, };

/**
 * The drafted shorts of one source. `source` is set by the server or the
 * rules producer, never by the model, as for `EditPlan`.
 */
export type ShortsPlan = { format: number, source: PlanSource, shorts: Array<ShortDraft>, };

/**
 * A validated short (INV-25). `Serialize` only: Rust never reads one back
 * (the shorts row stores it as data; D-569). Its fields are private, and
 * `offcut-plan`'s `validate_shorts` is its one constructor.
 */
export type ShortSpec = { id: ShortId, title: Label, style: ShortStyle, why: Label, assembly: Assembly, ranges: Array<SentenceRange>, source: PlanSource, };

/**
 * Why `validate_shorts` (or `shorts_from_rules`) dropped a drafted short.
 * Ordered (V6.4 P266) so that `director_result` counts drops in a map.
 */
export type DropShortReason = "outside_transcript" | "empty" | "too_short" | "too_long" | "too_many_parts" | "overlap" | "shared_too_much" | "duplicate" | "too_few_words" | "over_limit" | "assembly";

/**
 * A dropped short: its index in the plan as drafted, and why.
 */
export type DroppedShort = { index: number, reason: DropShortReason, };

/**
 * One sentence of the master transcript, with how it was said (D-572).
 */
export type ShortsSentence = {
/**
 * Its words' text as transcribed, joined with single spaces.
 */
text: string,
/**
 * Its first word's start, in source time.
 */
start: SourceMs,
/**
 * Its last word's end, in source time.
 */
end: SourceMs,
/**
 * Its mean level against the source's sentences, in standard deviations, to 2 decimals.
 */
energy_z: number,
/**
 * The silence since the previous sentence's last word (0 for the first).
 */
pause_before: DurMs, };

/**
 * The body of `POST /shorts`: one long source's sentences, in order; a
 * sentence's index is its place in `sentences`.
 */
export type ShortsRequest = { duration: DurMs, sentences: Array<ShortsSentence>, want: number,
/**
 * V6.9 (D-920): the wish, left out of the body when absent, so a request
 * without one is today's bytes; `deny_unknown_fields` still refuses any
 * other member.
 */
wish?: ShortsWish, };

/**
 * A rectangle in shares of the source's display frame: every value is in
 * `0.0..=1.0`, and the rectangle ends inside the frame.
 */
export type NormRect = { x: number, y: number, w: number, h: number, };

/**
 * One face found in one picture. `eyes_y` and `mouth_y` are shares of the
 * display height; `score` is the detector's, `0.0..=1.0`.
 */
export type FaceBox = { rect: NormRect, eyes_y: number, mouth_y: number, score: number, };

/**
 * What one picture of the clip showed, at `at` on the clip's recording time.
 */
export type FaceSample = { at: TimeMs,
/**
 * At most `MAX_FACES_PER_SAMPLE`, the largest first.
 */
faces: Array<FaceBox>,
/**
 * The picture's luma histogram: each bin's share of the pixels, 0 to 255.
 */
luma: [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number],
/**
 * The share of the picture unchanged since the sample before.
 */
still: number,
/**
 * The picture's edge density.
 */
edges: number, };

/**
 * What a shot is framed as (D-636): one speaker, a screen with a speaker's
 * window, the whole frame, or today's centre crop.
 */
export type ShotKind = "single" | "split" | "fit" | "centre";

/**
 * How a shot is laid out on the canvas (D-636, D-637).
 */
export type FrameLayout = { "kind": "single" } | { "kind": "fit" } | { "kind": "split", top: NormRect, bottom: NormRect, cover?: Cover, };

/**
 * (P288a; the founder, CP 2: "fill the window's spot with the slide's own
 * background colour, taken from the pixels around it") A rectangle of the
 * source frame painted one colour, over the screen of a Split.
 */
export type Cover = { rect: NormRect,
/**
 * Red, green, blue.
 */
rgb: [number, number, number], };

/**
 * Where the face a key follows has its eyes and its mouth, and how high
 * the face is: shares of the source's display height.
 */
export type FaceZone = { eyes_y: number, mouth_y: number, height: number, };

/**
 * One key of a path, at `at` on the clip's recording time. `cx` is the
 * crop's centre, a share of the source's display width.
 */
export type FrameKey = { at: TimeMs, cx: number,
/**
 * This key starts a shot: the centre jumps here.
 */
cut: boolean, layout: FrameLayout, zone: FaceZone | null, };

export type Look = {
/**
 * The thin bar that fills as the short plays (F-2).
 */
progress_bar: boolean,
/**
 * The opening blur-zoom of the first frames (F-6).
 */
reveal: boolean,
/**
 * Frosted glass behind the cards, where the device can draw it.
 */
glass: boolean, };

/**
 * How a `NumberMoment` shows its number: counting up to it, or as a bar
 * that fills to it.
 */
export type NumberForm = "count" | "bar";

/**
 * The shape a `ShapeFrame` shows the speaker in (D-684).
 */
export type ShapeId = "circle" | "rounded";

/**
 * The shape that sweeps across at a `Transition` (D-684).
 */
export type TransitionId = "circle_wipe" | "diagonal_wipe" | "slide_wipe" | "blinds_wipe" | "shutter_wipe";

/**
 * A clip's two switches and its track. `track: None` means the suggestion's
 * first track (F-1, D-753).
 */
export type Sound = { effects: boolean, music: boolean, track?: TrackRef, };

/**
 * The track a person picked: one of the library's, or their own file's.
 */
export type TrackRef = { "kind": "library", id: MusicTrackId, } | { "kind": "own", id: OwnTrackId, };

/**
 * A library track's id, checked on read (`[a-z0-9-]{1,32}`).
 */
export type MusicTrackId = string;

/**
 * An own file's id: the first 16 hex digits of its kept PCM's SHA-256 (D-761).
 */
export type OwnTrackId = string;

/**
 * Whether a clip's source already has music under the voice (F-6, D-763).
 */
export type SoundBed = "music" | "quiet";

/**
 * The speech measured by rules (F-1, D-746). `loudness_range_lu` is `None`
 * under 3 s of audio, and is then left out of the JSON.
 */
export type SpeechSignals = {
/**
 * Words a minute of speaking time.
 */
pace_wpm: number,
/**
 * Gaps of 300 ms or more, over the duration.
 */
pause_share: number, loudness_range_lu?: number,
/**
 * Words with `energy_z` of 1.5 or more.
 */
emphasis_share: number,
/**
 * Words with `|pitch_z|` of 1.5 or more.
 */
pitch_share: number, };

/**
 * The AI's music answer (D-749, D-750): a mood and 1 to 3 different ids.
 * The server's parse is lenient and builds it only from a clean list; this
 * type holds the invariant.
 */
export type MusicAnswer = { energy: MusicEnergy, tracks: Array<MusicTrackId>, };

/**
 * Whose suggestion a clip's tracks are (D-751).
 */
export type SuggestedBy = "ai" | "rules";

/**
 * The suggested tracks, first the default (F-1, D-753).
 */
export type MusicSuggestion = { tracks: Array<MusicTrackId>, from: SuggestedBy, };

/**
 * The pack's sounds (D-729, §9); each is named as its id in the pack.
 */
export type CueSound = "whoosh-soft" | "whoosh-fast" | "punch-hit" | "pop" | "pop-soft" | "click" | "ding" | "swish-tiny";

/**
 * How a cue's sound meets its time: by its peak, or by its onset (D-740).
 */
export type Align = "peak" | "onset";

/**
 * One sound at one time of the program (D-743 to D-745).
 */
export type SoundCue = { at: OutMs, sound: CueSound, align: Align,
/**
 * Its level from the voice's loudness, in dB.
 */
rel_db: number,
/**
 * Higher is kept first when two cues are too close (D-744).
 */
priority: number, };

/**
 * One B-roll of a clip's edit.
 */
export type Broll = {
/**
 * 16 lower-case hex digits, checked on read; the page makes them (D-853).
 */
id: string, at: BrollAt, asset: AssetRef, fit: BrollFit, by: PlacedBy,
/**
 * Switched off by the person; left out while it is on (D-854).
 */
off?: boolean, };

/**
 * Where a B-roll stands. A tag with one value today (D-845, DC-56).
 */
export type BrollAt = { "kind": "words", start: WordIdx, end: WordIdx, };

/**
 * The clip or the picture a B-roll shows.
 */
export type AssetRef = {
/**
 * 16 lower-case hex digits, checked on read.
 */
id: string,
/**
 * A picture, not a video.
 */
picture: boolean,
/**
 * As shown: after its rotation.
 */
width: Px,
/**
 * As shown: after its rotation.
 */
height: Px, rotation: Rotation,
/**
 * 0 for a picture.
 */
duration: DurMs,
/**
 * Where in the clip the B-roll begins.
 */
start: DurMs, };

/**
 * How the B-roll's picture stands in the frame (D-846).
 */
export type BrollFit = "cover" | "whole";

/**
 * Who placed a B-roll: §8 has its numbers for each.
 */
export type PlacedBy = "ai" | "person";

/**
 * A suggestion of the AI: the words, and what to search for. Never drawn (D-880).
 */
export type BrollIdea = { at: BrollAt, search: string, };

/**
 * What is asked for: the best moments, or one summary short (refused by the
 * server until the summary is built).
 */
export type WishKind = "moments" | "summary";

/**
 * The length asked. The four wire names are written out, so the page's
 * fake, the prompt's snapshot and the server agree.
 */
export type WishLength = { "kind": "under_30" } | { "kind": "from_30_to_60" } | { "kind": "from_60_to_90" } | { "kind": "about", seconds: number, };

/**
 * The wish of one `/shorts` request. `topic` and `text` are the person's
 * typing: checked here by [`check_wish`], and written into the prompt as
 * JSON strings.
 */
export type ShortsWish = { kind: WishKind,
/**
 * The topic box; left out when absent.
 */
topic?: string,
/**
 * What the device could not read of the free-text line; left out when absent.
 */
text?: string,
/**
 * Left out when absent.
 */
length?: WishLength,
/**
 * Places the person already has shorts from, in the request's own
 * indexes; left out when empty.
 */
have?: Array<SentenceRange>, };

export const LIMITS = {
  MAX_CLIP_DURATION: 90000 as DurMs,
  MAX_FILE_SIZE: 500000000 as Bytes,
  MAX_LONG_SIDE: 1920 as Px,
  MAX_INPUT_FPS: 60000 as FpsMilli,
  INPUT_FPS_TOLERANCE: 500 as FpsMilli,
  OUTPUT_FPS: 30,
  CREATOR_WIDTH: 1080 as Px,
  CREATOR_HEIGHT: 1920 as Px,
  FREE_WIDTH: 720 as Px,
  FREE_HEIGHT: 1280 as Px,
  FREE_EXPORTS_PER_MONTH: 3 as ExportCount,
  CREATOR_FAIR_USE_PER_MONTH: 100 as ExportCount,
  ENTITLEMENT_OFFLINE_TTL_SECS: 604800,
  MIN_DEVICE_MEMORY_GB: 4,
  CAPABILITY_CHECK_BUDGET: 3000 as DurMs,
  DETECTOR_PRECISION_TARGET: 0.9,
  PREVIEW_MAX_DRIFT: 80 as DurMs,
  LOUDNESS_TOLERANCE_LU: 1,
  ANALYTICS_RETENTION_DAYS: 90,
  MIN_WORDS: 3,
  MAX_RECENT_CLIPS: 5,
  MAX_PARTS_PER_SHORT: 8,
  MAX_SHORT_DURATION: 90000 as DurMs,
  PART_COPY_HANDLE: 1000 as DurMs,
} as const;

export const PLAN_FORMAT = 1;
export const CATALOG_VERSION = 2;
export const CATALOG_LOOK = 4;

export const ERROR_CODES = [
  "E_MODEL_DOWNLOAD",
  "E_MODEL_HASH",
  "E_MODEL_STORAGE",
  "E_STORAGE_QUOTA",
  "E_STORAGE_IO",
  "E_DECODE_AUDIO",
  "E_DECODE_VIDEO",
  "E_ASR_RUNTIME",
  "E_ASR_OOM",
  "E_DSP",
  "E_GPU_INIT",
  "E_GPU_LOST",
  "E_ENCODE_VIDEO",
  "E_ENCODE_AUDIO",
  "E_MUX",
  "E_WORKER_CRASH",
  "E_NET_OFFLINE",
  "E_NET_TIMEOUT",
  "E_API_5XX",
  "E_API_RATE_LIMITED",
  "E_AUTH_LINK_INVALID",
  "E_AUTH_LINK_EXPIRED",
  "E_AUTH_SESSION_EXPIRED",
  "E_AUTH_EMAIL_UNAVAILABLE",
  "E_BILLING_UNAVAILABLE",
  "E_BILLING_PENDING",
  "E_ENTITLEMENT_INVALID",
  "E_ENTITLEMENT_EXPIRED",
  "E_INTERNAL",
] as const;

export const REJECT_REASONS = [
  "REJECT_CONTAINER",
  "REJECT_CORRUPT",
  "REJECT_NO_VIDEO",
  "REJECT_NO_AUDIO",
  "REJECT_MULTI_AUDIO_TRACK",
  "REJECT_VIDEO_CODEC",
  "REJECT_HEVC",
  "REJECT_AUDIO_CODEC",
  "REJECT_DURATION",
  "REJECT_FILE_SIZE",
  "REJECT_RESOLUTION",
  "REJECT_FRAME_RATE",
  "REJECT_DECODE_UNSUPPORTED",
  "REJECT_NO_SPEECH",
] as const;

export const UNSUPPORTED_REASONS = [
  "UNSUPPORTED_MOBILE",
  "UNSUPPORTED_WEBCODECS",
  "UNSUPPORTED_THREADS",
  "UNSUPPORTED_WASM_SIMD",
  "UNSUPPORTED_STORAGE",
  "UNSUPPORTED_LOW_MEMORY",
  "UNSUPPORTED_WEBGPU",
  "UNSUPPORTED_H264_DECODE",
  "UNSUPPORTED_H264_ENCODE",
  "UNSUPPORTED_AAC_DECODE",
  "UNSUPPORTED_AAC_ENCODE",
] as const;

export const SOURCE_LIMITS = {
  MAX_SOURCE_DURATION: 2700000 as DurMs,
  MAX_INPUT_LONG_SIDE: 3840 as Px,
  MAX_FILE_SIZE_HIGH_RES: 16000000000 as Bytes,
  CLOUD_WINDOW_S: 90,
  CLOUD_OVERLAP_S: 10,
  MAX_SOURCE_WINDOWS: 35,
  MAX_LINK_SOURCE_DURATION: 5400000 as DurMs,
  MAX_LINK_SOURCE_WINDOWS: 69,
} as const;

export const SOURCE_REJECT_REASONS = [
  "REJECT_HDR",
] as const;

export const SOURCE_ERROR_CODES = [
  "E_SOURCE_READ",
  "E_SOURCE_AUDIO",
  "E_SHORTS_QUOTA",
  "E_SOURCE_PART_COPY",
] as const;

export const SHORTS_LIMITS = {
  MIN_SHORTS_PER_SOURCE: 3,
  MAX_SHORTS_PER_SOURCE: 10,
  MIN_SHORT_DURATION: 15000 as DurMs,
  MAX_DIRECTOR_PARTS: 4,
  MIN_WORDS_PER_SHORT: 25,
  SHORT_SHARE_MAX_PERMILLE: 200,
  SHORT_WORDS_JACCARD_MAX_PERMILLE: 600,
  PART_LEAD: 120 as DurMs,
  PART_TAIL: 200 as DurMs,
  FREE_LONG_VIDEOS_PER_MONTH: 1,
  SHORTS_BODY_LIMIT: 262144 as Bytes,
  POSTER_WIDTH: 360 as Px,
} as const;

export const SHORTS_FORMAT = 1;

export const VISION_LIMITS = {
  MAX_FRAME_KEYS: 600,
  MAX_FACE_SAMPLES: 4000,
  MAX_FACES_PER_SAMPLE: 4,
  LUMA_BINS: 16,
  CELL_COLS: 32,
  CELL_ROWS: 18,
  CELL_MAP_BYTES: 2880,
} as const;

export const WISH_LIMITS = {
  WISH_TOPIC_MAX_CHARS: 120,
  WISH_TEXT_MAX_CHARS: 300,
  WISH_HAVE_MAX: 60,
  WISH_ABOUT_MIN_S: 15,
  WISH_ABOUT_MAX_S: 90,
} as const;

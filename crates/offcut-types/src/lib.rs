//! Shared domain types for Offcut: units, ids, limits and every cross-boundary type.

pub mod assembly;
pub mod assets;
pub mod broll;
pub mod edit;
pub mod enhance;
pub mod error;
pub mod events;
pub mod frame_path;
pub mod ids;
pub mod limits;
pub mod look;
pub mod media;
pub mod one_video;
pub mod params;
pub mod plan;
pub mod profile;
pub mod prosody;
pub mod shapes;
pub mod shorts;
pub mod sound;
pub mod source;
pub mod stage;
pub mod summary;
pub mod timemap;
pub mod timemap_error;
pub mod transcript;
pub mod units;
pub mod vision;
pub mod wish;

pub use assembly::*;
pub use assets::*;
pub use broll::*;
pub use edit::*;
pub use enhance::*;
pub use error::*;
pub use events::*;
pub use frame_path::*;
pub use ids::*;
pub use limits::*;
pub use look::*;
pub use media::*;
pub use one_video::ONE_VIDEO_MAX;
pub use params::*;
pub use plan::*;
pub use profile::*;
pub use prosody::*;
pub use shapes::*;
pub use shorts::*;
pub use sound::*;
pub use source::*;
pub use stage::*;
pub use summary::*;
pub use timemap::*;
pub use timemap_error::TimeMapError;
pub use transcript::*;
pub use units::*;
pub use vision::*;
pub use wish::*;

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;
    use std::fmt::Debug;

    use serde::Serialize;
    use serde::de::DeserializeOwned;
    use ts_rs::TS;

    use super::typescript::codes;
    use super::{ErrorCode, RejectReason, UnsupportedReason};

    /// The string form of a code enum is the contract between Rust, TypeScript,
    /// the copy file and the analytics tables. This reads the codes from the
    /// TypeScript union and checks that serde reads and writes the same strings.
    fn assert_code_enum<T>(prefix: &str, count: usize)
    where
        T: TS + Serialize + DeserializeOwned + PartialEq + Debug,
    {
        let codes = codes::<T>(&ts_rs::Config::default());
        assert_eq!(codes.len(), count, "{codes:?}");

        let distinct: BTreeSet<&str> = codes.iter().map(String::as_str).collect();
        assert_eq!(distinct.len(), count, "a code appears twice in {codes:?}");

        for code in &codes {
            assert!(
                code.starts_with(prefix),
                "{code} does not start with {prefix}"
            );
            let rest_is_upper_snake = code
                .chars()
                .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '_');
            assert!(rest_is_upper_snake, "{code} is not UPPER_SNAKE_CASE");

            let json = format!("\"{code}\"");
            let value: T = serde_json::from_str(&json).unwrap();
            assert_eq!(serde_json::to_string(&value).unwrap(), json);
            assert_eq!(serde_json::from_str::<T>(&json).unwrap(), value);
        }
    }

    #[test]
    fn error_code_round_trips_as_29_e_codes() {
        assert_code_enum::<ErrorCode>("E_", 29);
    }

    #[test]
    fn reject_reason_round_trips_as_14_reject_codes() {
        assert_code_enum::<RejectReason>("REJECT_", 14);
    }

    #[test]
    fn unsupported_reason_round_trips_as_11_unsupported_codes() {
        assert_code_enum::<UnsupportedReason>("UNSUPPORTED_", 11);
    }
}

/// Generates `web/src/gen/domain.ts` (v1implementation §9). The output is one
/// string with a fixed order, `\n` line endings and no timestamp.
#[cfg(test)]
mod typescript {
    use std::fmt::Write as _;
    use std::path::Path;

    use ts_rs::{Config, TS, TypeVisitor};

    use super::*;

    const HEADER: &str = "\
// Generated from crates/offcut-types by `sh scripts/gen-types.sh`. Do not edit.
// To change anything here, change the Rust source and run the script again.
";

    /// The unit and id types. TypeScript gets a branded alias for each, so a
    /// `DurMs` cannot be passed where a `TimeMs` is expected there either.
    fn branded(v: &mut impl TypeVisitor) {
        v.visit::<TimeMs>();
        v.visit::<OutMs>();
        v.visit::<DurMs>();
        v.visit::<Micros>();
        v.visit::<FrameIdx>();
        v.visit::<SampleCount>();
        v.visit::<Hz>();
        v.visit::<FpsMilli>();
        v.visit::<Px>();
        v.visit::<Bytes>();
        v.visit::<BitsPerSec>();
        v.visit::<Confidence>();
        v.visit::<Lufs>();
        v.visit::<Dbfs>();
        v.visit::<UnixSecs>();
        v.visit::<ExportCount>();
        v.visit::<UsdCents>();
        v.visit::<ClipId>();
        v.visit::<ExportId>();
        v.visit::<UserId>();
        v.visit::<AnonId>();
        v.visit::<EventId>();
        v.visit::<WordIdx>();
        v.visit::<SentenceIdx>();
        v.visit::<JobId>();
        // V6.3: after every earlier unit so their order is unchanged.
        v.visit::<SourceMs>();
    }

    /// Every other type, in module order.
    fn declared(v: &mut impl TypeVisitor) {
        v.visit::<Span>();
        v.visit::<OutSpan>();
        v.visit::<WordRange>();
        v.visit::<Rotation>();
        v.visit::<Orientation>();
        v.visit::<ContainerKind>();
        v.visit::<VideoCodec>();
        v.visit::<AudioCodec>();
        v.visit::<ProbeInfo>();
        v.visit::<VideoTrackInfo>();
        v.visit::<AudioTrackInfo>();
        v.visit::<ClipInfo>();
        v.visit::<RejectReason>();
        v.visit::<Word>();
        v.visit::<Sentence>();
        v.visit::<Unit>();
        v.visit::<Quantity>();
        v.visit::<NormalizedSpan>();
        v.visit::<Transcript>();
        v.visit::<EventKind>();
        v.visit::<ListItem>();
        v.visit::<EventParams>();
        v.visit::<DetectedEvent>();
        v.visit::<EditPlan>();
        v.visit::<PlanSource>();
        v.visit::<Cut>();
        v.visit::<CutWhy>();
        v.visit::<PlanItem>();
        v.visit::<ItemParams>();
        v.visit::<ListPoint>();
        v.visit::<QuantityRef>();
        v.visit::<Label>();
        v.visit::<Chapter>();
        v.visit::<TextExtras>();
        v.visit::<MusicEnergy>();
        v.visit::<MusicCue>();
        v.visit::<Dropped>();
        v.visit::<DropReason>();
        v.visit::<WordProsody>();
        v.visit::<Prosody>();
        v.visit::<StyleId>();
        v.visit::<CropOffset>();
        v.visit::<CaptionPlacement>();
        v.visit::<EditState>();
        v.visit::<Segment>();
        v.visit::<TimeMap>();
        v.visit::<Plan>();
        v.visit::<ProfileKind>();
        v.visit::<ExportProfile>();
        v.visit::<ChangeSummary>();
        v.visit::<PipelineStage>();
        v.visit::<ErrorCode>();
        v.visit::<UnsupportedReason>();
        v.visit::<FailureStage>();
        // V6.1: the long path (source.rs), after every V5 type so their order is unchanged.
        v.visit::<Entry>();
        v.visit::<RouteFlags>();
        v.visit::<VideoDetail>();
        v.visit::<SourceInfo>();
        v.visit::<Route>();
        v.visit::<SourceReject>();
        v.visit::<RouteReject>();
        v.visit::<SourceErrorCode>();
        // V6.2: the new kinds' params (params.rs, assets.rs) and Enhance, after every V6.1 type.
        v.visit::<Treatment>();
        v.visit::<EmphasisSize>();
        v.visit::<ZoomScale>();
        v.visit::<ZoomMotion>();
        v.visit::<EmojiPlace>();
        v.visit::<IconId>();
        v.visit::<EmojiId>();
        v.visit::<VoiceMode>();
        v.visit::<Enhance>();
        // V6.3: the Assembly (assembly.rs), after every V6.2 type.
        v.visit::<SourceSpan>();
        v.visit::<PartRole>();
        v.visit::<Part>();
        v.visit::<Assembly>();
        v.visit::<AssemblyPos>();
        v.visit::<OpfsPath>();
        v.visit::<PartFile>();
        v.visit::<crate::assembly::SourceMediaWire>();
        v.visit::<CutKey>();
        // V6.4: the Director (shorts.rs, D-569), after every V6.3 type.
        v.visit::<ShortId>();
        v.visit::<SentenceRange>();
        v.visit::<ShortStyle>();
        v.visit::<PartDraft>();
        v.visit::<ShortDraft>();
        v.visit::<ShortsPlan>();
        v.visit::<ShortSpec>();
        v.visit::<DropShortReason>();
        v.visit::<DroppedShort>();
        // V6.4 (P254, D-602): the body of `POST /shorts`, which `shortsRequestOf`
        // answers; defined in this crate (P251, TS §7), so generated here.
        v.visit::<ShortsSentence>();
        v.visit::<ShortsRequest>();
        // V6.5: the vision pass (vision.rs, frame_path.rs; v6.5implementation §6), after every V6.4 type.
        v.visit::<NormRect>();
        v.visit::<FaceBox>();
        v.visit::<FaceSample>();
        v.visit::<ShotKind>();
        v.visit::<FrameLayout>();
        v.visit::<Cover>();
        v.visit::<FaceZone>();
        v.visit::<FrameKey>();
        // V6.6b: the Look (look.rs, D-673), after every V6.5 type.
        v.visit::<Look>();
        // V6.6b: the closed sets of catalog 4's kinds (shapes.rs, D-661).
        v.visit::<NumberForm>();
        v.visit::<ShapeId>();
        v.visit::<TransitionId>();
        // V6.7: the sound (sound.rs, D-748), after every V6.6b type.
        v.visit::<Sound>();
        v.visit::<TrackRef>();
        v.visit::<MusicTrackId>();
        v.visit::<OwnTrackId>();
        v.visit::<SoundBed>();
        v.visit::<SpeechSignals>();
        v.visit::<MusicAnswer>();
        v.visit::<SuggestedBy>();
        v.visit::<MusicSuggestion>();
        v.visit::<CueSound>();
        v.visit::<Align>();
        v.visit::<SoundCue>();
        // V6.8: the B-roll (broll.rs, D-845), after every V6.7 type.
        v.visit::<Broll>();
        v.visit::<BrollAt>();
        v.visit::<AssetRef>();
        v.visit::<BrollFit>();
        v.visit::<PlacedBy>();
        v.visit::<BrollIdea>();
        // V6.9: the wish (wish.rs, D-920), after every V6.8 type.
        v.visit::<WishKind>();
        v.visit::<WishLength>();
        v.visit::<ShortsWish>();
    }

    struct Brands<'a>(&'a mut String, &'a Config);

    impl TypeVisitor for Brands<'_> {
        fn visit<T: TS + 'static + ?Sized>(&mut self) {
            let (name, base) = (T::name(self.1), T::inline(self.1));
            let docs = T::docs().unwrap_or_default();
            let _ = writeln!(
                self.0,
                "{docs}export type {name} = {base} & {{ readonly __unit: \"{name}\" }};"
            );
        }
    }

    struct Declarations<'a>(&'a mut String, &'a Config);

    impl TypeVisitor for Declarations<'_> {
        fn visit<T: TS + 'static + ?Sized>(&mut self) {
            let docs = T::docs().unwrap_or_default();
            let _ = writeln!(self.0, "\n{docs}export {}", T::decl(self.1));
        }
    }

    /// How a limit is written in TypeScript: a unit value carries its brand.
    trait Limit {
        fn ts(&self, cfg: &Config) -> String;
    }

    macro_rules! limit_impls {
        (units: $($unit:ty),+; plain: $($plain:ty),+) => {
            $(impl Limit for $unit {
                fn ts(&self, cfg: &Config) -> String {
                    format!("{} as {}", self.get(), <$unit>::name(cfg))
                }
            })+
            $(impl Limit for $plain {
                fn ts(&self, _: &Config) -> String {
                    self.to_string()
                }
            })+
        };
    }

    limit_impls!(units: DurMs, Bytes, Px, FpsMilli, ExportCount; plain: u32, i64, f32);

    macro_rules! limits {
        ($cfg:expr; $($name:ident),+ $(,)?) => {
            [$((stringify!($name), $name.ts($cfg))),+]
        };
    }

    fn limits(cfg: &Config) -> [(&'static str, String); 24] {
        limits![cfg;
            MAX_CLIP_DURATION, MAX_FILE_SIZE, MAX_LONG_SIDE, MAX_INPUT_FPS, INPUT_FPS_TOLERANCE,
            OUTPUT_FPS, CREATOR_WIDTH, CREATOR_HEIGHT, FREE_WIDTH, FREE_HEIGHT,
            FREE_EXPORTS_PER_MONTH, CREATOR_FAIR_USE_PER_MONTH, ENTITLEMENT_OFFLINE_TTL_SECS,
            MIN_DEVICE_MEMORY_GB, CAPABILITY_CHECK_BUDGET, DETECTOR_PRECISION_TARGET,
            PREVIEW_MAX_DRIFT, LOUDNESS_TOLERANCE_LU, ANALYTICS_RETENTION_DAYS, MIN_WORDS,
            MAX_RECENT_CLIPS, MAX_PARTS_PER_SHORT, MAX_SHORT_DURATION,
            PART_COPY_HANDLE,
        ]
    }

    /// The strings of a code enum, read from its TypeScript union.
    pub(super) fn codes<T: TS>(cfg: &Config) -> Vec<String> {
        let union = T::inline(cfg);
        let codes = union.split(" | ").map(|code| code.trim_matches('"'));
        codes.map(str::to_owned).collect()
    }

    fn code_array<T: TS>(out: &mut String, cfg: &Config, name: &str) {
        let _ = writeln!(out, "\nexport const {name} = [");
        for code in codes::<T>(cfg) {
            let _ = writeln!(out, "  \"{code}\",");
        }
        out.push_str("] as const;\n");
    }

    fn domain_ts() -> String {
        let cfg = Config::default();
        let mut out = String::from(HEADER);
        out.push('\n');
        branded(&mut Brands(&mut out, &cfg));
        declared(&mut Declarations(&mut out, &cfg));

        out.push_str("\nexport const LIMITS = {\n");
        for (name, value) in limits(&cfg) {
            let _ = writeln!(out, "  {name}: {value},");
        }
        out.push_str("} as const;\n");
        // The plan's wire format and catalog (v4implementation §12).
        let _ = writeln!(out, "\nexport const PLAN_FORMAT = {PLAN_FORMAT};");
        let _ = writeln!(out, "export const CATALOG_VERSION = {};", catalog_version());
        // V6.6b (P295, D-691): the catalog a build with `finished_look` asks for.
        let _ = writeln!(out, "export const CATALOG_LOOK = {};", catalog_look());

        code_array::<ErrorCode>(&mut out, &cfg, "ERROR_CODES");
        code_array::<RejectReason>(&mut out, &cfg, "REJECT_REASONS");
        code_array::<UnsupportedReason>(&mut out, &cfg, "UNSUPPORTED_REASONS");
        source_ts(&mut out, &cfg);
        shorts_ts(&mut out, &cfg);
        vision_ts(&mut out);
        wish::limits_ts(&mut out);
        without_trailing_spaces(&out)
    }

    /// V6.1's limits and codes (source.rs), apart from `LIMITS` and the V5
    /// code lists so those stay exactly as they were.
    fn source_ts(out: &mut String, cfg: &Config) {
        out.push_str("\nexport const SOURCE_LIMITS = {\n");
        let lines = [
            ("MAX_SOURCE_DURATION", MAX_SOURCE_DURATION.ts(cfg)),
            ("MAX_INPUT_LONG_SIDE", MAX_INPUT_LONG_SIDE.ts(cfg)),
            ("MAX_FILE_SIZE_HIGH_RES", MAX_FILE_SIZE_HIGH_RES.ts(cfg)),
            ("CLOUD_WINDOW_S", CLOUD_WINDOW_S.ts(cfg)),
            ("CLOUD_OVERLAP_S", CLOUD_OVERLAP_S.ts(cfg)),
            ("MAX_SOURCE_WINDOWS", MAX_SOURCE_WINDOWS.ts(cfg)),
            ("MAX_LINK_SOURCE_DURATION", MAX_LINK_SOURCE_DURATION.ts(cfg)),
            ("MAX_LINK_SOURCE_WINDOWS", MAX_LINK_SOURCE_WINDOWS.ts(cfg)),
        ];
        for (name, value) in lines {
            let _ = writeln!(out, "  {name}: {value},");
        }
        out.push_str("} as const;\n");
        code_array::<SourceReject>(out, cfg, "SOURCE_REJECT_REASONS");
        code_array::<SourceErrorCode>(out, cfg, "SOURCE_ERROR_CODES");
    }

    /// V6.5's limits (vision.rs; v6.5implementation §6), after V6.4's, so every
    /// earlier block stays exactly as it was. Plain counts, no unit.
    fn vision_ts(out: &mut String) {
        out.push_str(
            "
export const VISION_LIMITS = {
",
        );
        let lines = [
            ("MAX_FRAME_KEYS", MAX_FRAME_KEYS),
            ("MAX_FACE_SAMPLES", MAX_FACE_SAMPLES),
            ("MAX_FACES_PER_SAMPLE", MAX_FACES_PER_SAMPLE),
            ("LUMA_BINS", LUMA_BINS),
            ("CELL_COLS", CELL_COLS),
            ("CELL_ROWS", CELL_ROWS),
            ("CELL_MAP_BYTES", CELL_MAP_BYTES),
        ];
        for (name, value) in lines {
            let _ = writeln!(out, "  {name}: {value},");
        }
        out.push_str(
            "} as const;
",
        );
    }

    /// V6.4's limits and format (shorts.rs, D-569), after V6.1's, so
    /// `LIMITS` and `SOURCE_LIMITS` stay exactly as they were.
    fn shorts_ts(out: &mut String, cfg: &Config) {
        out.push_str("\nexport const SHORTS_LIMITS = {\n");
        let lines = [
            ("MIN_SHORTS_PER_SOURCE", MIN_SHORTS_PER_SOURCE.ts(cfg)),
            ("MAX_SHORTS_PER_SOURCE", MAX_SHORTS_PER_SOURCE.ts(cfg)),
            ("MIN_SHORT_DURATION", MIN_SHORT_DURATION.ts(cfg)),
            ("MAX_DIRECTOR_PARTS", MAX_DIRECTOR_PARTS.ts(cfg)),
            ("MIN_WORDS_PER_SHORT", MIN_WORDS_PER_SHORT.ts(cfg)),
            ("SHORT_SHARE_MAX_PERMILLE", SHORT_SHARE_MAX_PERMILLE.ts(cfg)),
            (
                "SHORT_WORDS_JACCARD_MAX_PERMILLE",
                SHORT_WORDS_JACCARD_MAX_PERMILLE.ts(cfg),
            ),
            ("PART_LEAD", PART_LEAD.ts(cfg)),
            ("PART_TAIL", PART_TAIL.ts(cfg)),
            (
                "FREE_LONG_VIDEOS_PER_MONTH",
                FREE_LONG_VIDEOS_PER_MONTH.ts(cfg),
            ),
            ("SHORTS_BODY_LIMIT", SHORTS_BODY_LIMIT.ts(cfg)),
            ("POSTER_WIDTH", POSTER_WIDTH.ts(cfg)),
        ];
        for (name, value) in lines {
            let _ = writeln!(out, "  {name}: {value},");
        }
        out.push_str("} as const;\n");
        let _ = writeln!(out, "\nexport const SHORTS_FORMAT = {SHORTS_FORMAT};");
    }

    #[test]
    fn typescript_declares_the_director_after_v6_3() {
        let ts = domain_ts();
        for name in [
            "ShortId",
            "SentenceRange",
            "ShortStyle",
            "PartDraft",
            "ShortDraft",
            "ShortsPlan",
            "ShortSpec",
            "DropShortReason",
            "DroppedShort",
        ] {
            assert_eq!(
                ts.matches(&format!("\nexport type {name} = ")).count(),
                1,
                "{name}"
            );
        }
        let v63_end = ts.find("\nexport type CutKey = ").unwrap();
        assert!(ts.find("\nexport type ShortId = ").unwrap() > v63_end);
        // A plain number: no brand (D-569).
        assert!(ts.contains("\nexport type ShortId = number;\n"));
        assert!(ts.contains("\n  MIN_SHORT_DURATION: 15000 as DurMs,\n"));
        assert!(ts.contains("\n  MAX_DIRECTOR_PARTS: 4,\n"));
        assert!(ts.contains("\n  SHORTS_BODY_LIMIT: 262144 as Bytes,\n"));
        assert!(ts.contains("\n  POSTER_WIDTH: 360 as Px,\n"));
        assert!(ts.contains("\nexport const SHORTS_FORMAT = 1;\n"));
        let shorts = ts.split("export const SHORTS_LIMITS = {\n").nth(1).unwrap();
        assert_eq!(
            shorts.split("} as const;").next().unwrap().lines().count(),
            12
        );
    }

    #[test]
    fn typescript_declares_the_long_path_after_v5() {
        let ts = domain_ts();
        for name in [
            "Entry",
            "RouteFlags",
            "VideoDetail",
            "SourceInfo",
            "Route",
            "SourceReject",
            "RouteReject",
            "SourceErrorCode",
        ] {
            assert_eq!(
                ts.matches(&format!("\nexport type {name} = ")).count(),
                1,
                "{name}"
            );
        }
        let v5_end = ts.find("\nexport type FailureStage = ").unwrap();
        assert!(ts.find("\nexport type Entry = ").unwrap() > v5_end);
        assert!(ts.contains("\n  MAX_SOURCE_DURATION: 5400000 as DurMs,\n"));
        assert!(ts.contains("\n  CLOUD_OVERLAP_S: 10,\n"));
        assert!(ts.contains("\n  MAX_SOURCE_WINDOWS: 69,\n"));
        assert!(ts.contains("\n  MAX_LINK_SOURCE_DURATION: 5400000 as DurMs,\n"));
        assert!(ts.contains("\n  MAX_LINK_SOURCE_WINDOWS: 69,\n"));
        assert!(
            ts.contains("export const SOURCE_REJECT_REASONS = [\n  \"REJECT_HDR\",\n] as const;")
        );
        assert!(ts.contains(
            "export const SOURCE_ERROR_CODES = [\n  \"E_SOURCE_READ\",\n  \"E_SOURCE_AUDIO\",\n  \"E_SHORTS_QUOTA\",\n  \"E_SOURCE_PART_COPY\",\n] as const;"
        ));
        assert!(ts.contains("export type RouteReject = RejectReason | SourceReject;"));
    }

    /// `CATALOG_VERSION` of `offcut-plan`, read from its one home,
    /// `catalog.rs`. This crate may not depend on the plan crate (TS §7), so
    /// the generator reads the constant's line; a test fails if it moves.
    fn catalog_version() -> u32 {
        include_str!("../../offcut-plan/src/catalog.rs")
            .lines()
            .find_map(|line| {
                let value = line.strip_prefix("pub const CATALOG_VERSION: u32 = ")?;
                value.strip_suffix(';')?.parse().ok()
            })
            .expect("offcut-plan/src/catalog.rs declares `pub const CATALOG_VERSION: u32 = <n>;`")
    }

    /// V6.6b (D-663): `CATALOG_LOOK` of `offcut-plan`, read from its one home,
    /// `catalog_look.rs`, as `catalog_version` reads its constant.
    fn catalog_look() -> u32 {
        include_str!("../../offcut-plan/src/catalog_look.rs")
            .lines()
            .find_map(|line| {
                let value = line.strip_prefix("pub const CATALOG_LOOK: u32 = ")?;
                value.strip_suffix(';')?.parse().ok()
            })
            .expect("offcut-plan/src/catalog_look.rs declares `pub const CATALOG_LOOK: u32 = <n>;`")
    }

    /// `ts-rs` leaves a space at the end of some lines of a documented type.
    fn without_trailing_spaces(text: &str) -> String {
        let lines: Vec<&str> = text.lines().map(str::trim_end).collect();
        lines.join("\n") + "\n"
    }

    #[test]
    #[ignore = "writes the file named by OFFCUT_GEN_OUT; run by scripts/gen-types.sh"]
    fn write_typescript() {
        let out = std::env::var("OFFCUT_GEN_OUT").expect("set OFFCUT_GEN_OUT to the output path");
        // A relative path is resolved against the workspace root, not the crate folder.
        let path = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../..")
            .join(out);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, domain_ts()).unwrap();
    }

    /// The names declared with `pub struct` or `pub enum` in a source file.
    fn declared_names(source: &str) -> Vec<&str> {
        let code = source.split("#[cfg(test)]").next().unwrap();
        let after = |line: &'static str| code.split(line).skip(1);
        let names = after("\npub struct ").chain(after("\npub enum "));
        names
            .map(|rest| rest.split(|c: char| !c.is_alphanumeric()).next().unwrap())
            .collect()
    }

    #[test]
    fn typescript_declares_every_type_and_limit_once() {
        let ts = domain_ts();
        assert_eq!(ts, domain_ts(), "the output must not change between runs");
        assert!(ts.ends_with('\n') && !ts.contains('\r') && !ts.contains("bigint"));

        let sources = [
            include_str!("units.rs"),
            include_str!("timemap.rs"),
            include_str!("plan.rs"),
            include_str!("ids.rs"),
            include_str!("media.rs"),
            include_str!("transcript.rs"),
            include_str!("events.rs"),
            include_str!("prosody.rs"),
            include_str!("edit.rs"),
            include_str!("profile.rs"),
            include_str!("summary.rs"),
            include_str!("stage.rs"),
            include_str!("error.rs"),
        ];
        let names: Vec<&str> = sources.iter().flat_map(|s| declared_names(s)).collect();
        assert_eq!(names.len(), 83);
        // Not serialized, so not generated: the binding returns a `SrcPos` as
        // a plain object, and a `SilenceProfile` stays in the workers
        // (v4implementation §6.2).
        const NOT_GENERATED: [&str; 2] = ["SrcPos", "SilenceProfile"];
        for name in NOT_GENERATED {
            assert!(names.contains(&name), "{name}");
            assert!(
                !ts.contains(&format!("export type {name} ")),
                "{name} is generated"
            );
        }
        for name in names
            .into_iter()
            .filter(|name| !NOT_GENERATED.contains(name))
        {
            let declarations = ts.matches(&format!("\nexport type {name} = ")).count();
            assert_eq!(declarations, 1, "{name} is declared {declarations} times");
        }
        assert_eq!(ts.matches("readonly __unit: ").count(), 26);
        assert!(ts.contains("\nexport const PLAN_FORMAT = 1;\n"));
        // V6.2 (D-448): the catalog of the five new kinds.
        assert!(ts.contains("\nexport const CATALOG_VERSION = 2;\n"));
        // V6.6b (D-663): catalog 4, beside it.
        assert!(ts.contains("\nexport const CATALOG_LOOK = 4;\n"));

        let limit_names: Vec<&str> = include_str!("limits.rs")
            .split("\npub const ")
            .skip(1)
            .map(|rest| rest.split(':').next().unwrap())
            .collect();
        assert_eq!(limit_names.len(), 24);
        for name in limit_names {
            assert_eq!(ts.matches(&format!("\n  {name}: ")).count(), 1, "{name}");
        }
        assert!(ts.contains("\n  MAX_CLIP_DURATION: 90000 as DurMs,\n"));
        assert!(ts.contains("\n  OUTPUT_FPS: 30,\n"));
        assert!(ts.contains("\n  DETECTOR_PRECISION_TARGET: 0.9,\n"));

        let entries = |array: &str| {
            let body = ts
                .split(&format!("export const {array} = [\n"))
                .nth(1)
                .unwrap();
            body.split("] as const;").next().unwrap().lines().count()
        };
        assert_eq!(entries("ERROR_CODES"), 29);
        assert_eq!(entries("REJECT_REASONS"), 14);
        assert_eq!(entries("UNSUPPORTED_REASONS"), 11);
    }
}

//! What one frame draws, as a list any backend can read (TS §19.2, D-29,
//! D-130). Every length is in pixels of the output canvas. The order of the
//! variants of `DrawCmd` is part of the display-list snapshots: a new one is
//! appended.

use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Rect {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}

/// Straight alpha.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct Rgba {
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub a: u8,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub enum PathEl {
    MoveTo(f32, f32),
    LineTo(f32, f32),
    QuadTo(f32, f32, f32, f32),
    CurveTo(f32, f32, f32, f32, f32, f32),
    Close,
}

/// A glyph of a run. `x` and `y` are the glyph's origin on the baseline, in
/// the run's own space: the run's `transform` puts them on the canvas.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct PositionedGlyph {
    pub id: u32,
    pub x: f32,
    pub y: f32,
}

/// The outline of a glyph run. `width` is the whole width of the stroke, half
/// of it on each side of the glyph's edge.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Stroke {
    pub width: f32,
    pub color: Rgba,
}

/// `a b c d e f`, column-major 2x3: a point `(x, y)` goes to
/// `(a*x + c*y + e, b*x + d*y + f)`.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Affine {
    pub m: [f32; 6],
}

/// A face of the `FontSet` a list is drawn with: its index there (D-132).
/// Keys 0 to 3 are V2's fonts in V2's order; a new face takes the next key.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize)]
pub struct FontKey(pub u16);

/// A part of the source frame, in source display pixels: of the frame as it
/// is shown, after its rotation.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct CropRect {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}

/// Which video a `Video` command draws. V4 has one (D-130).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub enum VideoSlot {
    Main,
}

/// An image the renderer holds. No V4 list names one (D-163).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize)]
pub struct ImageKey(pub u16);

/// The Canvas2D seam: a backend that cannot draw glyphs by id draws `text`.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct DisplayList {
    pub cmds: Vec<DrawCmd>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub enum DrawCmd {
    FillRect {
        rect: Rect,
        radius: f32,
        color: Rgba,
    },
    FillPath {
        path: Vec<PathEl>,
        color: Rgba,
    },
    /// Stroked first, then filled over the stroke (D-68): the half of the
    /// stroke that lies outside each glyph is what shows. `text` is kept for
    /// the Canvas2D seam.
    GlyphRun {
        font: FontKey,
        size: f32,
        glyphs: Vec<PositionedGlyph>,
        fill: Rgba,
        stroke: Option<Stroke>,
        transform: Affine,
        text: String,
    },
    PushLayer {
        opacity: f32,
        clip: Option<Rect>,
    },
    PopLayer,
    /// The part `src` of a video, drawn into `dst`. `dst` is in output pixels
    /// already: scaling a list leaves it alone. `mask` (V6.6) clips it to a
    /// shape.
    Video {
        slot: VideoSlot,
        src: CropRect,
        dst: Rect,
        opacity: f32,
        mask: Option<Vec<PathEl>>,
    },
    Image {
        image: ImageKey,
        rect: Rect,
        opacity: f32,
    },
    /// V6.5 (D-638): what fills the canvas behind the videos of a shot shown
    /// whole or split. With `blur`, the part `src` of the main video's frame,
    /// soft and dimmed (D-639); without it, or where the device cannot make
    /// that pass, the colour `plain`. It is a list's first command, before
    /// its videos.
    Backdrop {
        src: CropRect,
        blur: bool,
        plain: Rgba,
    },
    /// V6.6b (v6.6bimplementation D-661, DC-30; drawn from P302): frosted glass
    /// behind a card: the picture under the rounded rectangle `rect`, soft,
    /// at `opacity`, darkened by `dim`; where the device cannot make that
    /// pass, the colour `plain`. No list holds one until the cards do, and a
    /// list with one never takes the renderer's first path.
    Frost {
        rect: Rect,
        radius: f32,
        opacity: f32,
        dim: f32,
        plain: Rgba,
    },
}

impl Rgba {
    /// (P288a) A colour measured from the source, not a style: the paint
    /// over a speaker's window in a Split's screen, opaque.
    pub const fn opaque([r, g, b]: [u8; 3]) -> Rgba {
        Rgba { r, g, b, a: 255 }
    }

    /// The same colour at the opacity `a` (V6.2: Glow's strokes, D-479).
    pub const fn with_alpha(self, a: u8) -> Rgba {
        Rgba { a, ..self }
    }
}

impl Affine {
    pub const IDENTITY: Affine = Affine {
        m: [1.0, 0.0, 0.0, 1.0, 0.0, 0.0],
    };

    /// A uniform scale by `k`, then a move by `(x, y)`.
    pub fn scale_then_translate(k: f32, x: f32, y: f32) -> Affine {
        Affine {
            m: [k, 0.0, 0.0, k, x, y],
        }
    }

    pub fn apply(&self, x: f32, y: f32) -> (f32, f32) {
        let [a, b, c, d, e, f] = self.m;
        (a * x + c * y + e, b * x + d * y + f)
    }
}

impl Rect {
    fn scaled(self, k: f32) -> Rect {
        Rect {
            x: self.x * k,
            y: self.y * k,
            w: self.w * k,
            h: self.h * k,
        }
    }
}

impl Rect {
    fn shifted(self, dx: f32, dy: f32) -> Rect {
        Rect {
            x: self.x + dx,
            y: self.y + dy,
            ..self
        }
    }
}

impl PathEl {
    fn shifted(self, dx: f32, dy: f32) -> PathEl {
        match self {
            PathEl::MoveTo(x, y) => PathEl::MoveTo(x + dx, y + dy),
            PathEl::LineTo(x, y) => PathEl::LineTo(x + dx, y + dy),
            PathEl::QuadTo(a, b, x, y) => PathEl::QuadTo(a + dx, b + dy, x + dx, y + dy),
            PathEl::CurveTo(a, b, c, d, x, y) => {
                PathEl::CurveTo(a + dx, b + dy, c + dx, d + dy, x + dx, y + dy)
            }
            PathEl::Close => PathEl::Close,
        }
    }
}

impl DrawCmd {
    /// V6.5 (D-637): the command moved by `(dx, dy)`, in the units it is in:
    /// how a text goes to the free band of a Fit or a Split frame. A `Video`
    /// and a `Backdrop` are placed when the list is made and stay.
    pub fn shift(&mut self, dx: f32, dy: f32) {
        match self {
            DrawCmd::FillRect { rect, .. } | DrawCmd::Image { rect, .. } => {
                *rect = rect.shifted(dx, dy);
            }
            DrawCmd::FillPath { path, .. } => {
                for el in path {
                    *el = el.shifted(dx, dy);
                }
            }
            DrawCmd::GlyphRun { transform, .. } => {
                let [a, b, c, d, e, f] = transform.m;
                transform.m = [a, b, c, d, e + dx, f + dy];
            }
            DrawCmd::PushLayer { clip, .. } => {
                *clip = clip.map(|rect| rect.shifted(dx, dy));
            }
            DrawCmd::PopLayer | DrawCmd::Video { .. } | DrawCmd::Backdrop { .. } => {}
            // V6.6b (D-661): a frost moves as the rectangle it is.
            DrawCmd::Frost { rect, .. } => {
                *rect = rect.shifted(dx, dy);
            }
        }
    }
}

impl PathEl {
    fn scaled(self, k: f32) -> PathEl {
        match self {
            PathEl::MoveTo(x, y) => PathEl::MoveTo(x * k, y * k),
            PathEl::LineTo(x, y) => PathEl::LineTo(x * k, y * k),
            PathEl::QuadTo(a, b, x, y) => PathEl::QuadTo(a * k, b * k, x * k, y * k),
            PathEl::CurveTo(a, b, c, d, x, y) => {
                PathEl::CurveTo(a * k, b * k, c * k, d * k, x * k, y * k)
            }
            PathEl::Close => PathEl::Close,
        }
    }
}

impl DrawCmd {
    /// The command on a canvas `k` times the size: every length is multiplied,
    /// the translation of a transform too. An opacity, and the scale and
    /// rotation of a transform, are not lengths and stay. A `Video` command
    /// is in output pixels already and stays as it is. Public (V6.2, P205)
    /// so that a test can compose a list as `Scene::frame_at` does.
    pub fn scale(&mut self, k: f32) {
        match self {
            DrawCmd::FillRect { rect, radius, .. } => {
                *rect = rect.scaled(k);
                *radius *= k;
            }
            DrawCmd::FillPath { path, .. } => {
                for el in path {
                    *el = el.scaled(k);
                }
            }
            DrawCmd::GlyphRun {
                size,
                glyphs,
                stroke,
                transform,
                ..
            } => {
                *size *= k;
                for glyph in glyphs {
                    glyph.x *= k;
                    glyph.y *= k;
                }
                if let Some(stroke) = stroke {
                    stroke.width *= k;
                }
                let [a, b, c, d, e, f] = transform.m;
                transform.m = [a, b, c, d, e * k, f * k];
            }
            DrawCmd::PushLayer { clip, .. } => {
                *clip = clip.map(|rect| rect.scaled(k));
            }
            DrawCmd::PopLayer => {}
            // Placed on the output canvas when the list is made (D-130).
            DrawCmd::Video { .. } => {}
            // V6.5 (D-638): the fill covers the canvas at any scale, and its
            // `src` is in source pixels.
            DrawCmd::Backdrop { .. } => {}
            DrawCmd::Image { rect, .. } => {
                *rect = rect.scaled(k);
            }
            // V6.6b (D-661): a frost's rectangle and radius are lengths, as `FillRect`'s.
            DrawCmd::Frost { rect, radius, .. } => {
                *rect = rect.scaled(k);
                *radius *= k;
            }
        }
    }
}

// A frost (v6.6bimplementation D-680, DC-30): the blurred picture of the
// list's video, as `blur.wgsl` made it, shown inside a rounded rectangle of
// the target at an opacity, darkened. One draw a frost, in the frame's own
// pass, blended over the video; the blur itself is made once a frame.
//
// No colour is converted: every texture holds sRGB-encoded values, as the
// frame and the target do. What is written is premultiplied by its alpha.

struct Glass {
    // The frost's rectangle on the target, in pixels: its centre and half
    // its size.
    centre: vec2<f32>,
    half: vec2<f32>,
    // The video's rectangle on the target, in pixels: its top-left corner,
    // and one over its size.
    video: vec4<f32>,
    // The corners' radius, in pixels.
    radius: f32,
    // How much of the frost is shown: 0 none, 1 all of it.
    opacity: f32,
    // How much darker it is than the blurred picture: 0 leaves it.
    dim: f32,
    unused: f32,
}

@group(0) @binding(0) var blurred: texture_2d<f32>;
@group(0) @binding(1) var smooth_sampler: sampler;
@group(0) @binding(2) var<uniform> glass: Glass;

// One triangle with corners at (-1,-1), (3,-1) and (-1,3), as video.wgsl's.
// The scissor of the draw keeps it to the frost's own pixels.
@vertex
fn whole_target(@builtin(vertex_index) index: u32) -> @builtin(position) vec4<f32> {
    let x = f32(i32(index & 1u) * 4 - 1);
    let y = f32(i32(index >> 1u) * 4 - 1);
    return vec4<f32>(x, y, 0.0, 1.0);
}

// `at` is the pixel's centre, in pixels of the target.
@fragment
fn frost(@builtin(position) at: vec4<f32>) -> @location(0) vec4<f32> {
    let p = at.xy;
    // How far the pixel's centre is outside the rounded rectangle: below
    // zero inside it. The edge is one pixel soft.
    let q = abs(p - glass.centre) - glass.half + vec2<f32>(glass.radius);
    let outside = length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - glass.radius;
    let cover = clamp(0.5 - outside, 0.0, 1.0);
    // The blurred picture holds the video's part over the whole of itself:
    // where the pixel lies in the video's rectangle is where it is read.
    // Around the video the target is black, and so is the frost.
    let uv = (p - glass.video.xy) * glass.video.zw;
    let on = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    let picture = textureSample(blurred, smooth_sampler, uv).rgb;
    let colour = picture * on * (1.0 - glass.dim);
    let alpha = cover * glass.opacity;
    return vec4<f32>(colour * alpha, alpha);
}

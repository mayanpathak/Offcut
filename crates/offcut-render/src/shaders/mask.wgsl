// A masked video (v6.6bimplementation D-683, DC-33): the source frame,
// turned, cropped and placed in its rectangle as video.wgsl's `video` places
// it, shown only where the mask covers the target. One draw in the frame's
// own pass, blended over the fill.
//
// No colour is converted: the frame and the target hold sRGB-encoded values.
// What is written is premultiplied by its alpha.

// As video.wgsl's `Placement`: video_pass.rs works the numbers out.
struct Placement {
    m: vec4<f32>,
    t: vec4<f32>,
    dst: vec4<f32>,
}

@group(0) @binding(0) var frame: texture_2d<f32>;
@group(0) @binding(1) var smooth_sampler: sampler;
@group(0) @binding(2) var<uniform> placement: Placement;
// As large as the target: the shape Vello drew, its cover in the alpha.
@group(0) @binding(3) var mask: texture_2d<f32>;

struct Corner {
    @builtin(position) position: vec4<f32>,
    // 0,0 is the top-left corner of the target and 1,1 its bottom-right.
    @location(0) uv: vec2<f32>,
}

// One triangle with corners at (-1,-1), (3,-1) and (-1,3), as video.wgsl's.
@vertex
fn whole_target(@builtin(vertex_index) index: u32) -> Corner {
    let x = f32(i32(index & 1u) * 4 - 1);
    let y = f32(i32(index >> 1u) * 4 - 1);
    var corner: Corner;
    corner.position = vec4<f32>(x, y, 0.0, 1.0);
    corner.uv = vec2<f32>(x * 0.5 + 0.5, 0.5 - y * 0.5);
    return corner;
}

// Outside the rectangle nothing is drawn, and inside it as much as the mask
// covers the pixel. The mask is read at the pixel itself: it is as large as
// the target, so no filter stands between the shape and the frame.
@fragment
fn video_masked(corner: Corner) -> @location(0) vec4<f32> {
    let local = (corner.uv - placement.dst.xy) * placement.dst.zw;
    let uv = vec2<f32>(
        placement.m.x * local.x + placement.m.z * local.y + placement.t.x,
        placement.m.y * local.x + placement.m.w * local.y + placement.t.y,
    );
    let sampled = textureSample(frame, smooth_sampler, uv).rgb;
    let inside = all(local >= vec2<f32>(0.0)) && all(local <= vec2<f32>(1.0));
    let cover = textureLoad(mask, vec2<i32>(corner.position.xy), 0).a;
    let alpha = select(0.0, cover, inside);
    return vec4<f32>(sampled * alpha, alpha);
}

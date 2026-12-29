// V6.11 (v6.11implementation D-1196, P598): the overlay with its letters
// hidden where a cutout says "person", inside a box; outside the box it is
// the overlay, value for value.
//
// The overlay holds straight alpha (video.wgsl's `over` multiplies it), so
// only the alpha becomes less: the colour of a half hidden edge stays its own.

// As video.wgsl's `Placement`: where a point of the target lies in the
// picture, and so in its cutout. `within`: left, top, right, bottom, in the
// target's pixels.
struct Hidden {
    m: vec4<f32>,
    t: vec4<f32>,
    dst: vec4<f32>,
    within: vec4<f32>,
}

@group(0) @binding(0) var cutout: texture_2d<f32>;
@group(0) @binding(1) var smooth_sampler: sampler;
@group(0) @binding(2) var<uniform> hidden: Hidden;
// As large as the target.
@group(0) @binding(3) var overlay: texture_2d<f32>;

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

@fragment
fn hidden_overlay(corner: Corner) -> @location(0) vec4<f32> {
    let local = (corner.uv - hidden.dst.xy) * hidden.dst.zw;
    let uv = vec2<f32>(
        hidden.m.x * local.x + hidden.m.z * local.y + hidden.t.x,
        hidden.m.y * local.x + hidden.m.w * local.y + hidden.t.y,
    );
    // Sampled at every point, so that the sample stays in uniform control flow.
    let person = textureSample(cutout, smooth_sampler, uv).r;
    let pixel = textureLoad(overlay, vec2<i32>(corner.position.xy), 0);
    let at = corner.position.xy;
    let inside = all(local >= vec2<f32>(0.0)) && all(local <= vec2<f32>(1.0))
        && all(at >= hidden.within.xy) && all(at <= hidden.within.zw);
    return vec4<f32>(pixel.rgb, pixel.a * (1.0 - select(0.0, person, inside)));
}

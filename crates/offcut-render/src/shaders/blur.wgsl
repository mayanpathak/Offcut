// The blur of TS §47.4 (v6.5implementation D-639): a dual-filter blur at
// reduced resolution. A picture a quarter of the canvas is halved a few
// times, each step reading five points of the level above, then doubled back,
// each step reading eight points of the level below; the quarter-size result
// is drawn over the whole target, dimmed. Every read is one bilinear sample:
// no pass loops over a wide window.
//
// No colour is converted: every texture holds sRGB-encoded values, as the
// frame and the target do.

struct Params {
    // One texel of the texture that is read, as a share of it.
    texel: vec2<f32>,
    // How much darker the fill is than the blurred picture: 0 leaves it.
    dim: f32,
    unused: f32,
}

@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var smooth_sampler: sampler;
@group(0) @binding(2) var<uniform> params: Params;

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

fn read(uv: vec2<f32>) -> vec3<f32> {
    return textureSample(source, smooth_sampler, uv).rgb;
}

// To half the size: the point itself, weighted four, and the four points one
// texel away on the diagonals.
@fragment
fn down(corner: Corner) -> @location(0) vec4<f32> {
    let o = params.texel;
    var sum = read(corner.uv) * 4.0;
    sum += read(corner.uv + vec2<f32>(-o.x, -o.y));
    sum += read(corner.uv + vec2<f32>(o.x, -o.y));
    sum += read(corner.uv + vec2<f32>(-o.x, o.y));
    sum += read(corner.uv + vec2<f32>(o.x, o.y));
    return vec4<f32>(sum / 8.0, 1.0);
}

// To twice the size: four points one texel away along the axes, and four
// half a texel away on the diagonals, weighted two.
@fragment
fn up(corner: Corner) -> @location(0) vec4<f32> {
    let o = params.texel;
    let h = params.texel * 0.5;
    var sum = read(corner.uv + vec2<f32>(-o.x, 0.0));
    sum += read(corner.uv + vec2<f32>(o.x, 0.0));
    sum += read(corner.uv + vec2<f32>(0.0, -o.y));
    sum += read(corner.uv + vec2<f32>(0.0, o.y));
    sum += read(corner.uv + vec2<f32>(-h.x, -h.y)) * 2.0;
    sum += read(corner.uv + vec2<f32>(h.x, -h.y)) * 2.0;
    sum += read(corner.uv + vec2<f32>(-h.x, h.y)) * 2.0;
    sum += read(corner.uv + vec2<f32>(h.x, h.y)) * 2.0;
    return vec4<f32>(sum / 12.0, 1.0);
}

// The blurred picture over the whole target, dimmed.
@fragment
fn fill(corner: Corner) -> @location(0) vec4<f32> {
    return vec4<f32>(read(corner.uv) * (1.0 - params.dim), 1.0);
}

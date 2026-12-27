// V6.11 (D-1185, §7.3; P574): the shaders of the new background, for
// `compositor.ts`. Each draws one triangle over its whole picture. All sums are
// in linear light (a value of 0 to 1 to the power 2.2, as the approved script).

import { POWER } from "./look-numbers";

/** One triangle that covers the picture; `at.xy` in the fragment is the middle of its pixel. */
const VERTEX = /* wgsl */ `
@vertex fn all(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0.0, 1.0);
}
fn linear(c: vec3f) -> vec3f { return pow(max(c, vec3f(0.0)), vec3f(${String(POWER)})); }
fn shown(c: vec3f) -> vec3f { return pow(clamp(c, vec3f(0.0), vec3f(1.0)), vec3f(${String(1 / POWER)})); }
`;

/**
 * A picture read at a place between its pixels: scaled up with a cubic filter (the script's: a = -0.75), down with the
 * average of what one pixel of the result covers. `at`: from the corner of `source`; `step`: its pixels for one pixel here.
 */
const SCALED = /* wgsl */ `
fn cubic(t: f32) -> vec4f {
  let a = -0.75;
  let u = 1.0 - t;
  let far = vec2f(1.0 + t, 1.0 + u);
  let near = vec2f(t, u);
  let o = ((a * far - 5.0 * a) * far + 8.0 * a) * far - 4.0 * a;
  let n = ((a + 2.0) * near - (a + 3.0)) * near * near + 1.0;
  return vec4f(o.x, n.x, n.y, o.y);
}
fn scaled(source: texture_2d<f32>, at: vec2f, step: f32) -> vec4f {
  let last = vec2i(textureDimensions(source)) - 1;
  var sum = vec4f(0.0);
  if (step <= 1.0) {
    let low = floor(at - 0.5);
    let t = at - 0.5 - low;
    let x = cubic(t.x);
    let y = cubic(t.y);
    for (var j = 0; j < 4; j++) {
      var row = vec4f(0.0);
      for (var i = 0; i < 4; i++) {
        row += x[i] * textureLoad(source, clamp(vec2i(low) + vec2i(i - 1, j - 1), vec2i(0), last), 0);
      }
      sum += y[j] * row;
    }
    return sum;
  }
  let low = at - step / 2.0;
  let high = at + step / 2.0;
  for (var j = i32(floor(low.y)); f32(j) < high.y; j++) {
    let y = min(high.y, f32(j) + 1.0) - max(low.y, f32(j));
    for (var i = i32(floor(low.x)); f32(i) < high.x; i++) {
      let x = min(high.x, f32(i) + 1.0) - max(low.x, f32(i));
      sum += x * y * textureLoad(source, clamp(vec2i(i, j), vec2i(0), last), 0);
    }
  }
  return sum / (step * step);
}
`;

/** The wall, filled: still as its file has it, not in linear light, as the script does it. */
export const FILL = /* wgsl */ `${VERTEX}${SCALED}
struct Under { corner: vec2f, step: f32, unused: f32 }
@group(0) @binding(0) var wall: texture_2d<f32>;
@group(0) @binding(1) var<uniform> under: Under;
@fragment fn main(@builtin(position) at: vec4f) -> @location(0) vec4f {
  return vec4f(clamp(scaled(wall, under.corner + at.xy * under.step, under.step).rgb, vec3f(0.0), vec3f(1.0)), 1.0);
}
`;

/** A blur along `along`, of `sigma` pixels, over the channels in `only`; the others pass. `toLinear`: the result in linear light. */
export const BLUR = /* wgsl */ `${VERTEX}
struct Blur { along: vec2i, sigma: f32, toLinear: f32, only: vec4f }
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var<uniform> b: Blur;
@fragment fn main(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let last = vec2i(textureDimensions(source)) - 1;
  let here = vec2i(at.xy);
  let far = i32(ceil(b.sigma * 3.0));
  var sum = vec4f(0.0);
  var all = 0.0;
  for (var i = -far; i <= far; i++) {
    let weight = exp(-f32(i * i) / (2.0 * b.sigma * b.sigma));
    sum += weight * textureLoad(source, clamp(here + i * b.along, vec2i(0), last), 0);
    all += weight;
  }
  let out = mix(textureLoad(source, here, 0), sum / all, b.only);
  return select(out, vec4f(linear(out.rgb), out.a), b.toLinear > 0.5);
}
`;

/**
 * The person, cut out, in the recording's own pixels: colour times cutout, and the cutout. The cutout is the matte where
 * it is near the person, or what the clean-up found to be inside, whichever is more; both planes are scaled up smoothly,
 * each by itself (§6.3).
 */
export const CUT = /* wgsl */ `${VERTEX}
struct Cut { corner: vec2i, size: vec2f }
@group(0) @binding(0) var picture: texture_external;
@group(0) @binding(1) var matte: texture_external;
@group(0) @binding(2) var planes: texture_2d<f32>;
@group(0) @binding(3) var smooth_: sampler;
@group(0) @binding(4) var<uniform> cut: Cut;
@fragment fn main(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let here = vec2i(at.xy) + cut.corner;
  let share = (vec2f(here) + 0.5) / cut.size;
  let plane = textureSampleLevel(planes, smooth_, share, 0.0);
  let a = max(textureSampleBaseClampToEdge(matte, smooth_, share).r * plane.r, plane.g);
  return vec4f(linear(textureLoad(picture, here).rgb) * a, a);
}
`;

/** The short's picture: the wall, and the person who stands at the place. Outside the recording there is only wall. */
export const JOIN = /* wgsl */ `${VERTEX}${SCALED}
struct Join { corner: vec2f, step: f32, margin: f32, low: vec2f, high: vec2f }
@group(0) @binding(0) var person: texture_2d<f32>;
@group(0) @binding(1) var wall: texture_2d<f32>;
@group(0) @binding(2) var smooth_: sampler;
@group(0) @binding(3) var<uniform> join: Join;
@fragment fn main(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let room = textureSampleLevel(wall, smooth_, (at.xy + join.margin) / vec2f(textureDimensions(wall)), 0.0).rgb;
  let there = join.corner + at.xy * join.step;
  if (any(there < join.low) || any(there > join.high)) {
    return vec4f(shown(room), 1.0);
  }
  let cut = scaled(person, there, join.step);
  let a = clamp(cut.a, 0.0, 1.0);
  return vec4f(shown(max(cut.rgb, vec3f(0.0)) + (1.0 - a) * room), 1.0);
}
`;

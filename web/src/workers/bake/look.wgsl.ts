// V6.11 (D-1185, §7.3; P574, P575): the shaders of the new background, for
// `compositor.ts`. Each draws one triangle over its whole picture. All sums are
// in linear light (a value of 0 to 1 to the power 2.2, as the approved script).

import { EDGE, PERSON, POWER, SHADOW, WALL } from "./look-numbers";

/** One triangle that covers the picture; `at.xy` in the fragment is the middle of its pixel. */
const n = (value: number): string => (Number.isInteger(value) ? value.toFixed(1) : String(value));
const VERTEX = /* wgsl */ `
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0.0, 1.0);
}
fn linear(c: vec3f) -> vec3f { return pow(max(c, vec3f(0.0)), vec3f(${n(POWER)})); }
fn shown(c: vec3f) -> vec3f { return pow(clamp(c, vec3f(0.0), vec3f(1.0)), vec3f(${n(1 / POWER)})); }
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

/**
 * A picture at another size. Used for the wall, filled (still as its file has it, not in linear light, as the script does
 * it), and for what is blurred widely, at a quarter or an eighth. What lies outside `low` to `high` is nothing.
 */
export const RESIZE = /* wgsl */ `${VERTEX}${SCALED}
struct Under { corner: vec2f, step: f32, unused: f32, low: vec2f, high: vec2f }
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var<uniform> under: Under;
@fragment fn main(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let there = under.corner + at.xy * under.step;
  let color = clamp(scaled(source, there, under.step), vec4f(0.0), vec4f(1.0));
  return select(color, vec4f(0.0), any(there < under.low) || any(there > under.high));
}
`;

/** A blur along `along` over the channels in `only`; the others pass. `sigma`: of a bell; or, over 0, `box`: the width of a plain average. */
export const BLUR = /* wgsl */ `${VERTEX}
struct Blur { along: vec2i, sigma: f32, box: f32, only: vec4f }
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var<uniform> b: Blur;
@fragment fn main(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let last = vec2i(textureDimensions(source)) - 1;
  let here = vec2i(at.xy);
  let isBox = b.box > 0.0;
  let far = i32(ceil(select(b.sigma * 3.0, b.box / 2.0, isBox)));
  var sum = vec4f(0.0);
  var whole = 0.0;
  for (var i = -far; i <= far; i++) {
    let weight = select(exp(-f32(i * i) / (2.0 * b.sigma * b.sigma)), clamp(b.box / 2.0 + 0.5 - f32(abs(i)), 0.0, 1.0), isBox);
    sum += weight * textureLoad(source, clamp(here + i * b.along, vec2i(0), last), 0);
    whole += weight;
  }
  return mix(textureLoad(source, here, 0), sum / whole, b.only);
}
`;

/** The filled wall in linear light, as bright and as tinted as the old one asks. A lamp keeps its own colour and never burns out. */
export const LIGHT = /* wgsl */ `${VERTEX}
struct Gain { tinted: vec3f, plain: f32, own: f32 }
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var<uniform> gain: Gain;
@fragment fn main(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let wall = linear(textureLoad(source, vec2i(at.xy), 0).rgb);
  let lamp = clamp(dot(wall, vec3f(0.2126, 0.7152, 0.0722)) / gain.own - ${n(WALL.lampFrom)}, 0.0, 1.0);
  let lit = wall * mix(gain.tinted, vec3f(gain.plain), lamp);
  let high = max(lit.r, max(lit.g, lit.b));
  let rolled = ${n(WALL.rollFrom)} + ${n(1 - WALL.rollFrom)} * tanh((high - ${n(WALL.rollFrom)}) / ${n(1 - WALL.rollFrom)});
  return vec4f(clamp(lit * select(1.0, rolled / max(high, 1e-4), high > ${n(WALL.rollFrom)}), vec3f(0.0), vec3f(1.0)), 1.0);
}
`;

/**
 * The recording's picture, and its cutout at `share` of its sides. The cutout is the matte where it is near the person, or
 * what the clean-up found to be inside, whichever is more; both planes are scaled up smoothly, each by itself (§6.3).
 */
const RECORDING = /* wgsl */ `
struct Cut { corner: vec2i, size: vec2f, window: vec2i, small: f32, edge: f32 }
@group(0) @binding(0) var picture: texture_external;
@group(0) @binding(1) var matte: texture_external;
@group(0) @binding(2) var planes: texture_2d<f32>;
@group(0) @binding(3) var smooth_: sampler;
@group(0) @binding(4) var<uniform> cut: Cut;
fn cutout(share: vec2f) -> f32 {
  let plane = textureSampleLevel(planes, smooth_, share, 0.0);
  return max(textureSampleBaseClampToEdge(matte, smooth_, share).r * plane.r, plane.g);
}
`;

/** The room's colour, `cut.small` times smaller, weighted by how surely it is room: averaged widely, it is the old light around an edge. */
export const ROOM_NEAR = /* wgsl */ `${VERTEX}${RECORDING}
@fragment fn main(@builtin(position) at: vec4f) -> @location(0) vec4f {
  // Four neighbours are read as one: their middle, between them.
  let by = i32(cut.small) / 2;
  var sum = vec4f(0.0);
  for (var j = 0; j < by; j++) {
    for (var i = 0; i < by; i++) {
      let here = vec2f(cut.corner + min((vec2i(at.xy) * by + vec2i(i, j)) * 2 + 1, cut.window - 1)) / cut.size;
      let free = 1.0 - cutout(here);
      let weight = free * free * free + 1e-4;
      sum += vec4f(linear(textureSampleBaseClampToEdge(picture, smooth_, here).rgb) * weight, weight);
    }
  }
  return sum / f32(by * by);
}
`;

/**
 * The person, cut out, in the recording's own pixels: colour times cutout, and the cutout. What an edge took from the old
 * room is taken out of it, but never more than leaves `EDGE.keep` of its own colour, and the faintest of it goes.
 */
export const CUT = /* wgsl */ `${VERTEX}${RECORDING}
@group(0) @binding(5) var room: texture_2d<f32>;
@fragment fn main(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let here = vec2i(at.xy) + cut.corner;
  let own = linear(textureLoad(picture, here).rgb);
  let seen = cutout((vec2f(here) + 0.5) / cut.size);
  let near = textureSampleLevel(room, smooth_, at.xy / (cut.small * vec2f(textureDimensions(room))), 0.0);
  // Half seen, and just like the room: it is the room (the cutter reaches past dark hair before a dark wall). Darker than
  // the room: at least that share of it is covered, whatever covers it, for nothing in front gives less light than none.
  let old = near.rgb / near.a;
  let apart = abs(shown(own) - shown(old)) * 255.0;
  let alike = 1.0 - smoothstep(${n(EDGE.alikeTo)}, ${n(EDGE.ownFrom)}, max(apart.r, max(apart.g, apart.b)));
  let left = own / max(old, vec3f(1e-4));
  let hidden = clamp(1.0 - max(left.r, max(left.g, left.b)), 0.0, 1.0) * smoothstep(${n(EDGE.darkFrom)}, ${n(EDGE.darkTo)}, seen);
  let told = max(seen * (1.0 - alike * (1.0 - smoothstep(${n(EDGE.halfTo)}, ${n(EDGE.whole)}, seen))), hidden);
  // Only before a dark room: before a light one a person's shadow is darker than the wall too, and before a black one all is.
  let light = dot(old, vec3f(0.2126, 0.7152, 0.0722));
  let dark = smoothstep(${n(EDGE.blackRoom)}, ${n(EDGE.dimRoom)}, light) * (1.0 - smoothstep(${n(EDGE.darkRoom)}, ${n(EDGE.lightRoom)}, light));
  let plain = smoothstep(${n(EDGE.colouredRoom)}, ${n(EDGE.plainRoom)}, min(old.r, min(old.g, old.b)) / max(max(old.r, max(old.g, old.b)), 1e-4));
  let a = mix(seen, told, cut.edge * dark * plain);
  let clean = max(own - (1.0 - a) * near.rgb / near.a, a * own * ${n(EDGE.keep)}) * smoothstep(${n(EDGE.gateFrom)}, ${n(EDGE.gateTo)}, a);
  return vec4f(mix(own * a, clean, cut.edge), a);
}
`;

/**
 * The short's picture: the wall with the person's soft shadow on it, the person, a little brighter and rolled off, some of
 * the wall's light around their edge, and grain on the wall. Outside the recording there is only wall. `moved`: how far the
 * wall has gone with the camera.
 */
export const JOIN = /* wgsl */ `${VERTEX}${SCALED}
struct Join { corner: vec2f, step: f32, margin: f32, low: vec2f, high: vec2f, moved: vec2f, scale: f32, lift: f32, shadow: f32, wrap: f32, grain: f32, unused: f32, dots: vec2f }
@group(0) @binding(0) var person: texture_2d<f32>;
@group(0) @binding(1) var wall: texture_2d<f32>;
@group(0) @binding(2) var wallWide: texture_2d<f32>;
@group(0) @binding(3) var around: texture_2d<f32>;
@group(0) @binding(4) var shade: texture_2d<f32>;
@group(0) @binding(5) var dots: texture_2d<f32>;
@group(0) @binding(6) var smooth_: sampler;
@group(0) @binding(7) var again: sampler;
@group(0) @binding(8) var<uniform> join: Join;
fn small(source: texture_2d<f32>, at: vec2f, by: f32) -> vec4f { return textureSampleLevel(source, smooth_, at / (by * vec2f(textureDimensions(source))), 0.0); }
@fragment fn main(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let onWall = at.xy - join.moved + join.margin;
  let shadow = 1.0 - join.shadow * small(shade, at.xy - vec2f(${n(SHADOW.x)}, ${n(SHADOW.y)}) * join.scale, 8.0).a;
  var color = small(wall, onWall, 1.0).rgb * shadow;
  let there = join.corner + at.xy * join.step;
  var a = 0.0;
  let nearby = small(around, at.xy, 4.0).a;
  // Where nobody is anywhere near, the person is not read at all.
  if (nearby > 0.0 && all(there >= join.low) && all(there <= join.high)) {
    let cut = scaled(person, there, join.step);
    a = clamp(cut.a, 0.0, 1.0);
    var own = max(cut.rgb, vec3f(0.0)) * join.lift;
    let high = max(own.r, max(own.g, own.b));
    let from_ = ${n(PERSON.rollFrom)} * a;
    if (high > from_) {
      let rest = ${n(1 - PERSON.rollFrom)} * a;
      own *= (from_ + rest * tanh((high - from_) / max(rest, 1e-3))) / max(high, 1e-4);
    }
    let light = join.wrap * a * (1.0 - nearby) * small(wallWide, onWall, 4.0).rgb * shadow;
    color = own + (1.0 - a) * color + light;
  }
  let dot_ = (textureSampleLevel(dots, again, (at.xy / join.scale / 2.0 + join.dots) / vec2f(textureDimensions(dots)), 0.0).r * 255.0 - 128.0) * join.grain / 255.0;
  return vec4f(shown(color) + dot_ * (1.0 - a), 1.0);
}
`;

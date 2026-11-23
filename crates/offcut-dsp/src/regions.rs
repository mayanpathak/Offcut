//! [ONLY] A short's audio from its parts (TS §44.5, D-546, D-510): each
//! part's decoded region laid end to end, `sum(body)` samples at 48 kHz, with
//! an equal-power cross-fade at every join whose extra audio is the parts'
//! own handles. The outgoing part plays on into its tail, and the incoming
//! one starts in its head, so no audio of the short is lost and no click is
//! made. The window is centred on the join, as `assemble_cuts`' is (D-510).

use offcut_types::DurMs;

/// D-510: the cross-fade at a short's join (assumption, V6.3; equal power).
pub const JOIN_XFADE: DurMs = DurMs::new(30);

/// Samples a millisecond at the fixed 48 kHz.
const PER_MS: usize = 48;

/// One part's decoded audio (D-546): `head` samples before the part, `body`
/// inside it, `tail` after it; `pcm48.len() == head + body + tail`. The
/// caller (`prepare-short.ts`) decodes `JOIN_XFADE / 2` either side, clamped
/// to the source, and passes what it got.
#[derive(Clone, Copy, Debug)]
pub struct PartPcm<'a> {
    pub pcm48: &'a [f32],
    pub head: usize,
    pub body: usize,
    pub tail: usize,
}

impl PartPcm<'_> {
    /// Sample `i` of the region; 0 past what was decoded.
    fn at(&self, i: usize) -> f32 {
        self.pcm48.get(i).copied().unwrap_or(0.0)
    }
}

/// The bodies of `parts` in order, `sum(body)` samples exactly, faded at each
/// join over `xfade` (D-510): the window `[join − h, join + h)` of the output,
/// where `h` is half of `xfade`, shortened to the outgoing part's tail, the
/// incoming part's head and half of either body (so two windows never meet).
/// With a handle of 0 the join is a butt join. Gains: cos for the outgoing
/// side, sin for the incoming one. One part is its body, unchanged.
pub fn concat_parts(parts: &[PartPcm<'_>], xfade: DurMs) -> Vec<f32> {
    let total: usize = parts.iter().map(|p| p.body).sum();
    let mut out = Vec::with_capacity(total);
    for part in parts {
        out.extend((part.head..part.head.saturating_add(part.body)).map(|i| part.at(i)));
    }
    let wanted = xfade.get() as usize * PER_MS / 2;
    let mut join = 0usize;
    for pair in parts.windows(2) {
        let [outgoing, incoming] = pair else {
            continue;
        };
        join = join.saturating_add(outgoing.body);
        let half = wanted
            .min(outgoing.tail)
            .min(incoming.head)
            .min(outgoing.body / 2)
            .min(incoming.body / 2);
        let from_out = outgoing.head + outgoing.body - half;
        let from_in = incoming.head - half;
        for i in 0..2 * half {
            let Some(sample) = out.get_mut(join - half + i) else {
                continue;
            };
            let theta = std::f32::consts::FRAC_PI_2 * (i as f32 + 0.5) / (2 * half) as f32;
            let (a, b) = (outgoing.at(from_out + i), incoming.at(from_in + i));
            *sample = a * theta.cos() + b * theta.sin();
        }
    }
    out
}

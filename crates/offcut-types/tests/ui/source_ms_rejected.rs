//! A position in a long source is a `SourceMs` (TS §44.1). Neither a bare
//! integer, a recording time nor a program time may be passed where one is
//! expected, and there is no `From` between `SourceMs` and `TimeMs`.

use offcut_types::{OutMs, SourceMs, TimeMs};

fn seek(_at: SourceMs) {}

fn say(_at: TimeMs) {}

fn main() {
    seek(5_000_u32);
    seek(TimeMs::new(5_000));
    seek(OutMs::new(5_000));
    say(SourceMs::new(5_000));
    let _: TimeMs = SourceMs::new(5_000).into();
}

//! A `ShortSpec` is made by `offcut_plan::validate_shorts` and nothing else
//! (INV-25, v6.4implementation D-569, D-575): its fields are private, so the
//! struct literal does not compile, here in `offcut-plan` as anywhere outside
//! `offcut-types`.

use offcut_types::{Assembly, DurMs, Label, PlanSource, ShortId, ShortSpec, ShortStyle};

fn main() {
    let _spec = ShortSpec {
        id: ShortId::new(0),
        title: Label::new(String::new()),
        style: ShortStyle::Hook,
        why: Label::new(String::new()),
        assembly: Assembly::whole(DurMs::new(60_000)),
        ranges: Vec::new(),
        source: PlanSource::Rules,
    };
}

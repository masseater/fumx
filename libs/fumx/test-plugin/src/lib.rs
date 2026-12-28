use fumx_core::{Refused, Report, Role, Rule, Song, plugin};
use serde::Deserialize;

#[global_allocator]
static ALLOCATOR: mimalloc::MiMalloc = mimalloc::MiMalloc;

pub struct BassCeiling;

#[derive(Deserialize)]
#[serde(deny_unknown_fields, default)]
pub struct Ceiling {
    max: i64,
}

impl Default for Ceiling {
    fn default() -> Self {
        Self { max: 48 }
    }
}

impl Rule for BassCeiling {
    type Options = Ceiling;
    const NAME: &'static str = "bass-ceiling";
    const DESCRIPTION: &'static str = "The bass stays at or below a pitch";

    fn check(song: &Song, &Ceiling { max }: &Ceiling) -> Result<Vec<Report>, Refused> {
        Ok(song
            .heard_in(Role::Bass)
            .filter(|note| note.midi > max)
            .map(|note| {
                let track = &note.track.name;
                note.report(format!(
                    "{} in {track} is above the bass ceiling",
                    note.spelling
                ))
            })
            .collect())
    }
}

plugin!(BassCeiling);

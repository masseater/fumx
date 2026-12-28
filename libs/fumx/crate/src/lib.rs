use serde::Deserialize;

pub use vpa_lintframe::{Context, Finding, Refused, Rule};

#[doc(hidden)]
pub use vpa_lintframe as __frame;

#[macro_export]
macro_rules! plugin {
    ($($rule:ident),+ $(,)?) => {
        $(
            const _: () = assert!(
                <$rule as $crate::Rule>::READS_OTHER_FILES,
                "set `const READS_OTHER_FILES: bool = true;` on the rule: a song can import other songs, so its findings cannot be kept while only the other files change"
            );
        )+
        $crate::__frame::plugin!($($rule),+);
    };
}

pub type Read = Song;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Song {
    pub title: String,
    pub tracks: Vec<Track>,
    pub bars: Vec<Bar>,
    pub notes: Vec<Note>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Track {
    pub name: String,
    pub role: Option<Role>,
    pub into: Option<String>,
    pub mono: bool,
    pub mixer: Mixer,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    Melody,
    Countermelody,
    Bass,
    Harmony,
    Drums,
    Texture,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Mixer {
    pub volume_decibels: f64,
    pub pan: f64,
    pub muted: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Meter {
    pub numerator: i64,
    pub denominator: i64,
    pub groups: Vec<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Bar {
    pub index: i64,
    pub start: u64,
    pub length: u64,
    pub meter: Meter,
    pub section: Option<String>,
    pub mark: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub track: String,
    pub line: i64,
    pub source_line: u32,
    pub source_column: u32,
    pub bar: i64,
    pub offset: u64,
    pub start: u64,
    pub length: u64,
    pub midi: i64,
    pub cents: f64,
    pub spelling: String,
    pub velocity: f64,
    pub gate: f64,
}

impl Song {
    #[must_use]
    pub fn role_of(&self, track: &str) -> Option<Role> {
        self.tracks
            .iter()
            .find(|candidate| candidate.name == track)
            .and_then(|found| found.role)
    }

    #[must_use]
    pub fn is_muted(&self, track: &str) -> bool {
        self.tracks
            .iter()
            .any(|candidate| candidate.name == track && candidate.mixer.muted)
    }
}

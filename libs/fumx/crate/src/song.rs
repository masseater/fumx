use serde::Deserialize;

#[derive(Debug, Deserialize)]
#[serde(try_from = "Written")]
pub struct Song {
    pub title: String,
    pub tracks: Vec<Track>,
    pub bars: Vec<Bar>,
    notes: Notes,
}

#[derive(Debug, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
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

#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Mixer {
    pub volume_decibels: f64,
    pub pan: f64,
    pub muted: bool,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Meter {
    pub numerator: i64,
    pub denominator: i64,
    pub groups: Vec<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Bar {
    pub index: i64,
    pub start: u64,
    pub length: u64,
    pub meter: Meter,
    pub section: Option<String>,
    pub mark: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Note<'song> {
    pub track: &'song Track,
    pub line: i64,
    pub source_line: u32,
    pub source_column: u32,
    pub bar: i64,
    pub offset: u64,
    pub start: u64,
    pub length: u64,
    pub midi: i64,
    pub cents: f64,
    pub spelling: &'song str,
    pub velocity: f64,
    pub gate: f64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Notes {
    track: Vec<usize>,
    line: Vec<i64>,
    source_line: Vec<u32>,
    source_column: Vec<u32>,
    bar: Vec<i64>,
    offset: Vec<u64>,
    start: Vec<u64>,
    length: Vec<u64>,
    midi: Vec<i64>,
    cents: Vec<f64>,
    spelling: Vec<String>,
    velocity: Vec<f64>,
    gate: Vec<f64>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Written {
    title: String,
    tracks: Vec<Track>,
    bars: Vec<Bar>,
    notes: Notes,
}

impl TryFrom<Written> for Song {
    type Error = String;

    fn try_from(written: Written) -> Result<Self, Self::Error> {
        let Written {
            title,
            tracks,
            bars,
            notes,
        } = written;
        let count = notes.track.len();
        let counts = [
            notes.line.len(),
            notes.source_line.len(),
            notes.source_column.len(),
            notes.bar.len(),
            notes.offset.len(),
            notes.start.len(),
            notes.length.len(),
            notes.midi.len(),
            notes.cents.len(),
            notes.spelling.len(),
            notes.velocity.len(),
            notes.gate.len(),
        ];
        if counts.iter().any(|&found| found != count) {
            return Err(format!("{count} notes have {counts:?} values"));
        }
        if let Some(track) = notes.track.iter().find(|&&track| track >= tracks.len()) {
            let held = tracks.len();
            return Err(format!("a note is on track {track} of {held}"));
        }
        Ok(Self {
            title,
            tracks,
            bars,
            notes,
        })
    }
}

impl Song {
    pub fn notes(&self) -> impl Iterator<Item = Note<'_>> {
        let notes = &self.notes;
        (0..notes.track.len()).map(|at| Note {
            track: &self.tracks[notes.track[at]],
            line: notes.line[at],
            source_line: notes.source_line[at],
            source_column: notes.source_column[at],
            bar: notes.bar[at],
            offset: notes.offset[at],
            start: notes.start[at],
            length: notes.length[at],
            midi: notes.midi[at],
            cents: notes.cents[at],
            spelling: &notes.spelling[at],
            velocity: notes.velocity[at],
            gate: notes.gate[at],
        })
    }

    pub fn heard_in(&self, role: Role) -> impl Iterator<Item = Note<'_>> {
        self.notes()
            .filter(move |note| note.track.role == Some(role) && !note.track.mixer.muted)
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::{Mixer, Note, Role, Song, Track};

    fn written() -> Value {
        let mixer = json!({ "volumeDecibels": -6.5, "pan": 0.25, "muted": false });
        json!({
            "title": "t",
            "tracks": [
                { "name": "pad", "role": null, "into": null, "mono": false, "mixer": mixer },
                { "name": "low", "role": "bass", "into": "bus", "mono": true, "mixer": mixer },
            ],
            "bars": [],
            "notes": {
                "track": [1, 0],
                "line": [2, 20],
                "sourceLine": [3, 30],
                "sourceColumn": [4, 40],
                "bar": [5, 50],
                "offset": [6, 60],
                "start": [7, 70],
                "length": [8, 80],
                "midi": [9, 90],
                "cents": [10.5, 100.5],
                "spelling": ["A-1", "F#6"],
                "velocity": [0.11, 0.12],
                "gate": [0.13, 0.14],
            },
        })
    }

    fn refusal(written: Value) -> String {
        serde_json::from_value::<Song>(written)
            .expect_err("a refusal")
            .to_string()
    }

    #[test]
    fn a_note_has_the_value_at_its_place_in_each_list() {
        let song: Song = serde_json::from_value(written()).expect("a song");
        let low = Track {
            name: "low".to_owned(),
            role: Some(Role::Bass),
            into: Some("bus".to_owned()),
            mono: true,
            mixer: Mixer {
                volume_decibels: -6.5,
                pan: 0.25,
                muted: false,
            },
        };
        let first = Note {
            track: &low,
            line: 2,
            source_line: 3,
            source_column: 4,
            bar: 5,
            offset: 6,
            start: 7,
            length: 8,
            midi: 9,
            cents: 10.5,
            spelling: "A-1",
            velocity: 0.11,
            gate: 0.13,
        };
        let second = Note {
            track: &song.tracks[0],
            line: 20,
            source_line: 30,
            source_column: 40,
            bar: 50,
            offset: 60,
            start: 70,
            length: 80,
            midi: 90,
            cents: 100.5,
            spelling: "F#6",
            velocity: 0.12,
            gate: 0.14,
        };
        assert_eq!(song.notes().collect::<Vec<_>>(), [first, second]);
    }

    #[test]
    fn a_list_that_is_shorter_or_longer_than_the_others_is_refused() {
        let fields = written()["notes"].as_object().expect("notes").clone();
        for (field, values) in fields {
            let mut long = values.as_array().expect("a list").clone();
            let short = json!([long[0]]);
            long.push(long[0].clone());
            for other in [short, Value::Array(long)] {
                let mut song = written();
                song["notes"][&field] = other;
                let reason = refusal(song);
                assert!(reason.contains(" notes have ["), "{field}: {reason}");
            }
        }
    }

    #[test]
    fn a_note_on_a_track_that_is_not_there_is_refused() {
        let mut song = written();
        song["notes"]["track"] = json!([1, 2]);
        assert_eq!(refusal(song), "a note is on track 2 of 2");
    }

    #[test]
    fn a_song_that_holds_what_no_rule_reads_is_refused() {
        let mut song = written();
        song["tracks"][0]["fx"] = json!([]);
        assert_eq!(
            refusal(song),
            "unknown field `fx`, expected one of `name`, `role`, `into`, `mono`, `mixer`"
        );
    }
}

use std::marker::PhantomData;

use serde::de::DeserializeOwned;
use serde_json::Value;
use vpa_lintframe::{Context, Finding, Input, Refused};

use crate::song::{Note, Song};

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Report {
    pub line: u32,
    pub column: Option<u32>,
    pub message: String,
}

impl Note<'_> {
    #[must_use]
    pub fn report(&self, message: impl Into<String>) -> Report {
        Report {
            line: self.source_line,
            column: Some(self.source_column),
            message: message.into(),
        }
    }
}

pub trait Rule {
    type Options: DeserializeOwned;
    const NAME: &'static str;
    const DESCRIPTION: &'static str;

    fn check(song: &Song, options: &Self::Options) -> Result<Vec<Report>, Refused>;
}

pub struct OnSong<R>(PhantomData<R>);

impl<R: Rule> vpa_lintframe::Rule for OnSong<R> {
    type Read = Song;
    type Options = R::Options;
    const NAME: &'static str = R::NAME;
    const DESCRIPTION: &'static str = R::DESCRIPTION;
    const READS_OTHER_FILES: bool = true;

    fn check(&self, context: &mut Context<'_, Self>) -> Result<(), Refused> {
        let [file] = context.files() else {
            let files = context.files().len();
            return Err(Refused::new(format!("a song is one file, not {files}")));
        };
        for report in R::check(context.read(), context.options())? {
            context.report(Finding {
                file: file.path.clone(),
                line: Some(report.line),
                column: report.column,
                message: report.message,
                ..Finding::default()
            });
        }
        Ok(())
    }
}

pub fn run<R: Rule>(input: &Input<Song>, options: &Value) -> Result<Vec<Finding>, String> {
    vpa_lintframe::run(&OnSong::<R>(PhantomData), input, options)
}

#[cfg(test)]
mod tests {
    use serde::Deserialize;
    use serde_json::{Value, json};
    use vpa_lintframe::{Finding, Input, Meta, Refused};

    use super::{OnSong, Report, Rule, run};
    use crate::song::{Role, Song};

    struct Limit;

    #[derive(Deserialize)]
    #[serde(deny_unknown_fields)]
    struct Most {
        max: i64,
    }

    impl Rule for Limit {
        type Options = Most;
        const NAME: &'static str = "limit";
        const DESCRIPTION: &'static str = "The bass stays at or below max";

        fn check(song: &Song, options: &Most) -> Result<Vec<Report>, Refused> {
            Ok(song
                .heard_in(Role::Bass)
                .filter(|note| note.midi > options.max)
                .map(|note| note.report(format!("{} is high", note.spelling)))
                .collect())
        }
    }

    fn track(role: Option<&str>, muted: bool) -> Value {
        json!({
            "name": "t",
            "role": role,
            "into": null,
            "mono": false,
            "mixer": { "volumeDecibels": 0, "pan": 0, "muted": muted },
        })
    }

    fn song(tracks: &[Value]) -> Value {
        let count = tracks.len();
        json!({
            "title": "t",
            "tracks": tracks,
            "bars": [],
            "notes": {
                "track": (0..count).collect::<Vec<_>>(),
                "line": vec![1; count],
                "sourceLine": (9..9 + count).collect::<Vec<_>>(),
                "sourceColumn": vec![7; count],
                "bar": vec![1; count],
                "offset": vec![0; count],
                "start": vec![0; count],
                "length": vec![1; count],
                "midi": vec![50; count],
                "cents": vec![0; count],
                "spelling": vec!["D3"; count],
                "velocity": vec![0.8; count],
                "gate": vec![1; count],
            },
        })
    }

    fn found(files: &Value, song: &Value, options: &Value) -> Result<Vec<Finding>, String> {
        let input: Input<Song> =
            serde_json::from_value(json!({ "root": "/", "files": files, "read": song }))
                .map_err(|error| error.to_string())?;
        run::<Limit>(&input, options)
    }

    fn file() -> Value {
        json!([{ "path": "a.fumx", "text": "" }])
    }

    #[test]
    fn a_rule_reports_at_the_notes_that_sound_in_a_role() {
        let tracks = [
            track(None, false),
            track(Some("bass"), true),
            track(Some("melody"), false),
            track(Some("bass"), false),
        ];
        let answered = found(&file(), &song(&tracks), &json!({ "max": 45 })).expect("findings");
        assert_eq!(
            serde_json::to_value(answered).expect("JSON"),
            json!([{ "file": "a.fumx", "line": 12, "column": 7, "message": "D3 is high" }])
        );
    }

    #[test]
    fn options_that_the_rule_cannot_read_fail_with_its_name() {
        for (options, reason) in [
            (
                json!({ "max": "45" }),
                r#"invalid type: string "45", expected i64"#,
            ),
            (
                json!({ "max": 45, "most": 1 }),
                "unknown field `most`, expected `max`",
            ),
            (json!({}), "missing field `max`"),
        ] {
            assert_eq!(
                found(&file(), &song(&[]), &options).expect_err("a refusal"),
                format!("limit failed: could not read the options: {reason}")
            );
        }
    }

    #[test]
    fn a_song_is_one_file() {
        let options = json!({ "max": 45 });
        assert_eq!(
            found(&json!([]), &song(&[]), &options).expect_err("a refusal"),
            "limit failed: a song is one file, not 0"
        );
    }

    #[test]
    fn a_rule_is_run_again_whenever_a_song_is_checked() {
        assert!(Meta::of::<OnSong<Limit>>().reads_other_files);
    }
}

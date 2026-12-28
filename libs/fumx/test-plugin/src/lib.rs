use fumx_core::{Context, Finding, Read, Refused, Role, Rule, plugin};

#[global_allocator]
static ALLOCATOR: mimalloc::MiMalloc = mimalloc::MiMalloc;

const BASS_CEILING: i64 = 48;

pub struct BassCeiling;

impl Rule for BassCeiling {
    type Read = Read;
    const NAME: &'static str = "bass-ceiling";
    const DESCRIPTION: &'static str = "The bass stays at or below a pitch";
    const READS_OTHER_FILES: bool = true;

    fn check(&self, context: &mut Context<'_, Self::Read>) -> Result<(), Refused> {
        let max = context
            .options()
            .get("max")
            .and_then(serde_json::Value::as_i64)
            .unwrap_or(BASS_CEILING);
        let found: Vec<Finding> = context
            .read()
            .notes
            .iter()
            .filter(|note| {
                let song = context.read();
                song.role_of(&note.track) == Some(Role::Bass)
                    && !song.is_muted(&note.track)
                    && note.midi > max
            })
            .map(|note| Finding {
                file: context.files()[0].path.clone(),
                line: Some(note.source_line),
                column: Some(note.source_column),
                message: format!(
                    "{} in {} is above the bass ceiling",
                    note.spelling, note.track
                ),
                ..Finding::default()
            })
            .collect();
        for finding in found {
            context.report(finding);
        }
        Ok(())
    }
}

plugin!(BassCeiling);
